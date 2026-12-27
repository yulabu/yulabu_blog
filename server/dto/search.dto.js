const AppError = require('@errors/AppError');
const { paginate } = require('./common.dto');
const { tokenizeKeywords } = require('@utils/searchKeywords');

// 公开搜索入参校验：关键词长度/数量上限与固定页大小（分页统一走 common.dto 的严格模式）。
// 把 query 串整理成搜索服务要用的关键词与分页参数，非法输入直接抛 400。
const SEARCH_PAGE_SIZE = 5;
const SEARCH_QUERY_MAX_CHARS = 64;
const SEARCH_MAX_KEYWORDS = 5;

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
  if (q.length > SEARCH_QUERY_MAX_CHARS) {
    throw new AppError(400, `搜索关键词不能超过${SEARCH_QUERY_MAX_CHARS}个字符`);
  }
  const keywords = tokenizeKeywords(q);
  if (keywords.length > SEARCH_MAX_KEYWORDS) {
    throw new AppError(400, `搜索关键词最多${SEARCH_MAX_KEYWORDS}个`);
  }
  const { page, limit, offset } = paginate(query, { strict: true, pageSize: SEARCH_PAGE_SIZE });
  return {
    keywords,
    page,
    limit,
    offset
  };
}

module.exports = { searchQueryDTO };
