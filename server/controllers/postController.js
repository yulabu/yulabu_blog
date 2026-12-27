const AppError = require('@errors/AppError');
const { createPostDTO, updatePostDTO, listPostsDTO, listAdminPostsDTO, postIdDTO } = require('@dto/post.dto');
const { Post, Tag, PostTag, ColumnPost, Column, Image } = require('@models');
const { Op } = require('sequelize');
const { postDetail, postSummary } = require('@vo/post.vo');
const { prevNextVO } = require('@vo/column.vo');
const { syncPostImages } = require('@services/image/derive');
// 归档分组（领域派生）与文章写入/删除（多表事务）都在 service（判据②④）：
// 写入是「业务行 + 封面派生 + 正文图片关联」一个事务，见 services/post.js 的 createWithRefs
const { groupByBeijingMonth, findAdjacentPost, createWithRefs, updateWithRefs, softRemove, forceRemove } = require('@services/post');
const { buildKeywordCondition } = require('@services/search');

function tagInclude() {
  return { model: Tag, as: 'tags', attributes: ['tag_id', 'tag_name'], through: { attributes: [] } };
}

// 获取文章列表（带标签 + 关键词 + 分页）；tag_id 与旧的 category_id 参数同义
exports.getPosts = async (req, res) => {

  const { page, limit, offset, tag_id, keywords } = listPostsDTO(req.query);

  // 旧的 q 搜索与公开搜索共用标题/摘要/正文三字段匹配规则，排序与筛选保持原样
  const where = { post_status: 'published', ...buildKeywordCondition(keywords) };
  if (tag_id) {
    // 先查关联表拿到文章 id，避免多对多 include 在分页计数上产生重复行
    const rows = await PostTag.findAll({
      where: { tag_id },
      attributes: ['post_id'],
      raw: true
    });
    if (!rows.length) {
      return res.json({ posts: [], total: 0, page, totalPages: 0 });
    }
    where.post_id = { [Op.in]: rows.map((row) => row.post_id) };
  }
  const { rows: posts, count: total } = await Post.findAndCountAll({
    where,
    include: [
      tagInclude(),
      // 列表小卡封面用 400px 缩略图（大图卡用 post_cover 原图）
      { model: Image, as: 'coverImage', attributes: ['thumb_path'] },
    ],
    order: [['created_at', 'DESC']], // 按创建时间降序排列
    limit,
    offset,
  });

  res.json({ posts: posts.map(postSummary), total, page, totalPages: Math.ceil(total / limit) });

};

// 获取单篇文章详情
exports.getPostById = async (req, res) => {
  const postId = postIdDTO(req.params);
  const post = await Post.findByPk(postId, {
    include: [
      tagInclude(),
      { model: ColumnPost, as: 'columnPost', include: { model: Column, as: 'column', attributes: ['column_id', 'column_name'] } }
    ],
  });
  if (!post || post.post_status !== 'published') throw new AppError(404, '文章不存在');
  res.json(postDetail(post));
};

// 获取上一篇（专栏内按 sort_order，非专栏按全站发布时间兜底）
exports.getPrevPost = async (req, res) => {
  const postId = postIdDTO(req.params);
  const prev = await findAdjacentPost(postId, 'prev');
  res.json(prevNextVO(prev));
};

// 获取下一篇（专栏内按 sort_order，非专栏按全站发布时间兜底）
exports.getNextPost = async (req, res) => {
  const postId = postIdDTO(req.params);
  const next = await findAdjacentPost(postId, 'next');
  res.json(prevNextVO(next));
};

// 获取文章归档：分组在 service（判据④领域派生），这里只把分组结果装成响应形状
exports.getArchive = async (req, res) => {
  const grouped = await groupByBeijingMonth();

  const archives = Object.entries(grouped)
    .sort(([yearA], [yearB]) => Number(yearB) - Number(yearA))
    .map(([year, months]) => {
      const yearPosts = Object.values(months).flat();
      return {
        year: Number(year),
        count: yearPosts.length,
        months: Object.entries(months)
          .sort(([monthA], [monthB]) => Number(monthB) - Number(monthA))
          .map(([month, monthPosts]) => ({
            month: Number(month),
            count: monthPosts.length,
            posts: monthPosts.map(postSummary),
          })),
      };
    });

  res.json({ archives });
};

