<template>
  <Transition name="post-splash" @after-leave="onAfterLeave">
    <div v-if="visible" class="post-splash" role="status" aria-live="polite">
      <!-- 萤火微光：克制的暖金光点在扉页周围缓缓浮起，呼应净善宫与换页水波 -->
      <div class="post-splash__motes" aria-hidden="true">
        <span v-for="(m, i) in motes" :key="i" class="mote" :style="moteStyle(m)" />
      </div>

      <article v-if="payload" class="post-splash__card">
        <div class="post-splash__plate">
          <template v-if="payload.cover">
            <!-- 底层同图柔焦衬底：竖图不裁切也不留生硬黑边 -->
            <img class="post-splash__cover-bg" :src="payload.cover" alt="" aria-hidden="true" />
            <img class="post-splash__cover-main" :src="payload.cover" :alt="payload.title" />
          </template>
          <span v-else class="post-splash__cover-fallback">{{ fallbackChar }}</span>
        </div>

        <div class="post-splash__body">
          <span class="post-splash__eyebrow">
            <AppIcon class="post-splash__leaf" icon="material-symbols:eco" />
            正在展卷
          </span>
          <h3 class="post-splash__title">{{ payload.title }}</h3>
          <p v-if="payload.summary" class="post-splash__summary">{{ payload.summary }}</p>
        </div>

        <!-- 底缘暖金进度细线：取代跳动省略号，安静提示页面正在载入 -->
        <span class="post-splash__progress" aria-hidden="true" />
      </article>
    </div>
  </Transition>
</template>

<script setup>
// 文章过渡扉页：常驻遮罩岛（transition:persist 跨页存活）。
// 点击文章条目的瞬间由 markPostSplash 广播事件、本组件同步弹出（零网络等待），
// 文章 SSR 在背后并行加载；满 SPLASH_DWELL_MS 且已完成换页即淡出，
// SSR 更慢时继续顶着直到加载完成（SPLASH_MAX_MS 兜底）。
import { ref, computed, onMounted, onUnmounted } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'

const SPLASH_DWELL_MS = 1050
const SPLASH_MAX_MS = 6000

const visible = ref(false)
const payload = ref(null)

const fallbackChar = computed(() => ((payload.value && payload.value.title) || '文').charAt(0) || '文')

// 10 颗确定性分布的萤火微光（避开中心主阅读区，集中在四周）
const motes = [
  { x: 14, y: 24, s: 5, d: 3.4, delay: -0.6 },
  { x: 22, y: 74, s: 4, d: 4.1, delay: -1.8 },
  { x: 10, y: 56, s: 3, d: 3.8, delay: -2.5 },
  { x: 31, y: 15, s: 3, d: 4.4, delay: -0.9 },
  { x: 70, y: 16, s: 4, d: 3.9, delay: -2.1 },
  { x: 84, y: 28, s: 5, d: 3.6, delay: -1.2 },
  { x: 90, y: 58, s: 3, d: 4.2, delay: -0.4 },
  { x: 78, y: 78, s: 4, d: 3.7, delay: -2.8 },
  { x: 52, y: 11, s: 3, d: 4.5, delay: -1.5 },
  { x: 46, y: 88, s: 4, d: 3.5, delay: -0.2 }
]

function moteStyle(m) {
  return {
    left: `${m.x}%`,
    top: `${m.y}%`,
    width: `${m.s}px`,
    height: `${m.s}px`,
    animationDuration: `${m.d}s`,
    animationDelay: `${m.delay}s`
  }
}

let hideTimer = null
let maxTimer = null

function clearTimers() {
  clearTimeout(hideTimer)
  clearTimeout(maxTimer)
  hideTimer = null
  maxTimer = null
}

function show(data) {
  payload.value = data
  visible.value = true
  clearTimers()
  maxTimer = setTimeout(hide, SPLASH_MAX_MS)
}

function scheduleHide() {
  const elapsed = Date.now() - payload.value.t0
  clearTimeout(hideTimer)
  hideTimer = setTimeout(hide, Math.max(0, SPLASH_DWELL_MS - elapsed))
}

function hide() {
  clearTimers()
  visible.value = false
}

function onAfterLeave() {
  payload.value = null
}

function onSplashEvent(e) {
  show(e.detail)
}

function onAfterSwap() {
  if (!payload.value) return
  if (location.pathname === `/post/${payload.value.id}`) {
    scheduleHide()
  } else {
    hide()
  }
}

onMounted(() => {
  window.addEventListener('yulabu:post-splash', onSplashEvent)
  document.addEventListener('astro:after-swap', onAfterSwap)
})

onUnmounted(() => {
  window.removeEventListener('yulabu:post-splash', onSplashEvent)
  document.removeEventListener('astro:after-swap', onAfterSwap)
})
</script>

<style scoped>
/* 幕布：复用全站封面↔内页换页的 --page-reveal-veil / --page-reveal-glow，
   白天暖纸白、夜晚深墨绿，告别旧版的薄荷绿粉樱雾罩 */
.post-splash {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
  background:
    radial-gradient(62% 56% at 50% 46%, rgba(var(--page-reveal-glow), 0.16), transparent 72%),
    color-mix(in srgb, var(--page-reveal-veil) 90%, transparent);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}

