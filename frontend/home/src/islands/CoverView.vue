<template>
  <div
    ref="rootEl"
    class="cover"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <div class="cover-bg" :style="coverLqipStyle" aria-hidden="true">
      <div class="cover-layer cover-layer--day" :class="{ 'is-hi-done': layerState.day.done }">
        <div class="cover-layer__media">
          <div class="cover-lqip cover-lqip--day"></div>
          <img
            v-if="layerState.day.src"
            class="cover-hi"
            :class="{ 'is-ready': layerState.day.ready, 'is-instant': layerState.day.instant }"
            :src="layerState.day.src"
            alt=""
            decoding="async"
          />
        </div>
      </div>
      <div class="cover-layer cover-layer--night" :class="{ 'is-hi-done': layerState.night.done }">
        <div class="cover-layer__media">
          <div class="cover-lqip cover-lqip--night"></div>
          <img
            v-if="layerState.night.src"
            class="cover-hi"
            :class="{ 'is-ready': layerState.night.ready, 'is-instant': layerState.night.instant }"
            :src="layerState.night.src"
            alt=""
            decoding="async"
          />
        </div>
      </div>
    </div>

    <div class="cover-scrim" aria-hidden="true"></div>
    <div class="cover-glow" aria-hidden="true"></div>

    <div class="cover-fireflies" data-stage-role="chrome" aria-hidden="true">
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

    <header class="cover-top" data-stage-role="chrome">
      <a class="cover-brand" href="/" aria-label="返回首页" data-page-reveal-link>Yulabu</a>
      <nav class="cover-nav" aria-label="主导航">
        <a
          v-for="item in navItems"
          :key="item.label"
          class="cover-nav__link"
          :href="item.href"
          data-page-reveal-link
        >
          {{ item.label }}
        </a>
      </nav>
      <button class="cover-theme" type="button" aria-label="切换主题" @click="toggleTheme">
        <AppIcon icon="material-symbols:dark-mode" class="cover-theme__icon cover-theme__icon--moon" />
        <AppIcon icon="material-symbols:light-mode" class="cover-theme__icon cover-theme__icon--sun" />
      </button>
    </header>

    <main class="cover-center" data-stage-role="core">
      <CoverStarTitle />
      <p ref="subtitleEl" class="cover-sub">记录生活，分享图片，睡觉摸鱼。</p>
    </main>

    <div class="cover-enter-wrap" data-stage-role="chrome">
      <a
        class="cover-enter"
        href="/blog"
        data-page-reveal-link
        aria-label="进入博客"
      >
        <span class="cover-enter__label">ENTER</span>
        <span class="cover-enter__line" aria-hidden="true"></span>
      </a>
    </div>
  </div>
</template>

<script setup>
/**
 * 首页整屏封面：整屏不滚动；居中标题 + 极简导航。
 * 亮色主题显示白天图、暗色主题显示夜晚图；主题首次访问按本地时间 06:00–18:00 自动定，
 * 手动点过主题开关后以手动为准。交互只保留视差/柔光、萤火虫；导航切页走全站换页幕布。
 */
