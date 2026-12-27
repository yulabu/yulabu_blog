const AppError = require('@errors/AppError');
const { parseId, paginate } = require('./common.dto');
const { tokenizeKeywords } = require('@utils/searchKeywords');

// ========== 创建文章 ==========
// draft 状态下允许空标题/正文（ensureDraft 延迟建草稿），发布必须完整
function createPostDTO(body) {
  const isDraft = body.post_status === 'draft';
  const title = body.post_title?.trim();
  const content = body.post_content;

  if (!isDraft) {
    if (!title) throw new AppError(400, '标题不能为空');
    if (title.length > 32) throw new AppError(400, '标题不能超过32个字符');
    if (!content) throw new AppError(400, '正文不能为空');
  } else if (title && title.length > 32) {
    throw new AppError(400, '标题不能超过32个字符');
  }

  return {
    post_title: title || '未命名草稿',
    post_content: content || '',
    post_summary: normalizeSummary(body.post_summary),
    post_author: (body.post_author || '').trim() || '匿名',
    tag_ids: resolveTagIds(body) ?? [],
    post_cover: normalizeCover(body.post_cover),
    post_status: isDraft ? 'draft' : 'published', // 仅允许 draft / published，外部不可直接置 trash
  };
}

// 标签入参：tag_ids 为数组（去重、最多 8 个）；post_category_id 是旧单分类参数，兼容映射为一个标签
function normalizeTagIds(value) {
  if (!Array.isArray(value)) throw new AppError(400, '标签格式不正确');
  const ids = new Set();
  for (const raw of value) {
    const id = Number(raw);
    if (!Number.isInteger(id) || id < 1) throw new AppError(400, '无效的标签ID');
    ids.add(id);
  }
  if (ids.size > 8) throw new AppError(400, '标签最多选择8个');
  return [...ids];
}

function legacyTagIds(value) {
  if (value === null || value === '' || value === 0) return [];
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new AppError(400, '无效的标签ID');
  return [id];
}

function resolveTagIds(body) {
  if (body.tag_ids !== undefined) return normalizeTagIds(body.tag_ids);
  if (body.post_category_id !== undefined) return legacyTagIds(body.post_category_id);
  return undefined;
}

// 封面 URL 校验：undefined/null 不动（null 为前端无封面时的显式值），trim，空串转 null，≤512
function normalizeCover(value) {
  if (value === undefined || value === null) return null;
  const cover = value.trim();
  if (cover.length > 512) throw new AppError(400, '封面图URL不能超过512个字符');
  return cover || null;
}

// 摘要：trim 后超 128 抛 400（与标题、作者同一口径），空串转 null。
// 改前是静默 slice(0, 128)——后台摘要输入框没有 maxlength，写 200 字会保存成功、内容被砍掉且无提示；
// 现在输入框已加 maxlength=128，这条 400 是 API 直调时的兜底（列宽 post_summary STRING(128) 同源）
function normalizeSummary(value) {
  const summary = (value || '').trim();
  if (summary.length > 128) throw new AppError(400, '摘要不能超过128个字符');
  return summary || null;
}

// ========== 更新文章 ==========
function updatePostDTO(body) {
  const dto = {};

  if (body.post_title !== undefined) {
    const title = body.post_title.trim();
    if (!title && body.post_status !== 'draft') throw new AppError(400, '标题不能为空');
    if (title.length > 32) throw new AppError(400, '标题不能超过32个字符');
    // draft 状态空标题保持默认名（与 createPostDTO 一致）
    dto.post_title = title || '未命名草稿';
  }

  if (body.post_content !== undefined) {
    dto.post_content = body.post_content;
  }

  if (body.post_summary !== undefined) {
    dto.post_summary = normalizeSummary(body.post_summary);
  }

  const tagIds = resolveTagIds(body);
  if (tagIds !== undefined) {
    dto.tag_ids = tagIds;
  }

  if (body.post_cover !== undefined) {
    dto.post_cover = normalizeCover(body.post_cover);
  }

  if (body.post_author !== undefined) {
    const raw = (body.post_author || '').trim();
    if (raw.length > 16) throw new AppError(400, '作者名不能超过16个字符');
    dto.post_author = raw || '匿名';
  }

  // 允许在 published / trash / draft 之间切换
  if (body.post_status === 'published' || body.post_status === 'trash' || body.post_status === 'draft') {
    dto.post_status = body.post_status;
  }

  if (Object.keys(dto).length === 0) {
    throw new AppError(400, '没有需要更新的字段');
  }

  return dto;
}

// ========== 列表分页 ==========
// 旧列表搜索兼容：q 仍是单个字符串，沿用 trim + 截断 32 字符，拆分规则与公开搜索一致
function listKeywords(value) {
  if (typeof value !== 'string') return [];
  const q = value.trim().slice(0, 32);
  return q ? tokenizeKeywords(q) : [];
}

function listPostsDTO(query) {
  const { page, limit, offset } = paginate(query);
  const rawTagId = query.tag_id !== undefined && query.tag_id !== '' ? query.tag_id : query.category_id;
  const tag_id = rawTagId ? Number(rawTagId) : null;
  const keywords = listKeywords(query.q);
  if (tag_id !== null && (!Number.isInteger(tag_id) || tag_id < 1)) {
    throw new AppError(400, '无效的标签ID');
  }
  return { page, limit, offset, tag_id, keywords };
}

// ========== 后台列表分页 ==========
// 公开列表的规则 + status 三态白名单（非白名单值一律不过滤，与改前控制器行为一致）
const ADMIN_POST_STATUSES = ['published', 'trash', 'draft'];

function listAdminPostsDTO(query) {
  const { page, limit, offset } = paginate(query);
  const keywords = listKeywords(query.q);
  const status = ADMIN_POST_STATUSES.includes(query.status) ? query.status : null;
  return { page, limit, offset, keywords, status };
}

// ========== 文章ID ==========
function postIdDTO(params) {
  return parseId(params, '文章');
}

module.exports = { createPostDTO, updatePostDTO, listPostsDTO, listAdminPostsDTO, postIdDTO };