/* ---- 萤火微光 ---- */
.post-splash__motes {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.mote {
  position: absolute;
  border-radius: 50%;
  background: rgb(var(--color-gold-rgb));
  box-shadow:
    0 0 8px 2px rgba(var(--color-gold-rgb), 0.55),
    0 0 18px 4px rgba(var(--page-reveal-glow), 0.28);
  opacity: 0;
  animation: mote-drift ease-in-out infinite;
}

@keyframes mote-drift {
  0%,
  100% {
    opacity: 0.12;
    transform: translate3d(0, 6px, 0) scale(0.85);
  }
  50% {
    opacity: 0.85;
    transform: translate3d(0, -10px, 0) scale(1.15);
  }
}

/* ---- 进退场动画 ---- */
.post-splash-enter-active {
  transition: opacity 0.28s ease-out;
}

.post-splash-leave-active {
  transition: opacity 0.32s ease-in;
}

.post-splash-enter-active .post-splash__card {
  transition:
    transform 0.42s var(--ease-standard),
    opacity 0.3s ease-out;
}

.post-splash-leave-active .post-splash__card {
  transition:
    transform 0.32s var(--ease-standard),
    opacity 0.26s ease-in;
}

.post-splash-enter-from,
.post-splash-leave-to {
  opacity: 0;
}

.post-splash-enter-from .post-splash__card {
  opacity: 0;
  transform: translate3d(0, 12px, 0) scale(0.97);
}

.post-splash-leave-to .post-splash__card {
  opacity: 0;
  transform: translate3d(0, -8px, 0) scale(1.015);
}

/* ---- 扉页卡片 ---- */
.post-splash__card {
  position: relative;
  z-index: 1;
  width: min(640px, 100%);
  padding: 16px 16px 0;
  overflow: hidden;
  border: 1px solid rgba(var(--color-gold-rgb), 0.24);
  border-radius: var(--radius-card);
  background: rgba(255, 253, 248, 0.96);
  box-shadow:
    0 28px 64px -28px rgba(18, 52, 32, 0.32),
    0 4px 16px rgba(18, 52, 32, 0.06);
}

:global(html[data-theme='dark'] .post-splash__card) {
  border-color: rgba(225, 235, 228, 0.14);
  background: rgba(24, 34, 29, 0.96);
  box-shadow:
    0 32px 72px -28px rgba(0, 0, 0, 0.72),
    0 4px 16px rgba(0, 0, 0, 0.24);
}

/* 内嵌插画板：像书页里贴着的插图，不再斜扫强白光、也不把底边洗发白 */
.post-splash__plate {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: 44vh;
  overflow: hidden;
  border-radius: var(--radius-media);
  background: rgba(var(--color-primary-rgb), 0.07);
  box-shadow: inset 0 0 0 1px rgba(var(--color-gold-rgb), 0.18);
}

.post-splash__cover-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(22px) saturate(1.12);
  transform: scale(1.14);
  opacity: 0.78;
}

.post-splash__cover-main {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.post-splash__cover-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: var(--font-kai);
  font-size: 76px;
  font-weight: 700;
  color: rgba(var(--color-primary-rgb), 0.36);
}

/* ---- 扉页文字区 ---- */
.post-splash__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px 12px 24px;
}

.post-splash__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-ui);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.18em;
  color: var(--color-muted);
}

.post-splash__leaf {
  font-size: 14px;
  color: var(--color-gold);
}

.post-splash__title {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  font-family: var(--font-kai);
  font-size: 25px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--color-heading);
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.post-splash__summary {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  font-family: var(--font-ui);
  font-size: 14.5px;
  line-height: 1.7;
  color: var(--color-muted);
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

/* ---- 底缘暖金细进度线 ---- */
.post-splash__progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: rgba(var(--color-gold-rgb), 0.14);
}

.post-splash__progress::after {
  content: '';
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(
    to right,
    rgba(var(--color-primary-rgb), 0.65),
    rgb(var(--color-gold-rgb))
  );
  transform-origin: left center;
  animation: splash-progress 1.05s cubic-bezier(0.25, 0.7, 0.25, 1) forwards;
}

@keyframes splash-progress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

/* ---- 移动端 ---- */
@media (max-width: 480px) {
  .post-splash {
    padding: 16px;
  }

  .post-splash__card {
    padding: 12px 12px 0;
  }

  .post-splash__plate {
    max-height: 38vh;
  }

  .post-splash__cover-fallback {
    font-size: 56px;
  }

  .post-splash__body {
    padding: 16px 8px 20px;
    gap: 6px;
  }

  .post-splash__title {
    font-size: 20px;
  }

  .post-splash__summary {
    font-size: 13.5px;
  }

  .mote:nth-child(n + 7) {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .post-splash__motes {
    display: none;
  }

  .post-splash__progress::after {
    animation: none;
    transform: scaleX(1);
  }

  .post-splash-enter-active,
  .post-splash-leave-active,
  .post-splash-enter-active .post-splash__card,
  .post-splash-leave-active .post-splash__card {
    transition-duration: 0.15s;
  }
}
</style>
