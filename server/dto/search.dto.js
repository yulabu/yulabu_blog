const AppError = require('@errors/AppError');

// 公开搜索入参校验：关键词拆词去重与长度/数量上限、固定页大小与页码范围。
// 把 query 串整理成搜索服务要用的关键词与分页参数，非法输入直接抛 400。
const SEARCH_PAGE_SIZE = 5;
const SEARCH_PAGE_MAX = 1000;
const SEARCH_QUERY_MAX_CHARS = 64;
const SEARCH_MAX_KEYWORDS = 5;

// 按空白拆词、去空、去重（忽略大小写，保留首次出现的写法与顺序）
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

function parsePage(raw) {
  if (raw === undefined) return 1;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new AppError(400, `页码必须是1到${SEARCH_PAGE_MAX}的整数`);
  }
  const page = Number(raw);
  if (!Number.isInteger(page) || page < 1 || page > SEARCH_PAGE_MAX) {
    throw new AppError(400, `页码必须是1到${SEARCH_PAGE_MAX}的整数`);
  }
  return page;
}

// GET /api/search：q 必须是单个非空字符串（≤64 字符、拆词去重后 ≤5 个），page 默认 1（1–1000 的整数）
function searchQueryDTO(query) {
  const rawQ = query.q;
  if (rawQ === undefined || rawQ === null) {
    throw new AppError(400, '搜索关键词不能为空');
  }
  if (typeof rawQ !== 'string') {
    throw new AppError(400, '搜索关键词格式不正确');
  }
  const q = rawQ.trim();
  if (!q) {
    throw new AppError(400, '搜索关键词不能为空');
  }
  if (Array.from(q).length > SEARCH_QUERY_MAX_CHARS) {
    throw new AppError(400, `搜索关键词不能超过${SEARCH_QUERY_MAX_CHARS}个字符`);
  }
  const keywords = tokenizeKeywords(q);
  if (keywords.length > SEARCH_MAX_KEYWORDS) {
    throw new AppError(400, `搜索关键词最多${SEARCH_MAX_KEYWORDS}个`);
  }
  const page = parsePage(query.page);
  return {
    keywords,
    page,
    limit: SEARCH_PAGE_SIZE,
    offset: (page - 1) * SEARCH_PAGE_SIZE
  };
}

module.exports = {
  SEARCH_PAGE_SIZE,
  SEARCH_PAGE_MAX,
  SEARCH_QUERY_MAX_CHARS,
  SEARCH_MAX_KEYWORDS,
  tokenizeKeywords,
  searchQueryDTO
};
