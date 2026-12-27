const { toUploadUrl } = require('@utils/uploadUrl');

function postDetail(post) {
  const tags = tagRefsFromPost(post);
  return {
    id: post.post_id,
    title: post.post_title,
    content: post.post_content,
    summary: post.post_summary,
    author: post.post_author,
    // category 是旧单分类字段的兼容输出（取第一个标签），新代码读 tags
    category: tags[0] || null,
    tags,
    column: post.columnPost && post.columnPost.column ? toColumn(post.columnPost.column) : null,
    cover: post.post_cover || null,
    status: post.post_status,
    viewCount: post.view_count || 0,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

// 文章标签列表：按 tag_id 升序保证输出稳定；兼容旧 category include（回滚时仍能出标签）
function tagRefsFromPost(post) {
  const rows = Array.isArray(post.tags) ? post.tags : (post.category ? [post.category] : []);
  return rows
    .slice()
    .sort((a, b) => Number(a.tag_id) - Number(b.tag_id))
    .map(toCategory);
}

// 文章列表项 VO
// 比详情多一个 coverThumb：列表里的**小卡**封面用 400px 缩略图（显示宽只有 112–182px，
// 2x/3x 屏都够清晰），大图卡与文章页/过渡卡片仍用 cover 原图。取不到时为 null
// （外链封面、没有 image 记录的老数据，以及未 include coverImage 的后台查询），
// 前端一律 `coverThumb || cover` 回退。
// URL 前缀的唯一出处是 utils/uploadUrl（护栏断言⑦ 守着「别处不许手拼 /uploads/」）
function postSummary(post) {
  const { content, ...rest } = postDetail(post);
  return {
    ...rest,
    coverThumb: post.coverImage ? toUploadUrl(post.coverImage.thumb_path) : null,
  };
}

// 内部：标签字段转换
function toCategory(tag) {
  return {
    id: tag.tag_id,
    name: tag.tag_name,
  };
}

// 内部：专栏字段转换
function toColumn(column) {
  return {
    id: column.column_id,
    name: column.column_name,
  };
}

module.exports = { postDetail, postSummary, tagRefsFromPost };