import { ref, reactive, onMounted, onUnmounted, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import CoverStarTitle from '@/components/cover/CoverStarTitle.vue'
import { useUiStore } from '@/stores/ui'
import { useAutoTheme } from '@/composables/useAutoTheme'
import { NAV, isNavGroup } from '@/utils/navigation'
import { BACKDROP_LQIP } from '@/utils/backdropLqip'
import { markBackdropStarted } from '@/utils/bootStage'
import dayDesktopMeta from '@/assets/img/cover/cover-day-desktop.webp'
import dayMobileMeta from '@/assets/img/cover/cover-day-mobile.webp'
import nightDesktopMeta from '@/assets/img/banner2.webp'
import nightMobileMeta from '@/assets/img/cover/cover-night-mobile.webp'

const dayDesktop = dayDesktopMeta.src
const dayMobile = dayMobileMeta.src
const nightDesktop = nightDesktopMeta.src
const nightMobile = nightMobileMeta.src

// SSR 首帧直出 32px LQIP 模糊底图，不等 JS 即有光影兜底
const coverLqipStyle = {
  '--cover-lqip-day-desktop': `url("${BACKDROP_LQIP.coverDayDesktop}")`,
  '--cover-lqip-day-mobile': `url("${BACKDROP_LQIP.coverDayMobile}")`,
  '--cover-lqip-night-desktop': `url("${BACKDROP_LQIP.coverNightDesktop}")`,
  '--cover-lqip-night-mobile': `url("${BACKDROP_LQIP.coverNightMobile}")`
}

const layerState = reactive({
  day: { src: '', ready: false, instant: false, done: false },
  night: { src: '', ready: false, instant: false, done: false }
})

const CACHE_HIT_MS = 40
const FADE_DONE_MS = 1130
const INSTANT_DONE_MS = 500
const hideTimers = { day: 0, night: 0 }
const pendingUrls = { day: '', night: '' }
let idleWarmId = 0
let mediaQuery = null
let unmounted = false

function pickCoverUrl(side, isMobile) {
  if (side === 'night') return isMobile ? nightMobile : nightDesktop
  return isMobile ? dayMobile : dayDesktop
}

function loadCoverLayer(side) {
  if (typeof window === 'undefined' || unmounted) return
  const isMobile = window.matchMedia('(max-width: 768px)').matches
  const url = pickCoverUrl(side, isMobile)
  const state = layerState[side]
  if (pendingUrls[side] === url || (state.src === url && state.ready)) return

  pendingUrls[side] = url
  state.src = ''
  state.ready = false
  state.instant = false
  state.done = false
  if (hideTimers[side]) {
    window.clearTimeout(hideTimers[side])
    hideTimers[side] = 0
  }

  const start = performance.now()
  const img = new Image()
  img.decoding = 'async'
  img.src = url

  const reveal = () => {
    if (unmounted || pendingUrls[side] !== url) return
    const instant = performance.now() - start <= CACHE_HIT_MS
    state.instant = instant
    state.src = url
    // 双 rAF：确保浏览器先提交初始透明+轻糊帧，再触发过渡（不吞动画）
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (unmounted || pendingUrls[side] !== url || state.src !== url) return
        state.ready = true
        markBackdropStarted()
        const delay = prefersReducedMotion() ? 0 : (instant ? INSTANT_DONE_MS : FADE_DONE_MS)
        hideTimers[side] = window.setTimeout(() => {
          if (!unmounted && pendingUrls[side] === url && state.src === url) state.done = true
        }, delay)
      })
    })
  }

  const decodeReady = () => {
    if (typeof img.decode === 'function') {
      img.decode().then(reveal).catch(reveal)
    } else {
      reveal()
    }
  }

  if (img.complete && img.naturalWidth > 0) {
    decodeReady()
  } else {
    img.addEventListener('load', decodeReady, { once: true })
    img.addEventListener('error', () => {
      // 失败保留柔和 LQIP 兜底，清标记方便后续重试，同时放行后续入场拍
      if (pendingUrls[side] === url) pendingUrls[side] = ''
      markBackdropStarted()
    }, { once: true })
  }
}

function onMediaChange() {
  const isDark = document.documentElement.dataset.theme === 'dark'
  loadCoverLayer(isDark ? 'night' : 'day')
}

