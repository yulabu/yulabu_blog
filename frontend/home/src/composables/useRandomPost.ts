/**
 * 随机阅读：取一次归档（模块级缓存）后随机跳一篇已发布文章。
 * 归档列表发新文章无需构建；同一会话内缓存，失败给出 toast。
 */
import { navigate } from 'astro:transitions/client'
import { getArchive } from '@/api/post'
import { useToast } from '@/stores/toast'

let cachedIds: number[] | null = null
let pending = false

export function useRandomPost() {
  const { toast } = useToast()

  async function openRandom() {
    if (pending) return
    pending = true
    try {
      if (!cachedIds) {
        const data = await getArchive()
        cachedIds = (data.archives || []).flatMap((year) =>
          year.months.flatMap((month) => month.posts.map((post) => post.id))
        )
      }
      if (!cachedIds.length) {
        toast('还没有文章可以随机', 'error')
        return
      }
      const match = window.location.pathname.match(/^\/post\/(\d+)/)
      const currentId = match ? Number(match[1]) : 0
      const pool =
        cachedIds.length > 1
          ? cachedIds.filter((id) => id !== currentId)
          : cachedIds
      const pick = pool[Math.floor(Math.random() * pool.length)]
      navigate(`/post/${pick}`)
    } catch {
      toast('随机阅读失败，请稍后重试', 'error')
    } finally {
      pending = false
    }
  }

  return { openRandom }
}
