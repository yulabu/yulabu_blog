<template>
  <div
    ref="rootEl"
    class="cover"
    :class="{ 'is-leaving': leaving }"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <div class="cover-bg" aria-hidden="true">
      <div class="cover-layer cover-layer--day">
        <picture>
          <source media="(max-width: 768px)" :srcset="dayMobile" />
          <img :src="dayDesktop" alt="" decoding="async" fetchpriority="high" />
        </picture>
      </div>
      <div class="cover-layer cover-layer--night">
        <picture>
          <source media="(max-width: 768px)" :srcset="nightMobile" />
          <img :src="nightDesktop" alt="" decoding="async" />
        </picture>
      </div>
    </div>

    <div class="cover-scrim" aria-hidden="true"></div>
    <div class="cover-glow" aria-hidden="true"></div>

    <div class="cover-fireflies" aria-hidden="true">
      <i
        v-for="(f, index) in FIREFLIES"
        :key="index"
        :style="{
          '--x': f.x,
          '--y': f.y,
          '--size': `${f.size}px`,
          '--dur': `${f.dur}s`,
          '--delay': `${f.delay}s`,
          '--drift': `${f.drift}px`
        }"
      ></i>
    </div>

    <header class="cover-top">
      <a class="cover-brand" href="/" aria-label="返回首页" @click="onNavClick">Yulabu</a>
      <nav class="cover-nav" aria-label="主导航">
        <a
          v-for="item in navItems"
          :key="item.label"
          class="cover-nav__link"
          :href="item.href"
          @click="onNavClick"
        >
          {{ item.label }}
        </a>
      </nav>
      <button class="cover-theme" type="button" aria-label="切换主题" @click="toggleTheme">
        <AppIcon icon="material-symbols:dark-mode" class="cover-theme__icon cover-theme__icon--moon" />
        <AppIcon icon="material-symbols:light-mode" class="cover-theme__icon cover-theme__icon--sun" />
      </button>
    </header>

    <main class="cover-center">
      <CoverStarTitle />
      <p class="cover-sub">记录生活，分享图片，睡觉摸鱼。</p>
    </main>

    <CoverMusicBar />

    <div class="cover-veil" aria-hidden="true"></div>
  </div>
</template>

<script setup>
/**
 * 首页封面样稿（/cover-preview）：整屏不滚动；居中标题 + 极简导航 + 底部小音乐条。
 * 亮色主题显示白天图、暗色主题显示夜晚图；主题首次访问按本地时间 06:00–18:00 自动定，
 * 手动点过主题开关后以手动为准。交互只保留视差/柔光、萤火虫、导航淡出。
 */
import { ref, onMounted, onUnmounted } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import CoverMusicBar from '@/components/cover/CoverMusicBar.vue'
import CoverStarTitle from '@/components/cover/CoverStarTitle.vue'
import { NAV, isNavGroup } from '@/utils/navigation'
import dayDesktopMeta from '@/assets/img/cover/cover-day-desktop.webp'
import dayMobileMeta from '@/assets/img/cover/cover-day-mobile.webp'
import nightDesktopMeta from '@/assets/img/banner2.webp'
import nightMobileMeta from '@/assets/img/cover/cover-night-mobile.webp'

const dayDesktop = dayDesktopMeta.src
const dayMobile = dayMobileMeta.src
const nightDesktop = nightDesktopMeta.src
const nightMobile = nightMobileMeta.src

// 导航树是唯一出处；分组没有落地页，暂取第一个可用子项作为封面上的直链。
// 样稿阶段把「首页」显示为「博客」，暂指向现有首页（下一阶段 /blog 建好后接 /blog）。
const navItems = NAV.map((node) => {
  if (!isNavGroup(node)) {
    return { label: node.key === 'home' ? '博客' : node.label, href: node.href }
  }
  const first = node.items.find((item) => item.status !== 'soon')
  return { label: node.label, href: first?.href ?? '/' }
})

