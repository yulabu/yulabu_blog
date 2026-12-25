<template>
  <div v-show="!isRadio" class="site-rail" data-stage-role="aside" role="group" aria-label="快捷工具">
    <button
      type="button"
      class="rail-btn"
      :class="{ 'is-active': uiStore.musicPanelOpen }"
      aria-label="打开音乐播放器"
      title="音乐"
      @click="uiStore.toggleMusicPanel()"
    >
      <AppIcon icon="material-symbols:music-note-rounded" />
    </button>

    <button
      type="button"
      class="rail-btn"
      aria-label="切换主题"
      title="切换昼夜"
      @click="uiStore.toggleTheme($event)"
    >
      <AppIcon v-if="isMounted" :icon="themeIcon" />
    </button>

    <span v-if="isArticle" class="rail-progress" title="阅读进度">{{ progress }}%</span>

    <a
      v-if="isArticle"
      href="/blog"
      class="rail-btn"
      aria-label="返回上一页"
      title="返回"
      @click="goBack"
    >
      <AppIcon icon="material-symbols:arrow-back-rounded" />
    </a>

    <button
      type="button"
      class="rail-btn"
      aria-label="回到顶部"
      title="回到顶部"
      @click="scrollToTop"
    >
      <AppIcon icon="material-symbols:arrow-upward" />
    </button>
  </div>

  <div
    v-if="isArticle"
    class="reading-progress"
    aria-hidden="true"
    :style="{ width: `${progress}%` }"
  ></div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  currentPath: {
    type: String,
    default: '/'
  }
})

const uiStore = useUiStore()
const isMounted = ref(false)
const path = ref(props.currentPath)
const progress = ref(0)
let raf = 0
let resizeTimer = 0

const isRadio = computed(() => path.value === '/radio')
const isArticle = computed(() => path.value.startsWith('/post/'))
const themeIcon = computed(() =>
  uiStore.theme === 'light' ? 'material-symbols:dark-mode' : 'material-symbols:light-mode'
)

function updateProgress() {
  raf = 0
  const doc = document.documentElement
  const max = doc.scrollHeight - window.innerHeight
  if (max <= 0) {
    progress.value = 0
    return
  }
  progress.value = Math.min(100, Math.max(0, Math.round((window.scrollY / max) * 100)))
}

function onScroll() {
  if (raf) return
  raf = window.requestAnimationFrame(updateProgress)
}

function scheduleResize() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(updateProgress, 120)
}

function onRouteSwap() {
  path.value = window.location.pathname
  updateProgress()
}

function scrollToTop() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

// 与 PostDetailView 同一返回语义：有历史就回上一页，否则交给 href="/blog"
function goBack(event) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if (window.history.length > 1) {
    event.preventDefault()
    window.history.back()
  }
}

onMounted(() => {
  isMounted.value = true
  path.value = window.location.pathname
  updateProgress()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', scheduleResize, { passive: true })
  document.addEventListener('astro:after-swap', onRouteSwap)
  document.addEventListener('astro:page-load', onRouteSwap)
})

onUnmounted(() => {
  if (raf) window.cancelAnimationFrame(raf)
  clearTimeout(resizeTimer)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', scheduleResize)
  document.removeEventListener('astro:after-swap', onRouteSwap)
  document.removeEventListener('astro:page-load', onRouteSwap)
})
</script>

<style scoped>
.site-rail {
  position: fixed;
  right: 18px;
  top: 50%;
  z-index: 900;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transform: translateY(-50%);
}

.rail-btn,
.rail-progress {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-media);
  background: var(--glass-bg);
  color: var(--color-heading);
  box-shadow: 0 12px 26px -18px rgba(7, 36, 18, 0.55);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  transition: background 0.2s ease, color 0.2s ease;
}

.rail-btn {
  padding: 0;
  font-size: 18px;
  cursor: pointer;
  text-decoration: none;
}

.rail-btn:hover {
  background: var(--glass-bg-strong);
  color: var(--color-primary);
}

.rail-btn.is-active {
  background: var(--color-primary);
  border-color: transparent;
  color: #fff;
}

.rail-progress {
  font-family: var(--font-ui);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--color-primary-hover);
}

.reading-progress {
  position: fixed;
  top: 64px;
  left: 0;
  z-index: 950;
  height: 2px;
  background: linear-gradient(
    90deg,
    rgba(var(--color-primary-rgb), 0.2),
    rgba(var(--color-primary-rgb), 0.85)
  );
  pointer-events: none;
}

@media (max-width: 1239px) {
  .site-rail {
    display: none;
  }
}

@media (max-width: 768px) {
  .reading-progress {
    top: 56px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rail-btn,
  .rail-progress {
    transition: none;
  }
}
</style>
