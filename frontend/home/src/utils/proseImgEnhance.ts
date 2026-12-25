/**
 * 文章正文（md-editor-v3 渲染）图片的渐进式增强：
 * - 不替换原 <img> 节点，100% 保留 md-editor-v3 的点击放大预览与 alt/右键原图行为；
 * - 本站 /uploads/.../*.webp 自动派生同名 *.thumb.webp 作轻微模糊占位 + 转圈兜底；
 * - 外链图自动退化为「底色 + 转圈 -> decode() 后柔和对焦显现」；
 * - 过渡结束后隐藏缩略图并清掉 filter，零常驻合成开销。
 */

const THUMB_WIDTH_HINT = 400
const CACHE_HIT_MS = 40
const FADE_DONE_MS = 720
const INSTANT_DONE_MS = 340

function deriveThumbUrl(rawSrc: string): string | null {
  if (!rawSrc || typeof window === 'undefined') return null
  try {
    const url = new URL(rawSrc, window.location.origin)
    if (!/^\/uploads\/.+\.webp$/i.test(url.pathname)) return null
    if (/\.thumb\.webp$/i.test(url.pathname)) return null
    url.pathname = url.pathname.replace(/\.webp$/i, '.thumb.webp')
    return url.origin === window.location.origin
      ? `${url.pathname}${url.search}`
      : url.toString()
  } catch {
    return null
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function decodeThen(img: HTMLImageElement, cb: () => void): void {
  if (typeof img.decode === 'function') {
    img.decode().then(cb).catch(cb)
  } else {
    cb()
  }
}

export function initProseImgEnhance(root: HTMLElement): () => void {
  if (typeof window === 'undefined') return () => {}

  let disposed = false
  const timers = new Set<number>()
  const observers: IntersectionObserver[] = []
  let imgIndex = 0

  const trackTimer = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      timers.delete(id)
      if (!disposed) fn()
    }, ms)
    timers.add(id)
  }

  const enhanceImg = (img: HTMLImageElement) => {
    if (disposed || img.dataset.proseEnhanced === '1') return
    if (img.classList.contains('prose-img-thumb')) return
    if (img.getAttribute('aria-hidden') === 'true' || img.closest('.katex')) return

    const curIndex = imgIndex++
    img.dataset.proseEnhanced = '1'
    img.dataset.progressive = '1'

    // 已在缓存里秒就绪的图直接展示，不额外插占位层闪一下
    if (img.complete && img.naturalWidth > 0) return

    const parent = img.parentNode
    if (!parent) return

    if (curIndex > 0 && !img.hasAttribute('loading')) {
      img.loading = 'lazy'
    }
    img.decoding = 'async'

    const rawSrc = img.getAttribute('src') || img.currentSrc || ''
    const thumbUrl = deriveThumbUrl(rawSrc)
    const start = performance.now()

    const frame = document.createElement('span')
    frame.className = 'prose-img-frame is-placeholder'
    frame.dataset.imgLoading = '1'

    parent.insertBefore(frame, img)
    frame.appendChild(img)

    img.classList.add('prose-img-hi')

    let finished = false
    let hiReady = false
    let thumbImg: HTMLImageElement | null = null

    const finishLayout = () => {
      if (disposed || finished) return
      finished = true
      frame.classList.add('is-hi-done')
      frame.classList.remove('is-placeholder', 'is-thumb-only')
      frame.style.removeProperty('aspect-ratio')
      frame.style.removeProperty('width')
      if (thumbImg) {
        thumbImg.classList.remove('is-ready')
      }
    }

    const revealOriginal = () => {
      if (disposed || hiReady) return
      hiReady = true
      const instant = performance.now() - start <= CACHE_HIT_MS
      if (instant) img.classList.add('is-instant')
      delete frame.dataset.imgLoading
      frame.classList.add('is-hi-ready')
      // 双 rAF：确保浏览器先提交初始透明+轻糊帧，再触发柔和对焦动画
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (disposed) return
          img.classList.add('is-ready')
          const delay = prefersReducedMotion() ? 0 : (instant ? INSTANT_DONE_MS : FADE_DONE_MS)
          trackTimer(delay, finishLayout)
        })
      })
    }

    const handleOriginalError = () => {
      if (disposed || hiReady) return
      delete frame.dataset.imgLoading
      frame.classList.remove('is-placeholder')
      frame.classList.add('is-hi-failed')
      if (!thumbImg || !thumbImg.classList.contains('is-ready')) {
        // 没缩略图兜底时恢复原 img 可见性（保持原生破图/alt 语义）
        img.classList.remove('prose-img-hi')
        frame.classList.add('is-hi-done')
      }
    }

    const mountThumb = () => {
      if (disposed || hiReady || !thumbUrl || thumbImg) return
      const thumb = document.createElement('img')
      thumb.className = 'prose-img-thumb'
      thumb.alt = ''
      thumb.setAttribute('aria-hidden', 'true')
      thumb.decoding = 'async'
      thumb.dataset.progressive = '1'
      thumbImg = thumb
      frame.insertBefore(thumb, img)

      const onThumbReady = () => {
        if (disposed || hiReady || finished) return
        decodeThen(thumb, () => {
          if (disposed || hiReady || finished) return
          const tw = thumb.naturalWidth
          const th = thumb.naturalHeight
          if (tw > 0 && th > 0) {
            frame.classList.remove('is-placeholder')
            frame.classList.add('is-thumb-only')
            frame.style.aspectRatio = `${tw} / ${th}`
            // 原图宽度若 ≤ THUMB_WIDTH，store.js 是原样复制的，锁定真实宽避免小图被拉糊
            if (tw < THUMB_WIDTH_HINT) {
              frame.style.width = `${tw}px`
            }
          }
          thumb.classList.add('is-ready')
        })
      }

      thumb.addEventListener('load', onThumbReady, { once: true })
      thumb.addEventListener(
        'error',
        () => {
          if (thumb.parentNode) thumb.parentNode.removeChild(thumb)
          if (thumbImg === thumb) thumbImg = null
        },
        { once: true }
      )
      thumb.src = thumbUrl
      if (thumb.complete && thumb.naturalWidth > 0) {
        onThumbReady()
      }
    }

    if (thumbUrl) {
      if (curIndex === 0 || typeof IntersectionObserver === 'undefined') {
        mountThumb()
      } else {
        const io = new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting)) {
              io.disconnect()
              mountThumb()
            }
          },
          { rootMargin: '200px' }
        )
        io.observe(frame)
        observers.push(io)
      }
    }

    const onOriginalLoad = () => {
      decodeThen(img, revealOriginal)
    }

    if (img.complete && img.naturalWidth > 0) {
      onOriginalLoad()
    } else {
      img.addEventListener('load', onOriginalLoad, { once: true })
      img.addEventListener('error', handleOriginalError, { once: true })
    }
  }

  const scan = () => {
    if (disposed) return
    const imgs = root.querySelectorAll<HTMLImageElement>('.md-editor-preview img')
    imgs.forEach(enhanceImg)
  }

  scan()

  let rafPending = false
  const mo = new MutationObserver(() => {
    if (rafPending || disposed) return
    rafPending = true
    requestAnimationFrame(() => {
      rafPending = false
      scan()
    })
  })
  mo.observe(root, { childList: true, subtree: true })

  return () => {
    disposed = true
    mo.disconnect()
    observers.forEach((io) => io.disconnect())
    timers.forEach((id) => window.clearTimeout(id))
    timers.clear()
  }
}
