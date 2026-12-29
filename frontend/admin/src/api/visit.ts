import http from '@/utils/http'
import type {
  PaginatedVisitLogs,
  VisitDateRange,
  VisitOverview,
  VisitStats
} from '@/types/api'

export interface AdminVisitQuery {
  page?: number
  limit?: number
  dateRange?: VisitDateRange
  q?: string
  ip?: string
  postId?: number
  referrer?: string
  onlyPost?: boolean
  excludeBot?: boolean
}

export function getAdminVisits(options: AdminVisitQuery = {}) {
  const {
    page = 1,
    limit = 20,
    dateRange,
    q,
    ip,
    postId,
    referrer,
    onlyPost,
    excludeBot
  } = options

  const params: Record<string, string | number> = { page, limit }
  if (dateRange) params.dateRange = dateRange
  if (q) params.q = q
  if (ip) params.ip = ip
  if (postId !== undefined && postId > 0) params.post_id = postId
  if (referrer) params.referrer = referrer
  if (onlyPost) params.onlyPost = '1'
  if (excludeBot) params.excludeBot = '1'

  return http.get<PaginatedVisitLogs>('/admin/visits', { params })
}

export function getVisitOverview(
  dateRange: VisitDateRange,
  excludeBot = false,
  trendDays?: 7 | 30 | 90
) {
  const params: Record<string, string | number> = {
    dateRange,
    excludeBot: excludeBot ? '1' : '0'
  }
  if (trendDays !== undefined) params.trendDays = trendDays
  return http.get<VisitOverview>('/admin/visits/overview', { params })
}

export function getVisitStats() {
  return http.get<VisitStats>('/admin/visits/stats')
}

export function clearAllVisits() {
  return http.delete<{ message: string; deletedCount: number }>('/admin/visits')
}
