import { apiGet } from './client'

/** 分类（后端 tag 表；count 是分类下已发布文章数） */
export interface Tag {
  id: number
  name: string
  count: number
}

// 博客页的索引带与标签数据都在 HomeView 一个岛里，同一次页面加载只会取一次；
// 缓存留给「同一页多个消费者 / 软导航立刻回 /blog」的场景（模块级短时缓存，
// 与 stores/ 的模块单例同一套做法）。TTL 很短，软导航后仍会重新取。
const TAGS_TTL_MS = 2000
let cached: { at: number; promise: Promise<Tag[]> } | null = null

export function getTags(): Promise<Tag[]> {
  const now = Date.now()
  if (cached && now - cached.at < TAGS_TTL_MS) return cached.promise

  const promise = apiGet<Tag[]>('/tags').catch((err) => {
    if (cached?.promise === promise) cached = null
    throw err
  })
  cached = { at: now, promise }
  return promise
}