// 创建文章：写入（业务行 + 封面派生 + 正文图片关联）在同一事务里，见 services/post.js（判据②）
exports.createPost = async (req, res) => {
  const post = await createWithRefs(createPostDTO(req.body));
  res.status(201).json({ id: post.post_id, message: '创建成功' });
};

// 更新文章：同上；正文变更时在同一事务里重建图片关联（幂等）
exports.updatePost = async (req, res) => {
  const postId = postIdDTO(req.params);
  const post = await Post.findByPk(postId);
  if (!post) throw new AppError(404, '文章不存在');

  await updateWithRefs(post, updatePostDTO(req.body));

  res.json({ id: post.post_id, message: '更新成功' });
};

// 图片关联同步接口：前端离开编辑页时兜底调用（按已保存正文重新同步，幂等）
exports.unbindImages = async (req, res) => {
  const postId = postIdDTO(req.params);
  const post = await Post.findByPk(postId);
  if (!post) throw new AppError(404, '文章不存在');

  const synced = await syncPostImages(postId, post.post_content);
  res.json({ id: postId, count: synced, message: `已同步 ${synced} 张` });
};

// 删除文章（软删除，改为 trash 状态；顺带移出专栏）——两次写在同一事务，见 services/post.js（判据②）
exports.deletePost = async (req, res) => {
  const postId = postIdDTO(req.params);
  const post = await Post.findByPk(postId);
  if (!post) throw new AppError(404, '文章不存在');

  await softRemove(postId);
  res.json({ id: postId, message: '已移入回收站' });
};

// ========== 后台文章管理（三种状态统一列表，前端按 status 切换） ==========

// 后台文章列表：status 三态白名单 + q 关键词，规则都在 listAdminPostsDTO 里（控制器不直读 query）
exports.getAdminPosts = async (req, res) => {
  const { page, limit, offset, keywords, status } = listAdminPostsDTO(req.query);

  const where = { ...buildKeywordCondition(keywords) };
  if (status) {
    where.post_status = status;
  }

  const { rows: posts, count: total } = await Post.findAndCountAll({
    where,
    include: tagInclude(),
    order: [['created_at', 'DESC']],
    limit,
    offset
  });

  res.json({
    posts: posts.map(postSummary),
    total,
    page,
    totalPages: Math.ceil(total / limit)
  });
};

// 后台文章详情（不过滤状态，草稿/回收站均可查看编辑）
exports.getAdminPostById = async (req, res) => {
  const postId = postIdDTO(req.params);
  const post = await Post.findByPk(postId, {
    include: [
      tagInclude(),
      { model: ColumnPost, as: 'columnPost', include: { model: Column, as: 'column', attributes: ['column_id', 'column_name'] } }
    ]
  });
  if (!post) throw new AppError(404, '文章不存在');
  res.json(postDetail(post));
};

// 恢复文章
exports.restorePost = async (req, res) => {
  const postId = postIdDTO(req.params);

  const post = await Post.findByPk(postId);
  if (!post) throw new AppError(404, '文章不存在');
  if (post.post_status !== 'trash') throw new AppError(400, '文章不在回收站');

  await post.update({ post_status: 'draft' });
  res.json({ id: postId, message: '已恢复至草稿' });
};

// 彻底删除文章：关联行与主行同一事务（在 service 里），图片文件由 GC 回收
exports.forceDeletePost = async (req, res) => {
  const postId = postIdDTO(req.params);

  const post = await Post.findByPk(postId);
  if (!post) throw new AppError(404, '文章不存在');

  await forceRemove(postId);

  res.json({ id: postId, message: '已彻底删除' });
};