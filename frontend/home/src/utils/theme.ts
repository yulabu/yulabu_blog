/**
 * 全站主题时间规则（纯函数）：未手动选择主题时，本地 06:00–18:00 亮色，其余暗色。
 * 首帧内联脚本（Layout / 首页封面）与客户端自动切换共用同一组常量。
 */
export const THEME_KEY = 'theme'
export const AUTO_LIGHT_START_HOUR = 6
export const AUTO_LIGHT_END_HOUR = 18

export type Theme = 'light' | 'dark'

export function timeThemeAt(date: Date = new Date()): Theme {
  const hour = date.getHours()
  return hour >= AUTO_LIGHT_START_HOUR && hour < AUTO_LIGHT_END_HOUR ? 'light' : 'dark'
}

/** 距下一次 06:00/18:00 边界的毫秒数（多等 1 秒，避免定时器提前醒来） */
export function msUntilNextThemeBoundary(now: Date = new Date()): number {
  const next = new Date(now)
  next.setMinutes(0, 0, 0)
  const hour = now.getHours()
  if (hour < AUTO_LIGHT_START_HOUR) {
    next.setHours(AUTO_LIGHT_START_HOUR)
  } else if (hour < AUTO_LIGHT_END_HOUR) {
    next.setHours(AUTO_LIGHT_END_HOUR)
  } else {
    next.setHours(AUTO_LIGHT_START_HOUR)
    next.setDate(next.getDate() + 1)
  }
  return Math.max(next.getTime() - now.getTime() + 1000, 1000)
}
