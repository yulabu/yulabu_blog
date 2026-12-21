<template>
  <!-- 星屑聚字标题：进入时星屑聚成 Yulabu，落定后轻轻闪烁；
       鼠标经过标题区域时粒子以光标为原点散开，移开后回到字上。
       手机端不跑粒子，改用静态标题 + DayDream 风格扫光。 -->
  <h1 ref="titleEl" class="cover-title" :class="{ 'is-particle-hidden': starsReady }" :aria-label="TITLE">Yulabu</h1>
  <canvas ref="canvasEl" class="cover-stars" :class="{ 'is-ready': starsReady }" aria-hidden="true"></canvas>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

const TITLE = 'Yulabu'
const canvasEl = ref(null)
const titleEl = ref(null)
const starsReady = ref(false)

// 粒子数量：更密更细，字形轮廓才清晰（“朦胧”交给柔光层，不是把粒子糊开）
const TARGET_POINTS_DESKTOP = 1000
const TARGET_POINTS_MOBILE = 700

// 指针感应区域比标题文字框向外扩一圈，鼠标靠近就开始散开
const POINTER_PAD = 80
const POINTER_RADIUS = 170
const LIGHT_RADIUS = 190

let rafId = 0
let resizeTimer = 0
let ctx = null
let spriteNight = null
let spriteDay = null
let spriteNightLit = null
let spriteDayLit = null
let hazeNight = null
let particles = []
let canvasRect = null
let titleRect = null
let pointer = { active: false, x: 0, y: 0 }
let entered = false
let entranceStart = 0
let reduceMotion = false
let ro = null
let lastW = 0
let lastH = 0
let canvasDpr = 1
let titleFontSize = 100

