/**
 * 站内页面之间的轻量换页过渡（ClientRouter 软导航）。
 * 旧页内容快速淡出、新页内容轻轻上浮出现；封面 ↔ 内页的圆形幕布由 pageReveal.ts 负责。
 */

const LEAVE_DURATION = 140
const ENTER_DURATION = 300
const ENTER_CLEANUP = ENTER_DURATION + 120
const SPLASH_FRESH_MS = 1500
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'
// 封面（独立整页）与电台（自带拉幕）不走这套轻过渡
const SKIP_PATHS = new Set(['/', '/radio'])

interface AstroNavEvent extends Event {
  from?: URL
  to?: URL
  navigationType?: string
  loader?: () => Promise<void>
  signal?: AbortSignal
  newDocument?: Document
}

type MotionWindow = Window & {
  __yulabuInnerPageTransitionBound?: boolean
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCE_QUERY).matches
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

/** 目标页已由 PostSplash / ColumnCdSplash 全屏转场接管时，不再叠加底下的轻淡出/淡入 */
function hasActiveSplash(to: URL): boolean {
  const now = Date.now()
  const postSplash = window.__yulabuSplash
  if (
    postSplash &&
    now - postSplash.t0 < SPLASH_FRESH_MS &&
    to.pathname === `/post/${postSplash.id}`
  ) {
    return true
  }
  const colSplash = window.__yulabuColumnSplash
  if (
    colSplash &&
    now - colSplash.t0 < SPLASH_FRESH_MS &&
    to.pathname === `/columns/${colSplash.id}`
  ) {
    return true
  }
  return false
}

function shouldAnimate(from: URL | undefined, to: URL | undefined): boolean {
  if (!from || !to) return false
  if (from.origin !== to.origin) return false
  if (from.pathname === to.pathname && from.search === to.search) return false
  if (SKIP_PATHS.has(from.pathname) || SKIP_PATHS.has(to.pathname)) return false
  if (hasActiveSplash(to)) return false
  return true
}

/** 绑定 Astro ClientRouter 的换页生命周期；由 Layout 入口脚本调用一次 */
export function initInnerPageTransition(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const win = window as MotionWindow
  if (win.__yulabuInnerPageTransitionBound) return
  win.__yulabuInnerPageTransitionBound = true

  const root = document.documentElement
  let enterTimer = 0
  let leaveToken = 0
  let cleanupEnterAnim: (() => void) | null = null

  function clearEnterState() {
    if (enterTimer) {
      window.clearTimeout(enterTimer)
      enterTimer = 0
    }
    if (cleanupEnterAnim) {
      cleanupEnterAnim()
      cleanupEnterAnim = null
    }
    root.removeAttribute('data-page-enter')
  }

  function finishLeave(token: number) {
    if (token !== leaveToken) return
    root.removeAttribute('data-page-leaving')
  }

  document.addEventListener('astro:before-preparation', (event) => {
    const nav = event as AstroNavEvent
    if (nav.defaultPrevented) return
    // 浏览器前进/后退保持即时恢复，不叠加动画
    if (nav.navigationType === 'traverse') return
    if (!shouldAnimate(nav.from, nav.to)) return
    if (prefersReducedMotion()) return
    const originalLoader = nav.loader
    if (!originalLoader) return
    const token = (leaveToken += 1)
    const onAbort = () => finishLeave(token)
    nav.signal?.addEventListener('abort', onAbort, { once: true })

    nav.loader = async () => {
      root.setAttribute('data-page-leaving', 'out')
      try {
        // 取数与退场并行：抓得快也把退场走完，抓得慢就让旧页继续顶着
        await Promise.all([originalLoader(), wait(LEAVE_DURATION)])
      } catch (error) {
        finishLeave(token)
        throw error
      } finally {
        nav.signal?.removeEventListener('abort', onAbort)
      }
      if (nav.defaultPrevented || nav.signal?.aborted) finishLeave(token)
    }
  })

  document.addEventListener('astro:before-swap', (event) => {
    const nav = event as AstroNavEvent
    if (!nav.newDocument) return
    if (nav.navigationType === 'traverse') return
    if (!shouldAnimate(nav.from, nav.to)) return
    if (prefersReducedMotion()) return
    // 在 DOM 交换前写到新文档根上，首帧即进入进场动画，避免闪一下再动
    nav.newDocument.documentElement.setAttribute('data-page-enter', 'in')
  })

  document.addEventListener('astro:after-swap', () => {
    leaveToken += 1
    root.removeAttribute('data-page-leaving')
    if (enterTimer) {
      window.clearTimeout(enterTimer)
      enterTimer = 0
    }
    if (cleanupEnterAnim) {
      cleanupEnterAnim()
      cleanupEnterAnim = null
    }
    if (root.getAttribute('data-page-enter') !== 'in') return
    const target = document.querySelector<HTMLElement>('.page-frame, .not-found')
    if (target) {
      const onEnd = (event: AnimationEvent) => {
        if (event.target !== target || event.animationName !== 'yulabu-page-in') return
        clearEnterState()
      }
      target.addEventListener('animationend', onEnd)
      cleanupEnterAnim = () => target.removeEventListener('animationend', onEnd)
    }
    enterTimer = window.setTimeout(clearEnterState, ENTER_CLEANUP)
  })

  document.addEventListener('astro:page-load', () => {
    root.removeAttribute('data-page-leaving')
  })

  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    leaveToken += 1
    clearEnterState()
    root.removeAttribute('data-page-leaving')
  })
}
