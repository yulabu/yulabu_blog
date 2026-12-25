import { apiGet } from './client'

/**
 * 看片记录（后端 /api/watch，数据源是站长 B 站公开追番列表）。
 * 零建表纯只读：类型以 server/vo/watch.vo.js 为基准。
 */

export type WatchStatus = 'all' | 'doing' | 'done' | 'wish'
export type WatchItemStatus = Exclude<WatchStatus, 'all'>

export interface WatchItem {
  id: string
  title: string
  cover: string | null
  typeName: string
  status: WatchItemStatus
  totalEps: number | null
  progress: number | null
  progressText: string | null
  isFinish: boolean
  indexShow: string | null
  score: number | null
  synopsis: string | null
  styles: string[]
  badge: string | null
  externalUrl: string
}

export interface WatchStats {
  all: number
  doing: number
  done: number
  wish: number
}

export interface WatchListResponse {
  enabled: boolean
  items: WatchItem[]
  total: number
  page: number
  pageSize: number
  stats: WatchStats
  fetchedAt: number | null
}

export const WATCH_PAGE_SIZE = 24

export function getWatches(page = 1, status: WatchStatus = 'all', pageSize = WATCH_PAGE_SIZE) {
  return apiGet<WatchListResponse>('/watch', {
    status,
    page,
    pageSize
  })
}
