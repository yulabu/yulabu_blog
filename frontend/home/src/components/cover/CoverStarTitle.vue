<template>
  <!-- 星屑聚字标题：进入时星屑聚成 Yulabu，落定后轻轻闪烁；
       鼠标经过标题区域时粒子以光标为原点散开，移开后回到字上。 -->
  <h1 ref="titleEl" class="cover-title" :class="{ 'is-particle-hidden': starsReady }" :aria-label="TITLE">Yulabu</h1>
  <canvas ref="canvasEl" class="cover-stars" :class="{ 'is-ready': starsReady }" aria-hidden="true"></canvas>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

const TITLE = 'Yulabu'
const canvasEl = ref(null)
const titleEl = ref(null)
const starsReady = ref(false)

// 粒子数量：桌面多些、手机少些，平衡轮廓细节与性能
const TARGET_POINTS_DESKTOP = 720
const TARGET_POINTS_MOBILE = 460

// 指针感应区域比标题文字框向外扩一圈，鼠标靠近就开始散开
const POINTER_PAD = 70
const POINTER_RADIUS = 170

let rafId = 0
let resizeTimer = 0
let ctx = null
let spriteNight = null
let spriteDay = null
let particles = []
let canvasRect = null
let titleRect = null
let pointer = { active: false, x: 0, y: 0 }
let entered = false
let entranceStart = 0
let started = false
let reduceMotion = false
let ro = null
let lastW = 0
let lastH = 0
let canvasDpr = 1

function makeSprite(theme) {
  const size = 64
  const sprite = document.createElement('canvas')
  sprite.width = size
  sprite.height = size
  const c = sprite.getContext('2d')
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  if (theme === 'day') {
    // 白天：暖白核心 + 深绿暗边，压在亮草地和浅色衣服上也看得清
    g.addColorStop(0, 'rgba(255, 255, 246, 1)')
    g.addColorStop(0.3, 'rgba(255, 253, 238, 0.98)')
    g.addColorStop(0.52, 'rgba(7, 26, 16, 0.58)')
    g.addColorStop(0.78, 'rgba(7, 26, 16, 0)')
  } else {
    // 夜晚：冷白偏暖 + 淡绿光晕
    g.addColorStop(0, 'rgba(255, 255, 246, 1)')
    g.addColorStop(0.24, 'rgba(238, 255, 214, 0.82)')
    g.addColorStop(0.56, 'rgba(176, 244, 154, 0.28)')
    g.addColorStop(1, 'rgba(130, 220, 120, 0)')
  }
  c.fillStyle = g
  c.fillRect(0, 0, size, size)
  return sprite
}

function rand() {
  return Math.random()
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3)
}

function isMobile() {
  return window.matchMedia('(max-width: 768px)').matches
}

// 把文字画到离屏画布上再采样，得到字形内的目标点
function sampleTitlePoints() {
  const canvas = canvasEl.value
  const title = titleEl.value
  if (!canvas || !title) return []
  const cr = canvas.getBoundingClientRect()
  const hr = title.getBoundingClientRect()
  if (!cr.width || !cr.height || !hr.width || !hr.height) return []

  canvasRect = cr
  titleRect = hr
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvasDpr = dpr
  const pixelW = Math.round(cr.width * dpr)
  const pixelH = Math.round(cr.height * dpr)
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW
    canvas.height = pixelH
  }

  const cs = getComputedStyle(title)
  const fontSize = parseFloat(cs.fontSize) || 100
  const pad = 10
  const bufferW = Math.ceil((hr.width + pad * 2) * dpr)
  const bufferH = Math.ceil((hr.height + pad * 2) * dpr)
  const off = document.createElement('canvas')
  off.width = bufferW
  off.height = bufferH
  const octx = off.getContext('2d')
  octx.scale(dpr, dpr)
  octx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  octx.textAlign = 'center'
  octx.textBaseline = 'middle'
  octx.fillStyle = '#fff'
  octx.fillText(TITLE, hr.width / 2 + pad, hr.height / 2 + pad - fontSize * 0.015)

  const data = octx.getImageData(0, 0, bufferW, bufferH).data
  const step = Math.max(3, Math.round(dpr * (isMobile() ? 4.1 : 4.2)))
  const found = []
  for (let y = 0; y < bufferH; y += step) {
    for (let x = 0; x < bufferW; x += step) {
      if (data[(y * bufferW + x) * 4 + 3] > 120) {
        found.push({
          x: hr.left - cr.left - pad + x / dpr,
          y: hr.top - cr.top - pad + y / dpr
        })
      }
    }
  }

  const target = isMobile() ? TARGET_POINTS_MOBILE : TARGET_POINTS_DESKTOP
  if (found.length <= target) return found
  const stride = found.length / target
  const picked = []
  for (let i = 0; i < target; i += 1) picked.push(found[Math.floor(i * stride)])
  return picked
}

