const AppError = require('@errors/AppError');

// 路径/请求体里的单个 id：默认读 params.id，也可指定键名（如 :postId、body 里的 post_id）
// ——这是全站唯一的 id 校验实现（改前散着三套：这里、diary.dto 自写 parseInt、columnController 内联 Number）
function parseId(params, label, key = 'id') {
  const id = Number(params[key]);
  if (!Number.isInteger(id) || id < 1) throw new AppError(400, `无效的${label}ID`);
  return id;
}

const PAGINATION_MAX_PAGE = 1000;

// 严格页码：缺省为 1；传了必须是 1–1000 的十进制整数字符串（数组/空串/小数/越界一律 400）
function parseStrictPage(raw) {
  if (raw === undefined) return 1;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new AppError(400, `页码必须是1到${PAGINATION_MAX_PAGE}的整数`);
  }
  const page = Number(raw);
  if (!Number.isInteger(page) || page < 1 || page > PAGINATION_MAX_PAGE) {
    throw new AppError(400, `页码必须是1到${PAGINATION_MAX_PAGE}的整数`);
  }
  return page;
}

// 普通分页：page / limit 宽松解析（非法值退回默认值并夹在范围内）。
// 严格模式（options.strict）：页码非法直接 400，limit 固定为 options.pageSize、不读 query.limit
function paginate(query, options = {}) {
  if (options.strict) {
    const page = parseStrictPage(query.page);
    const limit = options.pageSize ?? 10;
    return { page, limit, offset: (page - 1) * limit };
  }
  const page = Math.min(PAGINATION_MAX_PAGE, Math.max(parseInt(query.page) || 1, 1));
  const limit = Math.min(50, Math.max(1, parseInt(query.limit) || 10));
  return { page, limit, offset: (page - 1) * limit };
}

// 页大小式分页：日记两个列表用 pageSize 参数名（前端 home 的构建期烘焙与浏览器端都显式传 20、
// admin 传 10，改名要同时动四个前端文件，故保留这个参数名），上限与 paginate 对齐为 50——
// 不夹的话 ?pageSize=999999 会全表拉取再逐行取封面关联
function paginateBySize(query, defaultSize = 20) {
  const page = Math.min(1000, Math.max(parseInt(query.page) || 1, 1));
  const pageSize = Math.min(50, Math.max(parseInt(query.pageSize) || defaultSize, 1));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

module.exports = { parseId, paginate, paginateBySize };
