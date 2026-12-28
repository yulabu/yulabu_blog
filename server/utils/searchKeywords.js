// 搜索关键词与 LIKE 模式纯函数工具：拆词、去重、LIKE 通配符转义。
// 公开搜索、文章列表与图片库搜索共用同一份规则，不碰 I/O 与数据库。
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

// LIKE 模式转义：%、_、\ 按普通字符匹配（MySQL LIKE 默认转义符是反斜杠）
function escapeLikePattern(keyword) {
  return String(keyword).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

module.exports = { tokenizeKeywords, escapeLikePattern };
