import { apiGet } from './client'

/**
 * 音乐歌单（后端 /api/music/*，数据源是站长配置的网易云公开歌单）。
 * 端点、参数与类型同处一个资源模块，类型以 server/vo/music.vo.js 为基准。
 */

export interface MusicAlbum {
  id: number | null
  name: string | null
  /** 封面（https，已带 300px 尺寸参数）；取不到时为 null，消费方自行回退 */
  cover: string | null
}

export interface MusicTrack {
  id: number
  name: string
  artists: string[]
  album: MusicAlbum
  durationMs: number
  trackNo: number
  /** 网易云的付费标记原值（0 免费 / 1 VIP / 8 低音质免费档）。
   *  **不是能不能播的判据** —— 一律以 getTrackStream 的 playable 为准 */
  fee: number
}

export interface MusicPlaylist {
  id: number
  name: string
  /** 电台卡片与背景共用的封面（https，已带 500px 尺寸参数；卡片只显示 260px） */
  cover: string | null
  trackCount: number
  updatedAt: number | null
  tracks: MusicTrack[]
}

/** 电台目录项（不带曲目）：列表、切台与「默认台」标记从这里来 */
export interface MusicStation {
  id: number
  name: string
  cover: string | null
  trackCount: number
  updatedAt: number | null
  /** 由 NETEASE_PLAYLIST_IDS 配置的默认台（blog）；首屏队列的来源 */
  isDefault: boolean
}

/**
 * 直链解析结果。
 * 可播时给 url 与 expiresAt（epoch ms，网易云直链 20 分钟过期，到点要重新解析）；
 * 不可播是**正常状态**（200）：reason 为 vip / region / unknown，界面据此标注并跳下一首。
 */
export type TrackStream =
  | { playable: true; url: string; expiresAt: number; br: number; level: string; type: string }
  | { playable: false; reason: 'vip' | 'region' | 'unknown' }

/** 单曲歌词：原始 LRC 文本；空串 = 上游没有歌词（纯音乐等） */
export interface MusicLyric {
  lrc: string
}

/** 默认播放队列（含全部曲目）：刊头播放器 / 其它页迷你条共用，契约不变 */
export function getMusicPlaylists() {
  return apiGet<{ playlists: MusicPlaylist[] }>('/music/playlists')
}

/** 电台目录（不带曲目）：20 个自建公开台 + 配置的默认台 */
export function getMusicCatalog() {
  return apiGet<{ playlists: MusicStation[] }>('/music/catalog')
}

/** 单台详情（含曲目）：只对目录内的台放行，其余回 404 */
export function getMusicPlaylist(id: number) {
  return apiGet<MusicPlaylist>(`/music/playlists/${id}`)
}

/**
 * 逐曲直链：只对配置歌单或目录内歌单的曲目放行（后端白名单），其余回 404。
 * 切台后的队列要带 playlistId；默认台不带，走后端配置歌单的白名单。
 */
export function getTrackStream(trackId: number, playlistId?: number) {
  return apiGet<TrackStream>(
    `/music/tracks/${trackId}/url`,
    playlistId ? { playlist: playlistId } : undefined,
  )
}

/**
 * 单曲歌词：与直链共用白名单；默认台不带 playlistId，切台后带上。
 * 返回原始 LRC，时间轴解析与元数据过滤在前端做。
 */
export function getTrackLyric(trackId: number, playlistId?: number) {
  return apiGet<MusicLyric>(
    `/music/tracks/${trackId}/lyric`,
    playlistId ? { playlist: playlistId } : undefined,
  )
}
