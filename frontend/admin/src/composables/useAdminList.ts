// 后台列表通用状态：三态数据、错误文案与重试、请求序号防竞态、同 tick 重复调用合并。
// 只有最新一次请求的响应或错误能更新列表状态，旧响应和旧错误一律丢弃。
import { ref, watch, onMounted, getCurrentScope, onScopeDispose } from 'vue'
import { useMessageBox } from './useMessageBox'

export interface UseAdminListOptions<T> {
  pageSize?: number
  paginated?: boolean
  immediate?: boolean
  errorMessage?: string
  extractList?: (data: any) => T[]
  extractTotalPages?: (data: any) => number
}

export function useAdminList<T = any>(
  fetchFn: (page: number, pageSize: number) => Promise<any>,
  options: UseAdminListOptions<T> = {}
) {
  const {
    pageSize = 10,
    paginated = true,
    immediate = true,
    errorMessage = '获取列表失败',
    extractList = (data) => data?.list ?? data,
    extractTotalPages = (data) => data?.totalPages ?? 1
  } = options

  const { toast } = useMessageBox()
  const items = ref<T[]>([])
  const loading = ref(false)
  const page = ref(1)
  const totalPages = ref(1)
  const error = ref('')

  let latestSeq = 0
  let scheduled: { seq: number; promise: Promise<void> } | null = null

  function readError(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) {
      const message = (e as { message?: unknown }).message
      if (typeof message === 'string' && message.trim()) return message
    }
    return errorMessage
  }

  async function runRequest(seq: number) {
    if (seq !== latestSeq) return
    const requestPage = page.value
    try {
      const data = await fetchFn(requestPage, pageSize)
      if (seq !== latestSeq) return
      items.value = extractList(data) ?? []
      totalPages.value = paginated ? extractTotalPages(data) : 1
    } catch (e) {
      if (seq !== latestSeq) return
      error.value = readError(e)
      // 兼容尚未接入 error 状态的旧页面：失败仍然弹出轻提示，不静默
      toast(error.value, 'error')
    } finally {
      if (seq === latestSeq) loading.value = false
    }
  }

  // 同一事件循环内的重复调用（如先设 page.value = 1 再手动 fetch()）合并为一次请求；
  // 请求在微任务里读取最新的 page 与筛选值，已发出的旧请求靠递增序号作废
  function fetch(): Promise<void> {
    if (scheduled) return scheduled.promise

    const seq = ++latestSeq
    loading.value = true
    error.value = ''

    let release!: () => void
    const promise = new Promise<void>((resolve) => {
      release = resolve
    })
    scheduled = { seq, promise }

    queueMicrotask(() => {
      if (scheduled?.seq === seq) scheduled = null
      runRequest(seq).then(release, release)
    })

    return promise
  }

  function refresh() {
    return fetch()
  }

  if (immediate) {
    if (paginated) {
      watch(page, fetch, { immediate: true })
    } else {
      onMounted(fetch)
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      latestSeq += 1
      scheduled = null
    })
  }

  return { items, loading, page, totalPages, error, fetch, refresh }
}
