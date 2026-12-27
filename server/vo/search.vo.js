// 搜索出参转换：在既有文章列表项字段上追加纯文本片段。
// 把服务层结果组装成前端搜索弹窗用的 { posts, total, page, totalPages }。
const { postSummary } = require('./post.vo');

function searchResultVO({ items, total, page, totalPages }) {
  return {
    posts: items.map(({ post, snippet }) => ({
      ...postSummary(post),
      snippet
    })),
    total,
    page,
    totalPages
  };
}

module.exports = { searchResultVO };
