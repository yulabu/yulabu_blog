// 文章域的服务层：归档分组（判据④领域派生）、写入与删除（判据②多表写，全部单事务）。
//
// 2026-10 第二轮收口：文章的「业务行 + 封面指针 + 正文图片关联」改成一件事——
// 改前 createPost / updatePost 是 controller 里的两步写（Post.create 与 syncPostImages 各自开事务），
// 第二步失败会留下「文章在、引用不在」：正文里的图没有指针 → GC 宽限后物理删除 → 文章图挂掉。
const { Op } = require('sequelize');
const AppError = require('@errors/AppError');
const { sequelize, Post, Tag, ColumnPost, PostImage, PostTag, Image, VisitLog } = require('@models');
const { beijingYearMonth } = require('@utils/date');
const { resolveImageIdByUrl, syncPostImages } = require('@services/image/derive');

// 文章标签 include：多对多关联表，只取标签的 id 与名字
function tagInclude() {
  return { model: Tag, as: 'tags', attributes: ['tag_id', 'tag_name'], through: { attributes: [] } };
}

// 标签 id 必须都存在（DTO 只校验形状，存在性在事务内查库）
async function assertTagsExist(tagIds, transaction) {
  if (!tagIds.length) return;
  const count = await Tag.count({ where: { tag_id: { [Op.in]: tagIds } }, transaction });
  if (count !== tagIds.length) throw new AppError(400, '包含不存在的标签');
}

// 全量替换文章标签关联行（幂等）
async function syncPostTags(postId, tagIds, transaction) {
  await PostTag.destroy({ where: { post_id: postId }, transaction });
  if (tagIds.length) {
    await PostTag.bulkCreate(tagIds.map((tag_id) => ({ post_id: postId, tag_id })), { transaction });
  }
}

// 归档：取全部已发布文章并按**北京自然月**分组，返回 { 年: { 月: [原始行] } }。
// 年月必须走 utils/date 派生——UTC 进程下用本地 getFullYear/getMonth 会把北京时间月初
// 00:00–08:00 发的文章归到上个月（实修过）。响应形状（archives 数组 + count）留给控制器组装
async function groupByBeijingMonth() {
  const posts = await Post.findAll({
    where: { post_status: 'published' },
    include: [
      tagInclude(),
      // 与列表接口保持一致：归档行也要带 coverThumb（契约统一，避免两种形状）
      { model: Image, as: 'coverImage', attributes: ['thumb_path'] }
    ],
    order: [['created_at', 'DESC']]
  });

  const grouped = {};
  for (const post of posts) {
    const { year, month } = beijingYearMonth(post.createdAt);
    if (!grouped[year]) grouped[year] = {};
    if (!grouped[year][month]) grouped[year][month] = [];
    grouped[year][month].push(post);
  }
  return grouped;
}

// 创建文章：封面派生 + 建行 + 正文图片关联 + 标签关联，同一事务（判据②）。
// data 即 createPostDTO 的白名单结果（post_cover 必定存在，可为 null；tag_ids 为数组）
async function createWithRefs(data) {
  const { tag_ids = [], ...postData } = data;
  return sequelize.transaction(async (t) => {
    await assertTagsExist(tag_ids, t);
    const payload = { ...postData };
    if (payload.post_cover !== undefined) {
      payload.cover_image_id = await resolveImageIdByUrl(payload.post_cover);
    }
    const post = await Post.create(payload, { transaction: t });
    await syncPostImages(post.post_id, post.post_content, t);
    await syncPostTags(post.post_id, tag_ids, t);
    return post;
  });
}

// 更新文章：同上；只有正文真的传了才重建图片关联，tag_ids 传了才替换标签关联
async function updateWithRefs(post, data) {
  const { tag_ids, ...postData } = data;
  return sequelize.transaction(async (t) => {
    const payload = { ...postData };
    if (payload.post_cover !== undefined) {
      payload.cover_image_id = await resolveImageIdByUrl(payload.post_cover);
    }
    if (tag_ids !== undefined) {
      await assertTagsExist(tag_ids, t);
    }
    if (Object.keys(payload).length) {
      await post.update(payload, { transaction: t });
    } else if (tag_ids !== undefined) {
      // 只改标签时也要刷新文章更新时间（实例 update 不会写回时间戳字段）
      post.set('updatedAt', new Date());
      post.changed('updatedAt', true);
      await post.save({ transaction: t });
    }
    if (payload.post_content !== undefined) {
      await syncPostImages(post.post_id, payload.post_content, t);
    }
    if (tag_ids !== undefined) {
      await syncPostTags(post.post_id, tag_ids, t);
    }
    return post;
  });
}

