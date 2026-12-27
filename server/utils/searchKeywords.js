// 搜索关键词纯函数工具：按空白拆词、去空、去重（忽略大小写，保留首次出现的写法与顺序）。
// 公开搜索与旧文章列表的入参校验共用同一份拆分规则，不碰 I/O 与数据库。
function tokenizeKeywords(text) {
  const seen = new Set();
  const keywords = [];
  for (const token of String(text).split(/\s+/u)) {
    if (!token) continue;
    const key = token.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    keywords.push(token);
  }
  return keywords;
}

module.exports = { tokenizeKeywords };
