/**
 * 电台曲目分享链接的唯一契约（纯函数）。
 *
 * 链接形如 /radio?station=<playlistId>&track=<songId>：
 * - station 是台 id，可缺省（缺省时按默认台队列找）；
 * - track 是网易云曲目 id，必填。
 *
 * build 与 parse 同处这一个模块，避免「卡片拼参数、页面解参数」两处各写一份，
 * 改参数名或校验时漏一处就静默失效。URL 与校验都是纯计算，不碰 DOM / store。
 */

export const TRACK_SHARE_PATH = '/radio'

export interface TrackShareParams {
  stationId?: number
  trackId: number
}

function toPositiveInt(value: string | null): number | undefined {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
}

/** 拼 canonical 分享链接；origin 非法或 trackId 非法时返回空串（调用方据此禁用分享） */
export function buildTrackShareUrl(
  origin: string,
  stationId: number | null | undefined,
  trackId: number
): string {
  if (!origin || !Number.isSafeInteger(trackId) || trackId <= 0) return ''

  try {
    const url = new URL(TRACK_SHARE_PATH, origin)
    if (stationId && Number.isSafeInteger(stationId) && stationId > 0) {
      url.searchParams.set('station', String(stationId))
    }
    url.searchParams.set('track', String(trackId))
    return url.href
  } catch {
    return ''
  }
}

/** 解析 location.search；没有合法 track 就当普通电台页 */
export function parseTrackShareParams(search: string): TrackShareParams | null {
  const params = new URLSearchParams(search)
  const trackId = toPositiveInt(params.get('track'))
  if (!trackId) return null

  const stationId = toPositiveInt(params.get('station'))
  return stationId ? { stationId, trackId } : { trackId }
}