function makeSprite(theme, lit = false) {
  const size = 64
  const sprite = document.createElement('canvas')
  sprite.width = size
  sprite.height = size
  const c = sprite.getContext('2d')
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)

  if (theme === 'day') {
    if (lit) {
      // 白天被光找到：暖金白核心，暗边收紧
      g.addColorStop(0, 'rgba(255, 255, 250, 1)')
      g.addColorStop(0.26, 'rgba(255, 250, 224, 1)')
      g.addColorStop(0.42, 'rgba(255, 236, 186, 0.82)')
      g.addColorStop(0.58, 'rgba(104, 82, 42, 0.4)')
      g.addColorStop(0.8, 'rgba(7, 26, 16, 0)')
    } else {
      // 白天：暖白硬核心 + 深绿暗边，压在亮草地和浅色衣服上也看得清
      g.addColorStop(0, 'rgba(255, 255, 249, 1)')
      g.addColorStop(0.24, 'rgba(255, 253, 240, 1)')
      g.addColorStop(0.38, 'rgba(255, 250, 232, 0.92)')
      g.addColorStop(0.52, 'rgba(7, 26, 16, 0.56)')
      g.addColorStop(0.78, 'rgba(7, 26, 16, 0)')
    }
  } else if (lit) {
    // 夜晚被光找到：暖金白核心
    g.addColorStop(0, 'rgba(255, 255, 245, 1)')
    g.addColorStop(0.24, 'rgba(255, 246, 200, 1)')
    g.addColorStop(0.4, 'rgba(255, 222, 150, 0.7)')
    g.addColorStop(0.62, 'rgba(255, 200, 110, 0)')
  } else {
    // 夜晚：冷白硬核心 + 淡绿光晕
    g.addColorStop(0, 'rgba(255, 255, 250, 1)')
    g.addColorStop(0.24, 'rgba(244, 255, 228, 1)')
    g.addColorStop(0.4, 'rgba(214, 248, 190, 0.76)')
    g.addColorStop(0.55, 'rgba(176, 244, 154, 0.24)')
    g.addColorStop(0.82, 'rgba(130, 220, 120, 0)')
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

// 整词背后一层很淡的柔光：负责“朦胧”，与每颗清晰的星芯分开
function buildHaze(cr, hr, cs, fontSize) {
  const scale = 0.5
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(cr.width * scale))
  canvas.height = Math.max(1, Math.round(cr.height * scale))
  const c = canvas.getContext('2d')
  if (!c) return null
  c.scale(scale, scale)
  c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#fff'
  c.shadowColor = 'rgba(255, 250, 225, 1)'
  c.shadowBlur = 34
  const x = hr.left - cr.left + hr.width / 2
  const y = hr.top - cr.top + hr.height / 2 - fontSize * 0.015
  c.fillText(TITLE, x, y)
  c.fillText(TITLE, x, y)
  return canvas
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
  // 画布至少 2x 超采样（手机可到 2.5x），避免 1x 屏上的星芯发糊
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 2.5)
  canvasDpr = dpr
  const pixelW = Math.round(cr.width * dpr)
  const pixelH = Math.round(cr.height * dpr)
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW
    canvas.height = pixelH
  }

  const cs = getComputedStyle(title)
  const fontSize = parseFloat(cs.fontSize) || 100
  titleFontSize = fontSize
  hazeNight = buildHaze(cr, hr, cs, fontSize)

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
  const step = Math.max(2, Math.round(dpr * (isMobile() ? 2.7 : 4.0)))
  const found = []
  for (let y = 0; y < bufferH; y += step) {
    for (let x = 0; x < bufferW; x += step) {
      if (data[(y * bufferW + x) * 4 + 3] > 120) {
        // 在采样格内轻微错位，避免粗笔画字形成一片规则点阵
        const jx = (rand() - 0.5) * step * 0.55
        const jy = (rand() - 0.5) * step * 0.55
        found.push({
          x: hr.left - cr.left - pad + (x + jx) / dpr,
          y: hr.top - cr.top - pad + (y + jy) / dpr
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
  // 手机标题更小，粒子同比收小，避免“光粒大、字体小”
  const sizeScale = Math.min(1, Math.max(0.55, titleFontSize / 140))
  particles = points.map((point) => {
    const angle = rand() * Math.PI * 2
    const distance = (0.55 + rand() * 0.55) * rad
    const big = rand() < 0.08 ? 1.35 : 1
    return {
      tx: point.x,
      ty: point.y,
      sx: cr.width / 2 + Math.cos(angle) * distance,
      sy: cr.height / 2 + Math.sin(angle) * distance * 0.8,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: (1.25 + rand() * 1.35) * sizeScale * big,
      alpha: 0.58 + rand() * 0.42,
      phase: rand() * Math.PI * 2,
      delay: rand() * 280,
      dur: 1150 + rand() * 800
    }
  })
  entered = false
  entranceStart = performance.now()
}

function stopParticles() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  particles = []
  pointer.active = false
  starsReady.value = false
  if (ctx && canvasEl.value) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvasEl.value.width, canvasEl.value.height)
  }
}

function initParticles() {
  if (reduceMotion) return
  // 手机端改用静态标题 + 扫光（见下方样式），不跑星屑粒子
  if (isMobile()) {
    stopParticles()
    return
  }
  const points = sampleTitlePoints()
  if (!points.length) return
  createParticles(points)
  // 首帧已经画得出来后才隐藏静态文字，避免出现空窗
  if (!starsReady.value) starsReady.value = true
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
  const cssW = canvas.width / dpr
  const cssH = canvas.height / dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cssW, cssH)

  const isDay = document.documentElement.dataset.theme === 'light'
  const sprite = isDay ? spriteDay : spriteNight
  const litSprite = isDay ? spriteDayLit : spriteNightLit
  const sizeMult = isDay ? 4.3 : 4.0
  const elapsed = now - entranceStart

  // 夜晚整词背后的一层柔光（白天有暗边与遮罩，不叠这层）
  if (!isDay && hazeNight) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.24
    ctx.drawImage(hazeNight, 0, 0, cssW, cssH)
    ctx.restore()
  }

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
      const size = p.size * sizeMult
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
    // 光标附近：以光标为原点向外推 + 星屑被光照亮变暖；光标离开后靠弹簧回位
    for (const p of particles) {
      let light = 0
      if (pointer.active) {
        const dx = p.x - pointer.x
        const dy = p.y - pointer.y
        const dist = Math.hypot(dx, dy) || 0.001
        if (dist < LIGHT_RADIUS) {
          const t = 1 - dist / LIGHT_RADIUS
          light = t * t * (3 - 2 * t)
        }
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
      const baseAlpha = Math.min(1, p.alpha * (isDay ? 1.12 : 1) * tw)
      const alpha = Math.min(1, baseAlpha * (1 + light * 0.85))
      const size = p.size * sizeMult * (1 + light * 0.22)
      ctx.globalAlpha = alpha
      ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size)
      if (light > 0.04) {
        const litSize = size * 1.15
        ctx.globalAlpha = Math.min(1, alpha * light * 0.9)
        ctx.drawImage(litSprite, p.x - litSize / 2, p.y - litSize / 2, litSize, litSize)
      }
    }
  }
  ctx.globalAlpha = 1
  rafId = requestAnimationFrame(draw)
}

