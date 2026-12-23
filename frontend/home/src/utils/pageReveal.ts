/**
 * 封面与内页之间的圆形幕布换页过渡（带水波光晕）。
 * 点击处为圆心：旧页先铺开幕布遮住自己，新页加载好后再从同一点圆形揭开。
 */

const PAGE_REVEAL_KEY = 'yulabu:page-reveal'
const REVEAL_MAX_AGE = 15000
const EXIT_DURATION = 300
const ENTRY_DURATION = 650
const READY_MAX_WAIT = 700
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'

/**
 * 首帧前在 <head> 内联执行：取出上一个页面留下的点击位置并立刻盖住新页面。
 * 用字符串注入而不是模块脚本，是为了赶在首次绘制前生效，避免闪出页面再盖住。
 */
export const PAGE_REVEAL_HEAD_SCRIPT = `(function () {
  var root = document.documentElement;
  var raw = null;
  try {
    raw = sessionStorage.getItem('${PAGE_REVEAL_KEY}');
    if (raw) sessionStorage.removeItem('${PAGE_REVEAL_KEY}');
  } catch (e) { return; }
  if (!raw) return;
  if (window.matchMedia && window.matchMedia('${REDUCE_QUERY}').matches) return;
  var data;
  try { data = JSON.parse(raw); } catch (e) { return; }
  if (!data || typeof data.x !== 'number' || typeof data.y !== 'number') return;
  function normPath(p) {
    var q = p.indexOf('?');
    var path = q >= 0 ? p.slice(0, q) : p;
    var search = q >= 0 ? p.slice(q) : '';
    if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    return path + search;
  }
  if (normPath(data.to) !== normPath(location.pathname + location.search)) return;
  if (typeof data.t !== 'number' || Date.now() - data.t > ${REVEAL_MAX_AGE}) return;
  var x = Math.max(0, Math.min(window.innerWidth, data.x));
  var y = Math.max(0, Math.min(window.innerHeight, data.y));
  root.setAttribute('data-page-reveal', 'in');
  window.__yulabuPageReveal = { x: x, y: y };
  window.setTimeout(function () {
    if (root.getAttribute('data-page-reveal') !== 'in') return;
    var el = document.querySelector('.page-reveal');
    if (el && el.classList.contains('is-active')) return;
    root.removeAttribute('data-page-reveal');
    delete window.__yulabuPageReveal;
  }, 4000);
})();`

interface RevealPoint {
  x: number
  y: number
}

interface RevealState extends RevealPoint {
  to: string
  t: number
}

type RevealWindow = Window & {
  __yulabuPageReveal?: RevealPoint
  __yulabuPageRevealLinksBound?: boolean
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCE_QUERY).matches
}

function revealWindow(): RevealWindow | null {
  return typeof window === 'undefined' ? null : (window as RevealWindow)
}

/** 与 DayDream 一致的 cubic-bezier(.4, 0, .2, 1) */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const curve = (t: number, p1: number, p2: number) => {
    const a = 1 - 3 * p2 + 3 * p1
    const b = 3 * p2 - 6 * p1
    const c = 3 * p1
    return ((a * t + b) * t + c) * t
  }
  const slope = (t: number, p1: number, p2: number) => {
    const a = 1 - 3 * p2 + 3 * p1
    const b = 3 * p2 - 6 * p1
    const c = 3 * p1
    return (3 * a * t + 2 * b) * t + c
  }
  return (x: number) => {
    let t = x
    for (let i = 0; i < 6; i += 1) {
      const s = slope(t, x1, x2)
      if (Math.abs(s) < 1e-6) break
      t = Math.max(0, Math.min(1, t - (curve(t, x1, x2) - x) / s))
    }
    return curve(t, y1, y2)
  }
}

const EASE = cubicBezier(0.4, 0, 0.2, 1)

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

