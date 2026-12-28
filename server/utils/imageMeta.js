// 图片原始元数据清洗：控制字符剥离、原始文件名与相对路径归一化及长度常量。
// 纯字符串变换，供 DTO 校验与上传落库共用，不碰 I/O 与数据库。
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f-\u009f]/g
const ORIGINAL_NAME_MAX_CHARS = 255
const ORIGINAL_PATH_MAX_CHARS = 512

function stripControlChars(value) {
  return String(value ?? '').replace(CONTROL_CHARS_RE, '')
}

// 按码点截断，中文与 emoji 不会被切成半个代理对
function truncateCodePoints(text, maxChars) {
  const chars = Array.from(text)
  if (chars.length <= maxChars) return text
  return chars.slice(0, maxChars).join('')
}

// 原始文件名只保留 basename（兼容 / 与 \ 两种分隔符），去掉控制字符并限制到列宽
function normalizeOriginalName(name) {
  if (typeof name !== 'string') return null
  const base = name.replace(/\\/g, '/').split('/').pop() || ''
  const cleaned = stripControlChars(base)
  if (!cleaned) return null
  return truncateCodePoints(cleaned, ORIGINAL_NAME_MAX_CHARS)
}

// 相对路径只用于展示与匹配，不参与磁盘读写；空字符串按无路径处理
function normalizeOriginalPath(value) {
  if (typeof value !== 'string') return null
  const cleaned = stripControlChars(value)
  return cleaned || null
}

module.exports = {
  ORIGINAL_NAME_MAX_CHARS,
  ORIGINAL_PATH_MAX_CHARS,
  stripControlChars,
  normalizeOriginalName,
  normalizeOriginalPath
}