// 位置表固定，SSR 与客户端一致；避开标题正中，主要落在四角与空白处
const FIREFLIES = [
  { x: '16%', y: '30%', size: 4, dur: 10.5, delay: -2.2, drift: 18 },
  { x: '27%', y: '66%', size: 3, dur: 12.5, delay: -7.4, drift: 20 },
  { x: '72%', y: '20%', size: 5, dur: 9.5, delay: -4.1, drift: 24 },
  { x: '84%', y: '57%', size: 4, dur: 11.5, delay: -8.3, drift: 16 },
  { x: '64%', y: '79%', size: 3.5, dur: 13, delay: -1.2, drift: 22 },
  { x: '37%', y: '16%', size: 3.5, dur: 10, delay: -5.6, drift: 16 },
  { x: '91%', y: '34%', size: 3, dur: 12, delay: -3.4, drift: 14 },
  { x: '8%', y: '74%', size: 4, dur: 9.8, delay: -6.1, drift: 20 }
]

const rootEl = ref(null)
const leaving = ref(false)

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
}

function hasStoredTheme() {
  try {
    const raw = localStorage.getItem('theme')
    return raw === 'light' || raw === 'dark'
  } catch {
    return false
  }
}

function toggleTheme() {
  const next = currentTheme() === 'light' ? 'dark' : 'light'
  applyTheme(next)
  try {
    localStorage.setItem('theme', next)
  } catch {
    /* 无 localStorage 时仅本次生效 */
  }
}

// ============ 主题按时间自动切换（未被手动固定时） ============
let autoThemeTimer = 0

function timeTheme() {
  const hour = new Date().getHours()
  return hour >= 6 && hour < 18 ? 'light' : 'dark'
}

function msUntilNextBoundary(now = new Date()) {
  const next = new Date(now)
  next.setMinutes(0, 0, 0)
  const hour = now.getHours()
  if (hour < 6) next.setHours(6)
  else if (hour < 18) next.setHours(18)
  else {
    next.setHours(6)
    next.setDate(next.getDate() + 1)
  }
  return next.getTime() - now.getTime() + 1000
}

function checkAutoTheme() {
  if (hasStoredTheme()) return
  applyTheme(timeTheme())
}

function scheduleAutoTheme() {
  if (autoThemeTimer) clearTimeout(autoThemeTimer)
  autoThemeTimer = window.setTimeout(() => {
    checkAutoTheme()
    scheduleAutoTheme()
  }, Math.max(msUntilNextBoundary(), 1000))
}

function onVisibilityChange() {
  if (document.hidden) return
  if (!hasStoredTheme()) applyTheme(timeTheme())
  scheduleAutoTheme()
}

// ============ 鼠标轻微视差 + 柔光跟随 ============
let rafId = 0
let latestPointer = null

function flushPointer() {
  rafId = 0
  const el = rootEl.value
  if (!el || !latestPointer) return
  const { nx, ny, gx, gy } = latestPointer
  el.style.setProperty('--mx', nx.toFixed(3))
  el.style.setProperty('--my', ny.toFixed(3))
  el.style.setProperty('--gx', `${gx.toFixed(1)}px`)
  el.style.setProperty('--gy', `${gy.toFixed(1)}px`)
  el.classList.add('has-glow')
}

function onPointerMove(event) {
  if (event.pointerType !== 'mouse' || prefersReducedMotion()) return
  const el = rootEl.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  latestPointer = {
    nx: (event.clientX - rect.left) / rect.width - 0.5,
    ny: (event.clientY - rect.top) / rect.height - 0.5,
    gx: event.clientX - rect.left,
    gy: event.clientY - rect.top
  }
  if (!rafId) rafId = requestAnimationFrame(flushPointer)
}

function onPointerLeave() {
  const el = rootEl.value
  if (!el) return
  el.classList.remove('has-glow')
  el.style.setProperty('--mx', '0')
  el.style.setProperty('--my', '0')
}

// ============ 导航跳转的淡出过渡 ============
let leaveTimer = 0

function onNavClick(event) {
  if (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    (typeof event.button === 'number' && event.button !== 0)
  ) {
    return
  }
  const href = event.currentTarget?.getAttribute?.('href')
  if (!href || !href.startsWith('/')) return
  event.preventDefault()
  if (leaving.value) return
  leaving.value = true
  leaveTimer = window.setTimeout(
    () => {
      window.location.href = href
    },
    prefersReducedMotion() ? 0 : 420
  )
}

