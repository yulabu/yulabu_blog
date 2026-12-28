const AppError = require('@errors/AppError');
// 类型白名单的唯一出处是 utils/imageRefTypes.js（三个真实引用类型 + 伪类型 other）——
// 改前这里手写了第二份，漏了 diary，导致只作日记封面的图任何筛选都查不到
const { IMAGE_LIST_TYPES } = require('@utils/imageRefTypes');
const { parseId, paginate } = require('./common.dto');

const IMAGE_SEARCH_MAX_CHARS = 100;
const ORIGINAL_PATH_MAX_CHARS = 512;
const IMAGE_MATCH_MAX_PATHS = 500;
const IMAGE_MATCH_PATH_MAX_CHARS = 512;
// C0/C1 控制字符与 DEL：文件名/相对路径里的控制字符一律剥掉
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f-\u009f]/g;

// ========== 图片列表查询参数 ==========
// q：可选的原文件名关键词（字符串、trim、限长），空串视为不搜索
function normalizeSearchKeyword(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new AppError(400, '搜索关键词格式不正确');
  }
  const q = value.trim();
  if (!q) return null;
  if (q.length > IMAGE_SEARCH_MAX_CHARS) {
    throw new AppError(400, `搜索关键词不能超过${IMAGE_SEARCH_MAX_CHARS}个字符`);
  }
  return q;
}

function imageListDTO(query) {
  const { page, limit, offset } = paginate(query);
  const type = query.type || null;
  if (type && !IMAGE_LIST_TYPES.includes(type)) {
    throw new AppError(400, '无效的引用类型');
  }
  const q = normalizeSearchKeyword(query.q);
  return { page, limit, offset, type, q };
}

// ========== 批量上传的 original_paths ==========
// multipart 文本字段，JSON 字符串数组，顺序与本次 images 一一对应；缺省表示都没有相对路径。
// 给了就必须是字符串数组且长度与文件数一致；只用于展示与匹配，不参与磁盘读写。
function imageUploadDTO(body, fileCount) {
  const raw = body?.original_paths;
  if (raw === undefined) {
    return { originalPaths: Array(fileCount).fill(null) };
  }
  if (typeof raw !== 'string') {
    throw new AppError(400, '图片相对路径格式不正确');
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AppError(400, '图片相对路径格式不正确');
  }
  if (!Array.isArray(parsed)) {
    throw new AppError(400, '图片相对路径格式不正确');
  }
  if (parsed.length !== fileCount) {
    throw new AppError(400, '图片相对路径数量与上传文件数量不一致');
  }

  const originalPaths = parsed.map((item) => {
    if (typeof item !== 'string') {
      throw new AppError(400, '图片相对路径格式不正确');
    }
    const cleaned = item.replace(CONTROL_CHARS_RE, '');
    if (cleaned.length > ORIGINAL_PATH_MAX_CHARS) {
      throw new AppError(400, `图片相对路径不能超过${ORIGINAL_PATH_MAX_CHARS}个字符`);
    }
    return cleaned || null;
  });
  return { originalPaths };
}

// ========== 文章正文图片匹配的路径列表 ==========
// paths 必须是字符串数组：最多 500 项，每项 trim 后非空且长度不超过 512；空数组合法
function imageMatchDTO(body) {
  const raw = body?.paths;
  if (!Array.isArray(raw)) {
    throw new AppError(400, '图片路径列表格式不正确');
  }
  if (raw.length > IMAGE_MATCH_MAX_PATHS) {
    throw new AppError(400, `一次最多匹配${IMAGE_MATCH_MAX_PATHS}个图片路径`);
  }

  const paths = raw.map((item) => {
    if (typeof item !== 'string') {
      throw new AppError(400, '图片路径格式不正确');
    }
    const path = item.trim();
    if (!path) {
      throw new AppError(400, '图片路径不能为空');
    }
    if (path.length > IMAGE_MATCH_PATH_MAX_CHARS) {
      throw new AppError(400, `图片路径不能超过${IMAGE_MATCH_PATH_MAX_CHARS}个字符`);
    }
    return path;
  });
  return { paths };
}

// ========== 单张图片ID ==========
function imageIdDTO(params) {
  return parseId(params, '图片');
}

// ========== 批量删除的ID列表 ==========
function imageIdsDTO(body) {
  const ids = Array.isArray(body.ids)
    ? [...new Set(body.ids.map(Number).filter(n => n >= 1))]
    : [];
  if (ids.length === 0) {
    throw new AppError(400, '请选择要删除的图片');
  }
  return ids;
}

module.exports = { imageListDTO, imageUploadDTO, imageMatchDTO, imageIdDTO, imageIdsDTO };
