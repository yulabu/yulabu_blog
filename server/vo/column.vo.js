const { toUploadUrl } = require('@utils/uploadUrl');

function columnDetail(column, postCount = 0) {
  return {
    id: column.column_id,
    name: column.column_name,
    desc: column.column_desc || null,
    cover: column.column_cover || null,
    sort_order: column.sort_order,
    status: column.status,
    post_count: postCount,
    created_at: column.createdAt,
    updated_at: column.updatedAt
  };
}

function columnList(columns, countMap = {}) {
  return columns.map(column => columnDetail(column, countMap[column.column_id] || 0));
}

// 标签列表：按 tag_id 升序；category 留作旧单分类字段的兼容输出（取第一个标签）
function tagRefsFromPost(post) {
  const rows = Array.isArray(post.tags) ? post.tags : (post.category ? [post.category] : []);
  return rows
    .slice()
    .sort((a, b) => Number(a.tag_id) - Number(b.tag_id))
    .map((tag) => ({ id: tag.tag_id, name: tag.tag_name }));
}

// 专栏详情中的文章项
// cover 必须带上：前台点击条目时把整个对象交给文章过渡卡片（utils/postSplash），
// 卡片读 post.cover 取封面图；漏了这个字段，从专栏进文章就只剩首字兜底
function columnPostItem(post, sort) {
  const tags = tagRefsFromPost(post);
  return {
    id: post.post_id,
    title: post.post_title,
    summary: post.post_summary || null,
    cover: post.post_cover || null,
    category: tags[0] || null,
    tags,
    createdAt: post.createdAt,
    sort: sort
  };
}

// 上一篇/下一篇：含封面/缩略图/标签/摘要/日期，供文末列表同款富卡片及过渡卡片使用
function prevNextVO(post) {
  if (!post) return { post: null };
  const tags = tagRefsFromPost(post);
  return {
    post: {
      id: post.post_id,
      title: post.post_title,
      summary: post.post_summary || null,
      cover: post.post_cover || null,
      coverThumb: post.coverImage ? toUploadUrl(post.coverImage.thumb_path) : null,
      category: tags[0] || null,
      tags,
      createdAt: post.createdAt || null
    }
  };
}

module.exports = { columnDetail, columnList, columnPostItem, prevNextVO };