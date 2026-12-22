import type { Diary } from '@/api/diary'
import { beijingShifted } from '@/utils/date'

// 日记的展示派生。后端 diary 表只有 content / images / created_at 三个业务字段，
// 标题是正文首行（沿用旧日记页的约定），没有 title / summary 列。

/** 正文首行 = 标题 */
export function diaryTitle(diary: Diary): string {
  const first = (diary.content || '').split('\n')[0].trim()
  return first || '无题'
}

/** 正文其余部分（保留作者自己的换行） */
export function diaryBody(diary: Diary): string {
  return (diary.content || '').split('\n').slice(1).join('\n').trim()
}

/** 压成一行的摘要，给照片卡的批注用 */
export function diaryExcerpt(diary: Diary, max = 44): string {
  const body = diaryBody(diary).replace(/\s+/g, ' ').trim()
  if (!body) return ''
  return body.length > max ? body.slice(0, max) + '…' : body
}

/** 照片卡与日记本过渡封面用图：小卡优先 400px 缩略图；大跨度横图传 preferOriginal 用原图保清晰 */
export function diaryCover(diary: Diary, preferOriginal = false): string {
  const original = diary.images && diary.images[0]
  if (preferOriginal && original) return original
  return diary.coverThumb || original || ''
}

/** 真实宽高比（宽 / 高），缺失或异常返回 null */
export function diaryAspect(diary: Diary): number | null {
  const w = Number(diary.coverWidth)
  const h = Number(diary.coverHeight)
  if (!w || !h || w <= 0 || h <= 0) return null
  return w / h
}

/** 拼贴排布的视觉权重：横图宽、竖图窄、纸笺适中；
 *  下限 0.72 保证细长竖图里的标题/日期仍有舒适宽度，不裁切图片本身 */
export function diaryLayoutWeight(diary: Diary): number {
  const aspect = diaryAspect(diary)
  if (aspect === null) return 0.92
  return Math.min(1.9, Math.max(0.72, aspect))
}

export interface PackedDiaryItem {
  diary: Diary
  index: number
  weight: number
  isWide: boolean
}

/** 按真实宽高比把日记分成高低错落的有机行（确定性纯函数，SSR 与客户端结果完全一致）。
 *  不同行的目标权重略作浮动，避免每行都是千篇一律的 3 张等宽卡片 */
export function packDiaryRows(diaries: Diary[]): PackedDiaryItem[][] {
  const items: PackedDiaryItem[] = diaries.map((diary, index) => {
    const aspect = diaryAspect(diary)
    return {
      diary,
      index,
      weight: diaryLayoutWeight(diary),
      isWide: aspect !== null && aspect >= 1.25
    }
  })

  const rows: PackedDiaryItem[][] = []
  let current: PackedDiaryItem[] = []
  let sum = 0

  for (const item of items) {
    // 每行目标总权重在 2.85 ~ 3.35 之间自然浮动（由该行首张 id 决定）
    const rowSeed = current.length ? diarySeed(current[0].diary.id, 19) : diarySeed(item.diary.id, 19)
    const target = 2.85 + rowSeed * 0.5

    if (current.length > 0 && sum + item.weight > target + 0.45 && current.length >= 2) {
      rows.push(current)
      current = []
      sum = 0
    }
    current.push(item)
    sum += item.weight

    // 最多 4 张一行，或已达目标权重且至少 2 张时收行
    if (current.length >= 4 || (current.length >= 2 && sum >= target)) {
      rows.push(current)
      current = []
      sum = 0
    }
  }

  if (current.length) rows.push(current)
  return rows
}

// —— 下面这些「每张卡长得不一样」的派生值必须是 id 的纯函数 ——
// 照片墙在构建期预渲染、客户端再水合：掺进 Math.random() 会让 SSR 与客户端算出不同
// 结果，触发水合不一致（本项目实测过高危形态）。所以统一走一个确定性哈希。
function diarySeed(id: number, salt = 0): number {
  const n = (Number(id) || 0) + salt * 7919
  let h = 2166136261 ^ n
  h = Math.imul(h ^ (h >>> 13), 16777619)
  h ^= h >>> 16
  return Math.abs(h % 10000) / 10000
}

/** 胶带的季节档位（0 春 / 1 夏 / 2 秋 / 3 冬），按日记的北京月份划分。
 *  胶带色是恒定令牌 --gallery-tape-1..4（纸是白天材质，不随主题翻转） */
export function diaryQuarter(date: string): number {
  const d = new Date(date)
  if (isNaN(d.getTime())) return 0
  const month = beijingShifted(d).getUTCMonth() + 1
  return Math.min(3, Math.floor((month - 1) / 3))
}

/** 日记本里那张「贴上去的照片」的倾斜角（-1.6° ~ 1.6°），纯装饰 */
export function diaryPhotoTilt(id: number): number {
  return (diarySeed(id, 3) - 0.5) * 3.2
}

// 照片墙的视觉派生：倾斜/胶带由 id 纯函数决定，构建期与客户端一致。
// 这不是"随机顺序"——列表顺序仍由接口决定，这些只让每张卡长得不一样。
// 图片比例不在这里派生：照片卡按列宽缩放、高 auto，真实比例由 coverWidth/Height
// （img 的 width/height 属性）在加载前预留。

/** 卡片在墙上的轻微倾斜（-2.6° ~ 2.6°），打破横平竖直的刻板感 */
export function diaryCardTilt(id: number): number {
  return (diarySeed(id, 7) - 0.5) * 5.2
}

/** 卡片在同行内的垂直错落偏移（-10px ~ +22px），让上缘下缘不再齐刷刷拉一条直线 */
export function diaryCardOffset(id: number): number {
  return Math.round((diarySeed(id, 11) - 0.32) * 32)
}

/** 拍立得纸底留白微差（8px ~ 14px），像不同批次冲印的相纸 */
export function diaryCaptionPad(id: number): number {
  return Math.round(8 + diarySeed(id, 17) * 8)
}

/** 胶带：null = 不贴；否则支持左上 / 右上 / 居中短条 / 双角斜贴（约 78% 概率） */
export type TapePlacement = 'left' | 'right' | 'center' | 'both'

export function diaryTape(id: number): { side: TapePlacement; angle: number } | null {
  const s = diarySeed(id, 9)
  if (s < 0.22) return null
  const angle = (diarySeed(id, 13) - 0.5) * 16
  if (s < 0.48) return { side: 'left', angle }
  if (s < 0.72) return { side: 'right', angle }
  if (s < 0.88) return { side: 'center', angle: angle * 0.6 }
  return { side: 'both', angle: angle * 0.5 }
}