function createParticles(points) {
  const canvas = canvasEl.value
  const cr = canvas.getBoundingClientRect()
  const rad = Math.max(cr.width, cr.height) * 0.6
  particles = points.map((point) => {
    const angle = rand() * Math.PI * 2
    const distance = (0.55 + rand() * 0.55) * rad
    return {
      tx: point.x,
      ty: point.y,
      sx: cr.width / 2 + Math.cos(angle) * distance,
      sy: cr.height / 2 + Math.sin(angle) * distance * 0.8,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 1.5 + rand() * 1.6,
      alpha: 0.58 + rand() * 0.42,
      phase: rand() * Math.PI * 2,
      delay: rand() * 280,
      dur: 1150 + rand() * 800
    }
  })
  entered = false
  entranceStart = performance.now()
}

function initParticles() {
  if (reduceMotion) return
  const points = sampleTitlePoints()
  if (!points.length) return
  createParticles(points)
  // 首帧已经画得出来后才隐藏静态文字，避免出现空窗
  if (!starsReady.value) starsReady.value = true
  started = true
  if (!rafId) {
    rafId = requestAnimationFrame(draw)
  }
}

function updatePointer(event) {
  if (event.pointerType && event.pointerType !== 'mouse') return
  if (!titleRect || !canvasRect) return
  const inside =
    event.clientX >= titleRect.left - POINTER_PAD &&
    event.clientX <= titleRect.right + POINTER_PAD &&
    event.clientY >= titleRect.top - POINTER_PAD &&
    event.clientY <= titleRect.bottom + POINTER_PAD
  if (inside) {
    pointer.active = true
    pointer.x = event.clientX - canvasRect.left
    pointer.y = event.clientY - canvasRect.top
  } else {
    pointer.active = false
  }
}

function clearPointer() {
  pointer.active = false
}

function draw(now) {
  if (!ctx || !canvasEl.value) {
    rafId = 0
    return
  }
  const canvas = canvasEl.value
  const dpr = canvasDpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr)

  const isDay = document.documentElement.dataset.theme === 'light'
  const sprite = isDay ? spriteDay : spriteNight
  const elapsed = now - entranceStart

  if (!entered) {
    let allDone = true
    for (const p of particles) {
      const k = (elapsed - p.delay) / p.dur
      if (k < 1) allDone = false
      const t = Math.max(0, Math.min(1, k))
      const e = easeOutCubic(t)
      p.x = p.sx + (p.tx - p.sx) * e
      p.y = p.sy + (p.ty - p.sy) * e
      p.vx = 0
      p.vy = 0
      const tw = 0.72 + Math.sin(now / 720 + p.phase) * 0.28
      const alpha = Math.min(1, p.alpha * (isDay ? 1.12 : 1) * (0.15 + 0.85 * e) * tw)
      const size = p.size * (isDay ? 4.9 : 4.2)
      ctx.globalAlpha = alpha
      ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size)
    }
    if (allDone) {
      entered = true
      for (const p of particles) {
        p.x = p.tx
        p.y = p.ty
        p.vx = 0
        p.vy = 0
      }
    }
  } else {
    // 光标附近：以光标为原点向外推；光标离开后靠弹簧回位
    for (const p of particles) {
      if (pointer.active) {
        const dx = p.x - pointer.x
        const dy = p.y - pointer.y
        const dist = Math.hypot(dx, dy) || 0.001
        if (dist < POINTER_RADIUS) {
          const force = Math.pow(1 - dist / POINTER_RADIUS, 2) * 2.8
          p.vx += (dx / dist) * force
          p.vy += (dy / dist) * force
        }
      }
      p.vx += (p.tx - p.x) * 0.032
      p.vy += (p.ty - p.y) * 0.032
      p.vx *= 0.9
      p.vy *= 0.9
      p.x += p.vx
      p.y += p.vy

      const tw = 0.72 + Math.sin(now / 720 + p.phase) * 0.28
      const alpha = Math.min(1, p.alpha * (isDay ? 1.12 : 1) * tw)
      const size = p.size * (isDay ? 4.9 : 4.2)
      ctx.globalAlpha = alpha
      ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size)
    }
  }
  ctx.globalAlpha = 1
  rafId = requestAnimationFrame(draw)
}

