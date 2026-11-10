/**
 * LRC 解析（纯函数）。
 *
 * 网易云返回的是标准 LRC：`[mm:ss.xx]歌词`，同一行可能有多个时间标签；
 * 开头还有 `[00:00.00] 作词 : ...` / `作曲 : ...` 这类元数据行。
 * 这里只保留「有时间标签 + 有正文 + 不是元数据」的行，按时间排序。
 */
export interface LyricLine {
  /** 秒 */
  time: number
  text: string
}

const TIME_TAG = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g

// 元数据行：作词/作曲/编曲/制作人...。只匹配「标签 + 冒号」开头，
// 避免误伤正文里出现这些词的歌词。
const META_LINE =
  /^(?:作词|作曲|编曲|制作人|监制|出品|发行|录音|混音|母带|吉他|贝斯|鼓|键盘|和声|弦乐|统筹|企划|宣传|封面|设计|原唱|OP|SP)\s*[:：]/i

export function parseLrc(raw: string): LyricLine[] {
  if (!raw) return []

  const lines: LyricLine[] = []

  for (const rawLine of raw.split(/\r?\n/)) {
    const times: number[] = []
    for (const match of rawLine.matchAll(TIME_TAG)) {
      const minutes = Number(match[1])
      const seconds = Number(match[2])
      const fraction = match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0
      times.push(minutes * 60 + seconds + fraction)
    }
    if (!times.length) continue

    const text = rawLine.replace(TIME_TAG, '').trim()
    if (!text || META_LINE.test(text)) continue

    for (const time of times) lines.push({ time, text })
  }

  return lines.sort((a, b) => a.time - b.time)
}

/** 二分找当前行；-1 = 还没到第一句 */
export function findLyricIndex(lines: LyricLine[], currentTime: number): number {
  let lo = 0
  let hi = lines.length - 1
  let found = -1

  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].time <= currentTime) {
      found = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }

  return found
}