onMounted(() => {
  // 内联脚本已在首帧前写入主题；这里只负责页面开着时跨过 06:00/18:00 的自动切换
  const stored = hasStoredTheme()
  if (!stored) applyTheme(timeTheme())
  scheduleAutoTheme()
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onUnmounted(() => {
  if (autoThemeTimer) clearTimeout(autoThemeTimer)
  if (leaveTimer) clearTimeout(leaveTimer)
  if (rafId) cancelAnimationFrame(rafId)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<style scoped>
.cover {
  --mx: 0;
  --my: 0;
  --gx: 50%;
  --gy: 42%;
  --cover-veil: #f6f2e6;
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  isolation: isolate;
  background: #0d1813;
  color: #fffdf4;
  font-family: var(--font-ui);
}

.cover-layer {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 1s ease;
}

.cover-layer--day {
  opacity: 1;
}

.cover-layer img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 48%;
  transform: translate3d(calc(var(--mx) * -12px), calc(var(--my) * -8px), 0) scale(1.04);
  will-change: transform;
}

.cover-layer--night img {
  object-position: center 55%;
}

.cover-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    linear-gradient(
      180deg,
      rgba(6, 22, 13, 0.42) 0%,
      rgba(6, 22, 13, 0.12) 20%,
      rgba(6, 22, 13, 0.04) 42%,
      rgba(6, 20, 12, 0.2) 66%,
      rgba(4, 16, 10, 0.54) 100%
    ),
    radial-gradient(
      ellipse 60% 44% at 50% 43%,
      rgba(6, 22, 13, 0.46) 0%,
      rgba(6, 22, 13, 0.18) 58%,
      transparent 84%
    );
  transition: opacity 1s ease;
}

/* 白天图整体偏亮：标题与星屑背后压深一档，保证字和粒子对比 */
:global(html[data-theme='light'] .cover-scrim) {
  background:
    linear-gradient(
      180deg,
      rgba(6, 22, 13, 0.42) 0%,
      rgba(6, 22, 13, 0.12) 20%,
      rgba(6, 22, 13, 0.04) 42%,
      rgba(6, 20, 12, 0.2) 66%,
      rgba(4, 16, 10, 0.54) 100%
    ),
    radial-gradient(
      ellipse 64% 48% at 50% 43%,
      rgba(6, 22, 13, 0.6) 0%,
      rgba(6, 22, 13, 0.3) 58%,
      transparent 86%
    );
}

.cover-glow {
  position: absolute;
  top: var(--gy);
  left: var(--gx);
  z-index: 2;
  width: 520px;
  height: 520px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 250, 218, 0.17) 0%,
    rgba(190, 255, 200, 0.08) 38%,
    transparent 68%
  );
  opacity: 0;
  mix-blend-mode: screen;
  pointer-events: none;
  filter: blur(4px);
  transform: translate(-50%, -50%);
  transition: opacity 0.5s ease;
}

.cover.has-glow .cover-glow {
  opacity: 1;
}

/* ===== 萤火虫 ===== */
.cover-fireflies {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

.cover-fireflies i {
  position: absolute;
  top: var(--y);
  left: var(--x);
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(237, 255, 210, 0.95) 0%,
    rgba(170, 240, 150, 0.45) 45%,
    rgba(130, 220, 120, 0) 72%
  );
  box-shadow: 0 0 10px 3px rgba(190, 250, 160, 0.25);
  opacity: 0.2;
  animation: cover-firefly-float var(--dur) ease-in-out infinite;
  animation-delay: var(--delay);
}

@keyframes cover-firefly-float {
  0%,
  100% {
    opacity: 0.12;
    transform: translate3d(0, 0, 0) scale(0.8);
  }
  35% {
    opacity: 0.9;
    transform: translate3d(calc(var(--drift) * 0.6), calc(var(--drift) * -1.4), 0) scale(1);
  }
  70% {
    opacity: 0.3;
    transform: translate3d(var(--drift), calc(var(--drift) * -0.4), 0) scale(0.9);
  }
}

/* ===== 顶部：站名 + 少量文字导航 + 主题开关 ===== */
.cover-top {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: 5;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 24px;
  padding: 26px clamp(20px, 3vw, 40px);
  color: rgba(255, 252, 242, 0.92);
  text-shadow: 0 1px 10px rgba(2, 12, 8, 0.45);
}

.cover-brand {
  color: #fffdf4;
  font-family: var(--font-kai);
  font-size: 24px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.1em;
  text-decoration: none;
  transition: opacity 0.2s ease;
}

.cover-brand:hover {
  opacity: 0.82;
}

