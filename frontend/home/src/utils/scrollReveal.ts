/**
 * 滚动进入时的柔和出现（列表卡片、日记照片、专栏 CD 等标记了 data-reveal 的元素）。
 * 元素在首屏直接显示，只有还在视口下方时才先藏起来，滚到面前再逐个轻轻浮上来。
 */

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'
const VISIBLE_EDGE = 0.94
const MAX_STAGGER_ORDER = 5
const REVEAL_INTERVAL = 400
const REVEAL_FALLBACK_MS = 1300
const REVEAL_ANIMATION = 'yulabu-reveal-in'

type RevealWindow = Window & {
  __yulabuScrollRevealBound?: boolean
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCE_QUERY).matches
}

/** 绑定滚动出现观察器；由 Layout 入口脚本调用一次 */
export function initScrollReveal(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const win = window as RevealWindow
  if (win.__yulabuScrollRevealBound) return
  win.__yulabuScrollRevealBound = true

  let observer: IntersectionObserver | null = null
  let scanQueued = false
  let checkTimer = 0

  function finish(el: HTMLElement) {
    el.dataset.revealState = 'done'
    el.style.removeProperty('--reveal-order')
  }

  function pendingList(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('[data-reveal-state="pending"]')]
  }

  function reveal(el: HTMLElement, order: number) {
    el.style.setProperty('--reveal-order', String(order))
    el.dataset.revealState = 'in'
    let fallback = 0
    const finishOnce = () => {
      el.removeEventListener('animationend', onEnd)
      if (fallback) window.clearTimeout(fallback)
      finish(el)
    }
    const onEnd = (event: AnimationEvent) => {
      if (event.target !== el || event.animationName !== REVEAL_ANIMATION) return
      finishOnce()
    }
    el.addEventListener('animationend', onEnd)
    fallback = window.setTimeout(finishOnce, REVEAL_FALLBACK_MS)
  }

  function revealBatch(elements: HTMLElement[]) {
    if (!elements.length) return
    // 同一批进入视口的元素按从上到下、从左到右排个轻错峰
    elements.sort((a, b) => {
      const ra = a.getBoundingClientRect()
      const rb = b.getBoundingClientRect()
      return ra.top - rb.top || ra.left - rb.left
    })
    elements.forEach((el, index) => {
      if (!el.isConnected || el.dataset.revealState !== 'pending') return
      reveal(el, Math.min(index, MAX_STAGGER_ORDER))
    })
  }

  function getObserver(): IntersectionObserver {
    if (observer) return observer
    observer = new IntersectionObserver(
      (entries) => {
        const visible: HTMLElement[] = []
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            if (!entry.target.isConnected) observer?.unobserve(entry.target)
            continue
          }
          observer?.unobserve(entry.target)
          if (entry.target instanceof HTMLElement) visible.push(entry.target)
        }
        revealBatch(visible)
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
    )
    return observer
  }

  function checkPendingInView() {
    const pending = pendingList()
    if (!pending.length) return
    if (prefersReducedMotion()) {
      pending.forEach(finish)
      return
    }
    const viewportEdge = window.innerHeight * VISIBLE_EDGE
    const visible: HTMLElement[] = []
    for (const el of pending) {
      if (el.getClientRects().length === 0) continue
      const rect = el.getBoundingClientRect()
      if (rect.top >= viewportEdge) continue
      // 已被跳过视口上方（锚点跳转 / 恢复滚动位置）：直接收尾，不补播进场动画
      if (rect.bottom <= 0) {
        observer?.unobserve(el)
        finish(el)
        continue
      }
      observer?.unobserve(el)
      visible.push(el)
    }
    revealBatch(visible)
    if (pendingList().length) scheduleCheck()
  }

  function scheduleCheck() {
    if (checkTimer) return
    checkTimer = window.setTimeout(() => {
      checkTimer = 0
      checkPendingInView()
    }, REVEAL_INTERVAL)
  }

  function scan() {
    if (prefersReducedMotion()) {
      document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-reveal-state])').forEach(finish)
      return
    }
    const viewportEdge = window.innerHeight * VISIBLE_EDGE
    const io = getObserver()
    const fresh = document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-reveal-state])')
    let hasPending = false
    fresh.forEach((el) => {
      const rect = el.getBoundingClientRect()
      const laidOut = el.getClientRects().length > 0
      // 已在首屏或从上方滚过的元素直接显示；只有还在视口下方（或暂未排版）的才等滚动
      if (laidOut && rect.top < viewportEdge) {
        finish(el)
        return
      }
      el.dataset.revealState = 'pending'
      io.observe(el)
      hasPending = true
    })
    if (hasPending || pendingList().length) scheduleCheck()
  }

  function scheduleScan() {
    if (scanQueued) return
    scanQueued = true
    queueMicrotask(() => {
      scanQueued = false
      scan()
    })
  }

  // Astro 换页会整块替换 body；观察 documentElement 才能在换页后继续发现新元素
  // 仅在新增了元素节点时才调度扫描，避免音乐进度/歌词等纯文本刷新空转
  const mutations = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element) {
          scheduleScan()
          return
        }
      }
    }
  })
  mutations.observe(document.documentElement, { childList: true, subtree: true })

  document.addEventListener('astro:after-swap', scan)
  document.addEventListener('astro:page-load', scan)
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    document.querySelectorAll<HTMLElement>('[data-reveal-state="pending"]').forEach(finish)
  })

  scan()
}