// 移入回收站：状态改 trash 与「移出专栏」同一事务（判据②，改前是两次独立写）。
// 图片引用随行保留（trash 仍在库），恢复为草稿时引用还在
async function softRemove(postId) {
  await sequelize.transaction(async (t) => {
    await Post.update({ post_status: 'trash' }, { where: { post_id: postId }, transaction: t });
    await ColumnPost.destroy({ where: { post_id: postId }, transaction: t });
  });
}

// 文章级联删除的**唯一实现**（判据②：「彻底删除一篇文章要连带做什么」是一条领域规则，
// 只有一个拥有者）。调用方必须传入事务——本函数不自己开：
//   - 后台彻底删除（forceRemove）是「查了再删」，删除动作要与自己的检查同事务；
//   - GC 清理废弃草稿是「事务内重读该行确认仍是废弃草稿，再删」，同理。
// 改前这四步在 services/post.js 与 jobs/imageGc.js 各写一份、靠注释互相指认，
// 加第五张关联表时漏改一处就留下悬挂行。以后加关联表只改这里。
//
// 访问明细（visit_log）**断开归属而不删行**：post_id 置 NULL，行保留。
// 与生产既有外键（visit_log.post_id ON DELETE SET NULL）同语义，两个环境从此一致；改前代码什么都不做，
// 于是语义由环境决定——生产靠外键静默置 NULL，缺外键的库（本机开发库）会留下悬挂 post_id（2026-10 实修）。
// 为什么不删行：jobs/dailyStat.js 是「从 visit_log 全量重算」，删掉保留期内的明细会让下一次聚合
// （每 10 分钟）把那天已归档的 pv 改小，违反「历史只增不减」这条不变式（按日 PV 与文章归属无关）。
async function removePostCascade(postId, transaction) {
  await PostImage.destroy({ where: { post_id: postId }, transaction });
  await PostTag.destroy({ where: { post_id: postId }, transaction });
  await ColumnPost.destroy({ where: { post_id: postId }, transaction });
  await VisitLog.update({ post_id: null }, { where: { post_id: postId }, transaction });
  await Post.destroy({ where: { post_id: postId }, transaction });
}

// 上一篇 / 下一篇：
// - 专栏文章：优先按同专栏 sort_order 取相邻一篇
// - 非专栏文章：按全站已发布文章时间顺序兜底（created_at 同刻按 post_id 破平）
// 返回原始 Post 行（含 tags、coverImage），交由 VO 组装
async function findAdjacentPost(postId, direction) {
  const isPrev = direction === 'prev';
  const postInclude = [
    tagInclude(),
    { model: Image, as: 'coverImage', attributes: ['thumb_path'] }
  ];

  const columnPost = await ColumnPost.findOne({
    where: { post_id: postId },
    include: { model: Post, as: 'post', where: { post_status: 'published' }, required: true }
  });

  if (columnPost) {
    const adjacent = await ColumnPost.findOne({
      where: {
        column_id: columnPost.column_id,
        sort_order: isPrev
          ? { [Op.lt]: columnPost.sort_order }
          : { [Op.gt]: columnPost.sort_order }
      },
      include: {
        model: Post,
        as: 'post',
        where: { post_status: 'published' },
        include: postInclude,
        required: true
      },
      order: [['sort_order', isPrev ? 'DESC' : 'ASC']]
    });
    return adjacent ? adjacent.post : null;
  }

  const current = await Post.findOne({
    where: { post_id: postId, post_status: 'published' },
    attributes: ['post_id', 'createdAt']
  });
  if (!current) return null;

  const cmp = isPrev ? Op.lt : Op.gt;
  return Post.findOne({
    where: {
      post_status: 'published',
      [Op.or]: [
        { created_at: { [cmp]: current.createdAt } },
        { created_at: current.createdAt, post_id: { [cmp]: current.post_id } }
      ]
    },
    include: postInclude,
    order: [
      ['created_at', isPrev ? 'DESC' : 'ASC'],
      ['post_id', isPrev ? 'DESC' : 'ASC']
    ]
  });
}

// 彻底删除（后台入口）：自开事务调级联删除。图片引用随行消失，物理文件由 GC 对账宽限后回收
async function forceRemove(postId) {
  await sequelize.transaction((t) => removePostCascade(postId, t));
}

module.exports = {
  tagInclude,
  groupByBeijingMonth,
  findAdjacentPost,
  createWithRefs,
  updateWithRefs,
  softRemove,
  removePostCascade,
  forceRemove
};
