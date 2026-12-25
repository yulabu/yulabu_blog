/**
 * 全局图片加载遮罩与转圈兜底：
 * 内容图（友链封面、记忆画廊、文章封面、专栏封面、正文图等）未完全加载前先隐藏，
 * 在父容器中央显示一枚柔和的旋转圆环；彻底加载/解码完成后再淡入展示，杜绝逐行扫描感。
 */

const IMG_SELECTOR = [
  '.post-thumb img',
  '.card-preview img',
  '.card-avatar',
  '.diary-print img',
  '.diary-notebook img',
  '.nb__photo-img',
  '.lightbox-img',
  '.home-aside__photo img',
  '.home-aside__col img',
  '.cd-case__art-frame img',
  '.cd-disc__art img',
  '.track__thumb img',
  '.about-photo img',
  '.post-splash__cover-main',
  '.search-item__thumb img'
].join(',')

const bound = new WeakSet<HTMLImageElement>()

function markDone(img: HTMLImageElement, state: 'loaded' | 'error') {
  img.dataset.imgState = state
  const parent = img.parentElement
  if (parent && parent.dataset.imgLoading === '1') {
    // 只有父容器内没有其它仍在加载的内容图时才撤掉转圈
    const stillLoading = parent.querySelector('img[data-img-state="loading"]')
    if (!stillLoading) {
      delete parent.dataset.imgLoading
    }
  }
}

function trackImage(img: HTMLImageElement) {
  // 跳过装饰性虚化背景图与自带状态机的渐进式图片（ProgressiveImage.vue）
  if (img.getAttribute('aria-hidden') === 'true' || img.dataset.progressive === '1') return
  if (bound.has(img)) {
    // 已绑定但因 src 变化重新进入加载
    if (!img.complete) {
      img.dataset.imgState = 'loading'
      if (img.parentElement) img.parentElement.dataset.imgLoading = '1'
    }
    return
  }
  bound.add(img)

  if (img.complete) {
    img.dataset.imgState = img.naturalWidth > 0 ? 'loaded' : 'error'
    return
  }

  img.dataset.imgState = 'loading'
  if (img.parentElement) {
    img.parentElement.dataset.imgLoading = '1'
  }

  const onLoad = () => {
    const decode = typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve()
    void decode.then(() => {
      markDone(img, 'loaded')
    })
  }

  const onError = () => {
    markDone(img, 'error')
  }

  img.addEventListener('load', onLoad, { once: true })
  img.addEventListener('error', onError, { once: true })
}

function scanImages(root: ParentNode = document) {
  const imgs = root.querySelectorAll<HTMLImageElement>(IMG_SELECTOR)
  imgs.forEach(trackImage)
}

export function initImgReveal(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const key = '__yulabuImgRevealInit'
  if ((window as unknown as Record<string, boolean>)[key]) {
    scanImages()
    return
  }
  ;(window as unknown as Record<string, boolean>)[key] = true

  scanImages()

  let rafPending = false
  const scheduleScan = () => {
    if (rafPending) return
    rafPending = true
    requestAnimationFrame(() => {
      rafPending = false
      scanImages()
    })
  }

  const observer = new MutationObserver(scheduleScan)
  observer.observe(document.body, { childList: true, subtree: true })

  document.addEventListener('astro:page-load', () => {
    scanImages()
  })
}