function handleResize() {
  if (reduceMotion) return
  const canvas = canvasEl.value
  if (!canvas) return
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
  const title = titleEl.value
  if (!canvas || !title) return
  ctx = canvas.getContext('2d')
  if (!ctx) return

  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion) return

  spriteNight = makeSprite('night')
  spriteNightLit = makeSprite('night', true)
  spriteDay = makeSprite('day')
  spriteDayLit = makeSprite('day', true)

  try {
    if (document.fonts && document.fonts.load) {
      const cs = getComputedStyle(title)
      await document.fonts.load(`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`)
    }
    if (document.fonts && document.fonts.ready) await document.fonts.ready
  } catch {
    /* 字体加载失败时退回系统字体采样 */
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
  padding-bottom: 0.04em;
  color: #fffdf5;
  font-family: 'Lora', Georgia, serif;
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
    font-size: clamp(60px, 18vw, 96px);
    filter: drop-shadow(0 2px 14px rgba(3, 14, 9, 0.55));
    background-image: linear-gradient(
      100deg,
      rgba(255, 249, 234, 0.28) 0%,
      rgba(255, 249, 234, 0.28) 40%,
      rgba(255, 253, 244, 0.96) 50%,
      rgba(255, 249, 234, 0.28) 60%,
      rgba(255, 249, 234, 0.28) 100%
    );
    background-size: 200% auto;
    background-clip: text;
    -webkit-background-clip: text;
    color: transparent;
    -webkit-text-fill-color: transparent;
    text-shadow: none;
    animation: cover-title-shimmer 6s linear infinite;
  }

  :global(html[data-theme='light'] .cover-title) {
    filter: drop-shadow(0 2px 10px rgba(3, 14, 9, 0.32));
    background-image: linear-gradient(
      100deg,
      rgba(6, 24, 15, 0.28) 0%,
      rgba(6, 24, 15, 0.28) 40%,
      rgba(6, 24, 15, 0.86) 50%,
      rgba(6, 24, 15, 0.28) 60%,
      rgba(6, 24, 15, 0.28) 100%
    );
  }

  .cover-stars {
    display: none;
  }
}

@keyframes cover-title-shimmer {
  from {
    background-position: -200% center;
  }
  to {
    background-position: 200% center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cover-title {
    opacity: 1 !important;
    color: #fffdf5 !important;
    background-image: none !important;
    -webkit-text-fill-color: currentColor !important;
    filter: none !important;
    animation: none !important;
    transition: none;
  }

  .cover-stars {
    display: none;
  }
}
</style>