// 导航树是唯一出处；分组没有落地页，取第一个可用子项作为封面上的直链。
// 当前映射：博客 → /blog、日常 → /diary、文章 → /archive、关于 → /about。
const navItems = NAV.map((node) => {
  if (!isNavGroup(node)) return { label: node.label, href: node.href }
  const first = node.items.find((item) => item.status !== 'soon')
  return { label: node.label, href: first?.href ?? '/blog' }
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
const subtitleEl = ref(null)
const uiStore = useUiStore()
const autoTheme = useAutoTheme()

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function toggleTheme(event) {
  uiStore.toggleTheme(event)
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
  // 光经过副标题附近时把副标题提亮一点
  const sub = subtitleEl.value
  let subLight = 0
  if (sub) {
    const sr = sub.getBoundingClientRect()
    const dist = Math.hypot(
      event.clientX - (sr.left + sr.width / 2),
      event.clientY - (sr.top + sr.height / 2)
    )
    subLight = Math.max(0, 1 - dist / 240)
  }
  el.style.setProperty('--sub-light', subLight.toFixed(3))
  if (!rafId) rafId = requestAnimationFrame(flushPointer)
}

function onPointerLeave() {
  const el = rootEl.value
  if (!el) return
  el.classList.remove('has-glow')
  el.style.setProperty('--mx', '0')
  el.style.setProperty('--my', '0')
  el.style.setProperty('--sub-light', '0')
}

onMounted(() => {
  unmounted = false
  // 内联脚本已在首帧前写入主题；这里负责页面开着时跨过 06:00/18:00 的自动切换
  autoTheme.start()
  const isDark = document.documentElement.dataset.theme === 'dark'
  const initialSide = isDark ? 'night' : 'day'
  const otherSide = isDark ? 'day' : 'night'
  loadCoverLayer(initialSide)

  mediaQuery = window.matchMedia('(max-width: 768px)')
  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', onMediaChange)
  }

  const warmOther = () => loadCoverLayer(otherSide)
  if ('requestIdleCallback' in window) {
    idleWarmId = window.requestIdleCallback(warmOther, { timeout: 3000 })
  } else {
    idleWarmId = window.setTimeout(warmOther, 1600)
  }
})

// 防止用户在空闲预热开始前就快速切昼夜
watch(
  () => uiStore.theme,
  (next) => {
    loadCoverLayer(next === 'dark' ? 'night' : 'day')
  }
)

onUnmounted(() => {
  unmounted = true
  autoTheme.stop()
  if (rafId) cancelAnimationFrame(rafId)
  if (mediaQuery?.removeEventListener) {
    mediaQuery.removeEventListener('change', onMediaChange)
  }
  if (idleWarmId) {
    if ('cancelIdleCallback' in window) window.cancelIdleCallback(idleWarmId)
    else window.clearTimeout(idleWarmId)
    idleWarmId = 0
  }
  if (hideTimers.day) window.clearTimeout(hideTimers.day)
  if (hideTimers.night) window.clearTimeout(hideTimers.night)
})
</script>

<style scoped>
.cover {
  --mx: 0;
  --my: 0;
  --gx: 50%;
  --gy: 42%;
  --sub-rgb: 216, 236, 205;
  --sub-alpha: 0.62;
  --sub-light: 0;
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
  overflow: hidden;
  opacity: 0;
  transition: opacity 1s ease;
}

.cover-layer--day {
  opacity: 1;
}

/* 共同视差容器：保证模糊占位与高清图 100% 同步移动 */
.cover-layer__media {
  position: absolute;
  inset: 0;
  transform: translate3d(calc(var(--mx) * -12px), calc(var(--my) * -8px), 0) scale(1.04);
  will-change: transform;
}

.cover-lqip {
  position: absolute;
  inset: 0;
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center 48%;
  /* 放大 6% 吃掉模糊边缘，防止四周露出底色 */
  filter: blur(18px);
  transform: scale(1.06);
  opacity: 1;
  transition: opacity 0.25s ease;
}

.cover-lqip--day {
  background-image: var(--cover-lqip-day-desktop);
}

.cover-lqip--night {
  background-position: center 55%;
  background-image: var(--cover-lqip-night-desktop);
}

.cover-hi {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 48%;
  opacity: 0;
  filter: blur(10px);
  transition:
    opacity 1.05s cubic-bezier(0.22, 1, 0.36, 1),
    filter 1.05s cubic-bezier(0.22, 1, 0.36, 1);
}

.cover-hi.is-instant {
  filter: blur(4px);
  transition:
    opacity 0.42s ease-out,
    filter 0.42s ease-out;
}

.cover-hi.is-ready {
  opacity: 1;
  filter: blur(0px);
}

.cover-layer--night .cover-hi {
  object-position: center 55%;
}

/* 高清图浮现完毕后卸掉模糊层并清掉 filter，零常驻合成开销 */
.cover-layer.is-hi-done .cover-lqip {
  opacity: 0;
  visibility: hidden;
  filter: none;
}

.cover-layer.is-hi-done .cover-hi {
  filter: none;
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

/* 桌面夜晚：四周向中间递进的暗角，标题与星屑更突出 */
@media (min-width: 769px) {
  :global(html[data-theme='dark'] .cover-scrim) {
    background:
      linear-gradient(
        180deg,
        rgba(3, 14, 8, 0.5) 0%,
        rgba(3, 14, 8, 0.18) 20%,
        rgba(3, 14, 8, 0.05) 42%,
        rgba(3, 14, 8, 0.26) 66%,
        rgba(2, 10, 6, 0.62) 100%
      ),
      radial-gradient(
        ellipse 86% 76% at 50% 47%,
        rgba(2, 9, 5, 0.62) 0%,
        rgba(2, 9, 5, 0.5) 40%,
        rgba(2, 9, 5, 0.28) 68%,
        rgba(2, 10, 6, 0.12) 88%,
        transparent 100%
      );
  }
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
  width: 620px;
  height: 620px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 246, 214, 0.26) 0%,
    rgba(214, 255, 190, 0.1) 38%,
    transparent 70%
  );
  opacity: 0;
  mix-blend-mode: screen;
  pointer-events: none;
  filter: blur(4px);
  transform: translate(-50%, -50%);
  transition: opacity 0.5s ease;
}