/** 半径从 0 涨到「盖住整个视口所需的最大距离」，水波光晕在边界处先亮后隐 */
function playRadiusGrow(
  el: HTMLElement,
  x: number,
  y: number,
  duration: number
): Promise<void> {
  const glow = el.querySelector<HTMLElement>('.page-reveal__glow')
  const target =
    Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 4
  return new Promise((resolve) => {
    let start = 0
    let raf = 0
    let guard = 0
    let done = false
    const finish = () => {
      if (done) return
      done = true
      if (raf) cancelAnimationFrame(raf)
      if (guard) window.clearTimeout(guard)
      el.style.setProperty('--pr-r', `${target.toFixed(2)}px`)
      if (glow) glow.style.opacity = '0'
      resolve()
    }
    // 标签页不可见或 rAF 被节流时，动画帧不会来，兜底按时结束并放行跳转
    guard = window.setTimeout(finish, duration + 150)
    const tick = (now: number) => {
      if (done) return
      if (!start) start = now
      const t = Math.min(1, (now - start) / duration)
      const radius = target * EASE(t)
      el.style.setProperty('--pr-r', `${radius.toFixed(2)}px`)
      if (glow) glow.style.opacity = (Math.sin(Math.PI * t) * 0.92).toFixed(3)
      if (t >= 1) {
        finish()
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  })
}

function pointFromEvent(event: MouseEvent, rect: DOMRect): RevealPoint {
  if (event.detail === 0 || (event.clientX === 0 && event.clientY === 0)) {
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }
  return {
    x: Math.max(0, Math.min(window.innerWidth, event.clientX)),
    y: Math.max(0, Math.min(window.innerHeight, event.clientY))
  }
}

function saveRevealState(state: RevealState): boolean {
  try {
    sessionStorage.setItem(PAGE_REVEAL_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

function resetRevealState(): void {
  if (typeof document === 'undefined') return
  document.documentElement.removeAttribute('data-page-reveal')
  const el = document.querySelector<HTMLElement>('.page-reveal')
  if (el) {
    el.classList.remove('is-active', 'is-in', 'is-out')
    el.style.removeProperty('--pr-x')
    el.style.removeProperty('--pr-y')
    el.style.removeProperty('--pr-r')
    const glow = el.querySelector<HTMLElement>('.page-reveal__glow')
    if (glow) glow.style.removeProperty('opacity')
    delete el.dataset.busy
  }
  const win = revealWindow()
  if (win) delete win.__yulabuPageReveal
}

function findHeroImage(): HTMLImageElement | null {
  const coverLayer = document.querySelector('.cover-layer')
  if (coverLayer) {
    const theme = document.documentElement.dataset.theme
    return document.querySelector<HTMLImageElement>(
      theme === 'dark' ? '.cover-layer--night img' : '.cover-layer--day img'
    )
  }
  const theme = document.documentElement.dataset.theme
  const scene = document.querySelector<HTMLElement>(
    theme === 'dark' ? '.site-scene__layer--dark' : '.site-scene__layer--light'
  ) || document.querySelector<HTMLElement>('.site-scene')
  if (!scene) return null
  const match = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(scene).backgroundImage)
  if (!match?.[1]) return null
  const img = new Image()
  img.src = match[1]
  return img
}

async function waitForPageReady(): Promise<void> {
  if (document.readyState === 'loading') {
    await new Promise<void>((resolve) => {
      document.addEventListener('DOMContentLoaded', () => resolve(), { once: true })
    })
  }
  await Promise.race([nextFrame(), wait(200)])
  await Promise.race([nextFrame(), wait(200)])
  const waits: Promise<unknown>[] = []
  const hero = findHeroImage()
  if (hero) {
    waits.push(hero.decode ? hero.decode().catch(() => {}) : Promise.resolve())
  }
  if (document.fonts?.ready) waits.push(document.fonts.ready.catch(() => {}))
  if (waits.length) await Promise.race([Promise.all(waits), wait(READY_MAX_WAIT)])
}

function playExit(x: number, y: number): Promise<void> {
  const el = document.querySelector<HTMLElement>('.page-reveal')
  if (!el) return Promise.resolve()
  el.dataset.busy = '1'
  el.style.setProperty('--pr-x', `${x}px`)
  el.style.setProperty('--pr-y', `${y}px`)
  el.style.setProperty('--pr-r', '0px')
  el.classList.add('is-active', 'is-out')
  return playRadiusGrow(el, x, y, EXIT_DURATION)
}

/** 新页面加载完成后从点击处圆形揭开；由封面页与 Layout 的入口脚本调用 */
export function playPageRevealArrival(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const win = window as RevealWindow
  const state = win.__yulabuPageReveal
  if (!state) return
  const root = document.documentElement
  const el = document.querySelector<HTMLElement>('.page-reveal')
  if (!el) {
    root.removeAttribute('data-page-reveal')
    delete win.__yulabuPageReveal
    return
  }
  if (el.dataset.busy === '1') return
  if (!root.hasAttribute('data-page-reveal')) {
    delete win.__yulabuPageReveal
    return
  }
  el.dataset.busy = '1'
  const { x, y } = state
  void waitForPageReady()
    .then(() => {
      if (!root.hasAttribute('data-page-reveal')) {
        resetRevealState()
        return null
      }
      el.style.setProperty('--pr-x', `${x}px`)
      el.style.setProperty('--pr-y', `${y}px`)
      el.style.setProperty('--pr-r', '0px')
      el.classList.add('is-active', 'is-in')
      return playRadiusGrow(el, x, y, ENTRY_DURATION).then(() => {
        resetRevealState()
      })
    })
    .catch(() => resetRevealState())
}

/**
 * 全局接管跨页链接的点击（封面导航项、封面站名、内页回首页的 Logo / 目录 / 404）：
 * 先铺幕布再整页跳转；只处理封面 ↔ 内页这两类跨文档跳转，站内软导航不受影响。
 */
export function initPageRevealLinks(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const win = window as RevealWindow
  if (win.__yulabuPageRevealLinksBound) return
  win.__yulabuPageRevealLinksBound = true

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) resetRevealState()
  })

  document.addEventListener(
    'click',
    (event: MouseEvent) => {
      if (event.defaultPrevented) return
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return
      }
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>(
        'a[data-page-reveal-link], a[data-astro-reload]'
      )
      if (!link) return
      if (link.target && link.target !== '_self') return
      if (link.hasAttribute('download')) return
      const href = link.getAttribute('href')
      if (!href || !href.startsWith('/')) return
      const url = new URL(link.href, location.href)
      if (url.origin !== location.origin) return
      if (url.pathname === location.pathname && url.search === location.search) {
        event.preventDefault()
        return
      }
      const fromCover = location.pathname === '/'
      const toCover = url.pathname === '/'
      if (!fromCover && !toCover) return
      if (prefersReducedMotion()) return
      const overlay = document.querySelector<HTMLElement>('.page-reveal')
      if (!overlay) return
      if (overlay.dataset.busy === '1') {
        event.preventDefault()
        return
      }
      const point = pointFromEvent(event, link.getBoundingClientRect())
      if (
        !saveRevealState({
          to: url.pathname + url.search,
          x: point.x,
          y: point.y,
          t: Date.now()
        })
      ) {
        return
      }
      event.preventDefault()
      void playExit(point.x, point.y).then(() => {
        window.location.href = url.href
      })
    },
    true
  )
}