function handleResize() {
  if (reduceMotion) return
  const canvas = canvasEl.value
  const title = titleEl.value
  if (!canvas || !title) return
  const rect = canvas.getBoundingClientRect()
  if (Math.abs(rect.width - lastW) < 1 && Math.abs(rect.height - lastH) < 1) return
  lastW = rect.width
  lastH = rect.height
  clearTimeout(resizeTimer)
  resizeTimer = window.setTimeout(() => {
    initParticles()
  }, 140)
}

onMounted(async () => {
  const canvas = canvasEl.value
  if (!canvas) return
  ctx = canvas.getContext('2d')
  if (!ctx) return

  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion) return

  spriteNight = makeSprite('night')
  spriteDay = makeSprite('day')
  try {
    if (document.fonts && document.fonts.load) {
      await document.fonts.load(`${getComputedStyle(titleEl.value).fontStyle} 600 ${getComputedStyle(titleEl.value).fontSize} "Cormorant Garamond"`)
    }
    if (document.fonts && document.fonts.ready) await document.fonts.ready
  } catch {
    /* 字体加载失败时退回系统衬线体采样 */
  }
  if (!canvasEl.value) return

  lastW = canvas.getBoundingClientRect().width
  lastH = canvas.getBoundingClientRect().height
  initParticles()

  window.addEventListener('pointermove', updatePointer, { passive: true })
  document.documentElement.addEventListener('pointerleave', clearPointer)
  window.addEventListener('resize', handleResize, { passive: true })
  if ('ResizeObserver' in window) {
    ro = new ResizeObserver(handleResize)
    ro.observe(canvas)
  }
})

onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId)
  if (resizeTimer) clearTimeout(resizeTimer)
  window.removeEventListener('pointermove', updatePointer)
  document.documentElement.removeEventListener('pointerleave', clearPointer)
  window.removeEventListener('resize', handleResize)
  ro?.disconnect()
})
</script>

<style scoped>
.cover-title {
  position: relative;
  z-index: 1;
  margin: 0;
  padding-bottom: 0.08em;
  color: #fffdf5;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: clamp(64px, 10.5vw, 152px);
  font-style: italic;
  font-weight: 600;
  line-height: 1.06;
  letter-spacing: 0.005em;
  text-shadow:
    0 10px 48px rgba(3, 14, 9, 0.5),
    0 2px 10px rgba(3, 14, 9, 0.28);
  transition: opacity 0.25s ease;
}

.cover-title.is-particle-hidden {
  opacity: 0;
}

.cover-stars {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.35s ease;
}

.cover-stars.is-ready {
  opacity: 1;
}

@media (max-width: 768px) {
  .cover-title {
    font-size: clamp(54px, 15vw, 84px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .cover-title {
    opacity: 1 !important;
    transition: none;
  }

  .cover-stars {
    display: none;
  }
}
</style>
