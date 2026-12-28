export function formatDate(date: Date | string | number): string {
  const d = new Date(date)
  if (isNaN(d.getTime())) return '-'
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function formatDateTime(date: Date | string | number): string {
  const d = new Date(date)
  if (isNaN(d.getTime())) return '-'
  return `${formatDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatDateTimeFull(date: Date | string | number): string {
  const d = new Date(date)
  if (isNaN(d.getTime())) return '-'
  return `${formatDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function formatShortDateTime(date: Date | string | number): string {
  const d = new Date(date)
  if (isNaN(d.getTime())) return '-'
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// 北京时间（UTC+8）日期时间：后台表格/卡片中需要固定按北京时间展示时使用，
// 不随浏览器本地时区变化
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000

export function formatBeijingDateTime(date: Date | string | number): string {
  const d = new Date(date)
  if (isNaN(d.getTime())) return '-'
  const shifted = new Date(d.getTime() + BEIJING_OFFSET_MS)
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}
