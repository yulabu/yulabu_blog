import { apiGet } from './client'
import type { PostSummary } from './post'

/** 搜索结果项：文章列表项字段 + 服务端生成的纯文本正文片段 */
export interface SearchPost extends PostSummary {
  snippet: string
}

/** 公开搜索响应（GET /search）：posts 在列表项字段基础上带 snippet */
export interface SearchResults {
  posts: SearchPost[]
  total: number
  page: number
  totalPages: number
}

/** 服务端固定的搜索页大小；前端不传 pageSize，只传关键词与页码 */
export const SEARCH_PAGE_SIZE = 5

/** 公开搜索：只查已发布文章，关键词匹配标题 / 摘要 / 正文 */
export function searchPosts(q: string, page = 1) {
  return apiGet<SearchResults>('/search', { q, page })
}
