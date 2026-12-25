/**
 * 全局首屏 5 拍递进编排（Stage 0 -> 1 -> 2 -> 3 -> 4）：
 *   0：首帧仅背景 LQIP（其他元素透明待命）
 *   1：高清背景图 decode() 完成并开播柔焦（3.5s 超时兜底）
 *   2：背景基本清晰（~700ms）且字体就绪 -> [data-stage-role="chrome"]（导航/页头/萤火虫）
 *   3：Stage 2 后 ~180ms -> [data-stage-role="core"] 与 main（中间核心内容/星屑标题）
 *   4：Stage 3 后 ~240ms -> [data-stage-role="aside"]（侧边装饰/功能模块/页脚）
 *
 * 仅首次进站 / 强刷播完整 5 拍；站内软导航（ClientRouter）因背景常驻，
 * 见 window.__yulabuBootDone 后直接置为 Stage 4，不重复等待。
 */

const BACKDROP_TIMEOUT_MS = 3500
const STAGE_1_TO_2_MS = 700
const STAGE_2_TO_3_MS = 180
const STAGE_3_TO_4_MS = 240
const FONTS_TIMEOUT_MS = 3500
const BACKDROP_EVENT = 'yulabu:backdrop-started'
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'

type BootWindow = Window & {
  __yulabuBackdropStarted?: boolean
  __yulabuBootDone?: boolean
  __yulabuBootInit?: boolean
}

function getWin(): BootWindow | null {
  return typeof window !== 'undefined' ? (window as BootWindow) : null
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCE_QUERY).matches
}

function setStage(stage: '0' | '1' | '2' | '3' | '4'): void {
  const root = document.documentElement
  const cur = Number(root.dataset.stage || '0')
  if (Number(stage) < cur) return
  root.dataset.stage = stage
}

/** 通知编排器：当前页面背景高清图已开始柔和对焦（或本页无背景图） */
export function markBackdropStarted(): void {
  const win = getWin()
  if (!win) return
  if (win.__yulabuBackdropStarted) return
  win.__yulabuBackdropStarted = true
  window.dispatchEvent(new CustomEvent(BACKDROP_EVENT))
}

/** 等待 html[data-stage] 到达指定阶段后执行回调（用于 CoverStarTitle 等组件） */
export function whenBootStageAtLeast(target: number, cb: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  const root = document.documentElement
  const check = () => {
    const raw = root.dataset.stage
    if (!raw || Number(raw) >= target) {
      cb()
      return true
    }
    return false
  }
  if (check()) return () => {}
  const mo = new MutationObserver(() => {
    if (check()) mo.disconnect()
  })
  mo.observe(root, { attributes: true, attributeFilter: ['data-stage'] })
  return () => mo.disconnect()
}

/** 启动全局首屏 5 拍递进编排（幂等） */
export function initBootStage(): void {
  const win = getWin()
  if (!win || typeof document === 'undefined') return

  const finishImmediate = () => {
    win.__yulabuBootDone = true
    setStage('4')
  }

  if (win.__yulabuBootDone || prefersReducedMotion()) {
    finishImmediate()
    return
  }

  if (win.__yulabuBootInit) return
  win.__yulabuBootInit = true

  const root = document.documentElement
  if (!root.dataset.stage) root.dataset.stage = '0'

  let stage1Done = false
  let backdropClearDone = false
  let fontsReady = !root.classList.contains('fonts-loading') || root.classList.contains('fonts-ready')
  let stage2Done = false
  let disposed = false

  const timers: number[] = []
  const track = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      if (!disposed) fn()
    }, ms)
    timers.push(id)
  }

  let fontObserver: MutationObserver | null = null

  const cleanup = () => {
    disposed = true
    window.removeEventListener(BACKDROP_EVENT, enterStage1)
    fontObserver?.disconnect()
    fontObserver = null
    timers.forEach((id) => window.clearTimeout(id))
    timers.length = 0
  }

  const tryEnterStage2 = () => {
    if (disposed || stage2Done || !backdropClearDone || !fontsReady) return
    stage2Done = true
    setStage('2')
    track(STAGE_2_TO_3_MS, () => {
      setStage('3')
      track(STAGE_3_TO_4_MS, () => {
        setStage('4')
        win.__yulabuBootDone = true
        cleanup()
      })
    })
  }

  const enterStage1 = () => {
    if (disposed || stage1Done) return
    stage1Done = true
    window.removeEventListener(BACKDROP_EVENT, enterStage1)
    setStage('1')
    track(STAGE_1_TO_2_MS, () => {
      backdropClearDone = true
      tryEnterStage2()
    })
  }

  if (win.__yulabuBackdropStarted) {
    enterStage1()
  } else {
    window.addEventListener(BACKDROP_EVENT, enterStage1, { once: true })
    track(BACKDROP_TIMEOUT_MS, enterStage1)
  }

  if (!fontsReady) {
    fontObserver = new MutationObserver(() => {
      if (root.classList.contains('fonts-ready') || !root.classList.contains('fonts-loading')) {
        fontsReady = true
        fontObserver?.disconnect()
        fontObserver = null
        tryEnterStage2()
      }
    })
    fontObserver.observe(root, { attributes: true, attributeFilter: ['class'] })
    track(FONTS_TIMEOUT_MS, () => {
      fontsReady = true
      fontObserver?.disconnect()
      fontObserver = null
      tryEnterStage2()
    })
  }
}