.cover-nav {
  display: flex;
  align-items: center;
  gap: clamp(14px, 1.8vw, 26px);
  margin-left: 6px;
}

.cover-nav__link {
  position: relative;
  padding: 6px 2px;
  color: rgba(255, 252, 242, 0.78);
  font-family: var(--font-kai);
  font-size: 15px;
  letter-spacing: 0.06em;
  text-decoration: none;
  transition: color 0.2s ease;
}

.cover-nav__link::after {
  content: '';
  position: absolute;
  right: 2px;
  bottom: 1px;
  left: 2px;
  height: 1px;
  background: rgba(255, 253, 244, 0.7);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.25s ease;
}

.cover-nav__link:hover {
  color: #fff;
}

.cover-nav__link:hover::after {
  transform: scaleX(1);
}

.cover-theme {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  justify-self: end;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid rgba(255, 253, 244, 0.3);
  border-radius: 50%;
  background: rgba(8, 25, 16, 0.22);
  color: #fffdf4;
  font-size: 17px;
  cursor: pointer;
  backdrop-filter: blur(12px);
  transition: background 0.25s ease, border-color 0.25s ease, transform 0.25s ease;
}

.cover-theme:hover {
  border-color: rgba(255, 253, 244, 0.55);
  background: rgba(8, 25, 16, 0.34);
}

.cover-theme:active {
  transform: scale(0.94);
}

.cover-theme__icon {
  position: absolute;
  font-size: 17px;
  transition: opacity 0.3s ease, transform 0.45s var(--ease-standard);
}

.cover-theme__icon--moon {
  opacity: 1;
  transform: rotate(0deg) scale(1);
}

.cover-theme__icon--sun {
  opacity: 0;
  transform: rotate(-45deg) scale(0.55);
}

:global(html[data-theme='dark'] .cover-theme__icon--moon) {
  opacity: 0;
  transform: rotate(45deg) scale(0.55);
}

:global(html[data-theme='dark'] .cover-theme__icon--sun) {
  opacity: 1;
  transform: rotate(0deg) scale(1);
}

:global(html[data-theme='dark'] .cover-layer--day) {
  opacity: 0;
}

:global(html[data-theme='dark'] .cover-layer--night) {
  opacity: 1;
}

:global(html[data-theme='dark'] .cover) {
  --cover-veil: #0e1914;
}

/* ===== 居中标题区 ===== */
.cover-center {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 80px 24px 140px;
  text-align: center;
  transform: translate3d(calc(var(--mx) * 7px), calc(var(--my) * 5px), 0);
}

.cover-sub {
  position: relative;
  z-index: 1;
  margin: 18px 0 0;
  color: rgba(255, 252, 242, 0.88);
  font-family: var(--font-kai);
  font-size: clamp(15px, 1.55vw, 20px);
  font-weight: 500;
  letter-spacing: 0.16em;
  text-shadow: 0 2px 14px rgba(3, 14, 9, 0.5);
}

/* ===== 入口淡出遮罩 ===== */
.cover-veil {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: var(--cover-veil);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.42s ease;
}

.cover.is-leaving .cover-veil {
  opacity: 1;
}

.cover :deep(a:focus-visible),
.cover :deep(button:focus-visible) {
  outline: 2px solid #fffdf4;
  outline-offset: 4px;
}

@media (max-width: 768px) {
  .cover-top {
    grid-template-columns: 1fr auto;
    gap: 8px 12px;
    padding: 18px 18px;
  }

  .cover-brand {
    font-size: 21px;
  }

  .cover-nav {
    grid-column: 1 / -1;
    grid-row: 2;
    gap: 18px;
    margin-left: 0;
  }

  .cover-nav__link {
    font-size: 14px;
  }

  .cover-theme {
    grid-column: 2;
    grid-row: 1;
    width: 32px;
    height: 32px;
  }

  .cover-layer img {
    object-position: center 45%;
  }

  .cover-layer--night img {
    object-position: center 50%;
  }

  .cover-center {
    padding: 96px 20px 132px;
  }

  .cover-sub {
    margin-top: 14px;
    font-size: 14px;
    letter-spacing: 0.12em;
  }

  .cover-glow {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cover-fireflies {
    display: none;
  }

  .cover-layer,
  .cover-glow,
  .cover-veil,
  .cover-theme__icon {
    transition: none;
  }

  .cover-layer img,
  .cover-center {
    transform: none;
  }
}
</style>