:global(html[data-theme='light'] .cover-glow) {
  background: radial-gradient(
    circle,
    rgba(255, 242, 196, 0.3) 0%,
    rgba(230, 255, 196, 0.12) 40%,
    transparent 72%
  );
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

:global(html[data-theme='light'] .cover) {
  --sub-rgb: 255, 247, 230;
  --sub-alpha: 0.74;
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
  margin: 14px 0 0;
  color: rgba(var(--sub-rgb), calc(var(--sub-alpha) + var(--sub-light) * 0.18));
  font-family: var(--font-kai);
  font-size: clamp(13px, 1.05vw, 15px);
  font-weight: 400;
  letter-spacing: 0.12em;
  text-shadow: 0 1px 12px rgba(3, 14, 9, 0.56), 0 1px 3px rgba(3, 14, 9, 0.42);
}

:global(html[data-theme='light'] .cover-sub) {
  text-shadow: 0 1px 12px rgba(3, 14, 9, 0.62), 0 1px 3px rgba(3, 14, 9, 0.42);
}

/* 用整宽 flex 容器居中，避免 transform: translateX(-50%) 被 global.css 的 data-stage transform 覆盖 */
.cover-enter-wrap {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 28px;
  z-index: 3;
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.cover-enter {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  color: rgba(255, 253, 244, 0.8);
  font-family: var(--font-ui);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.3em;
  text-decoration: none;
  text-shadow: 0 1px 10px rgba(3, 14, 9, 0.62);
  transition: color 0.24s ease;
}

.cover-enter__label {
  /* 抵消末尾字母右侧多余的字距，视觉严格居中 */
  margin-right: -0.3em;
  pointer-events: none;
  cursor: inherit;
}

/* 默认态：一段柔和呼吸的横线；悬停时右端浮出尖角变成向右箭头 → */
.cover-enter__line {
  position: relative;
  display: inline-block;
  width: 24px;
  height: 1px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.72;
  pointer-events: none;
  cursor: inherit;
  transform-origin: left center;
  transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1), transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
}

.cover-enter__line::after {
  content: '';
  position: absolute;
  right: 0;
  top: 50%;
  width: 6px;
  height: 6px;
  border-top: 1px solid currentColor;
  border-right: 1px solid currentColor;
  transform: translate(-3px, -50%) rotate(45deg);
  opacity: 0;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;
}

.cover-enter:hover {
  color: #fffdf5;
}

.cover-enter:hover .cover-enter__line {
  width: 28px;
  opacity: 1;
  transform: translateX(4px);
}

.cover-enter:hover .cover-enter__line::after {
  opacity: 1;
  transform: translate(0, -50%) rotate(45deg);
}

@media (prefers-reduced-motion: reduce) {
  .cover-enter__line,
  .cover-enter__line::after {
    transition: none;
  }
}

.cover :deep(a:focus-visible),
.cover :deep(button:focus-visible) {
  outline: 2px solid #fffdf4;
  outline-offset: 4px;
}

@media (max-width: 768px) {
  .cover-top {
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0 10px;
    padding: 14px 14px;
  }

  .cover-brand {
    font-size: 18px;
  }

  .cover-nav {
    grid-column: 2;
    grid-row: 1;
    justify-content: center;
    gap: 13px;
    margin-left: 0;
  }

  .cover-nav__link {
    font-size: 13px;
    white-space: nowrap;
  }

  .cover-theme {
    grid-column: 3;
    grid-row: 1;
    width: 30px;
    height: 30px;
  }

  .cover-lqip,
  .cover-hi {
    background-position: center 45%;
    object-position: center 45%;
  }

  .cover-lqip--day {
    background-image: var(--cover-lqip-day-mobile);
  }

  .cover-lqip--night {
    background-position: center 50%;
    background-image: var(--cover-lqip-night-mobile);
  }

  .cover-layer--night .cover-hi {
    object-position: center 50%;
  }

  .cover-center {
    padding: 96px 20px 260px;
  }

  .cover-sub {
    margin-top: 10px;
    font-size: 12px;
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
  .cover-lqip,
  .cover-hi,
  .cover-glow,
  .cover-theme__icon {
    transition: none;
  }

  .cover-hi.is-ready {
    filter: none;
  }

  .cover-layer__media,
  .cover-center {
    transform: none;
  }
}
</style>
