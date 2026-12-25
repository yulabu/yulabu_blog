<template>
  <!--
    渐进式图片（缩略图 -> 原图柔和对焦）：
    - 缩略图未解码完：复用全局 [data-img-loading="1"] 转圈，不逐行扫描露半张；
    - 缩略图就绪、原图未完：轻微模糊缩略图 + 转圈兜底；
    - 原图 decode() 完成：双 rAF 柔和对焦浮现（无缩放），撤掉转圈；
    - 原图加载失败：撤掉转圈，缩略图恢复清晰兜底。
    依赖外层容器锁定尺寸或 aspect-ratio，自身占满 100%。
  -->
  <span
    ref="rootEl"
    class="p-img"
    :class="{
      'is-hi-done': hiDone,
      'is-hi-failed': hiFailed
    }"
    :data-img-loading="isLoading ? '1' : undefined"
  >
    <template v-if="hasThumb">
      <img
        ref="thumbEl"
        class="p-img__thumb"
        :class="{ 'is-ready': thumbReady }"
        :src="thumb || undefined"
        :alt="alt"
        :loading="loading"
        :fetchpriority="fetchpriority"
        :referrerpolicy="referrerpolicy"
        decoding="async"
        data-progressive="1"
        @load="onThumbLoad"
        @error="onThumbError"
      />
      <img
        v-if="hiSrc"
        class="p-img__hi"
        :class="{ 'is-ready': hiReady, 'is-instant': hiInstant }"
        :src="hiSrc"
        :referrerpolicy="referrerpolicy"
        alt=""
        aria-hidden="true"
        decoding="async"
        data-progressive="1"
      />
    </template>
    <img
      v-else
      ref="singleEl"
      class="p-img__single"
      :class="{ 'is-ready': hiReady }"
      :src="src"
      :alt="alt"
      :loading="loading"
      :fetchpriority="fetchpriority"
      :referrerpolicy="referrerpolicy"
      decoding="async"
      data-progressive="1"
      @load="onSingleLoad"
      @error="onSingleError"
    />
  </span>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { whenBootStageAtLeast } from '@/utils/bootStage'

// 模块级轻量原图加载队列：全页同时最多拉 2 张原图，绝不挤爆首屏 HTTP/2 通道
const MAX_HI_CONCURRENT = 2
let hiActiveCount = 0
type QueueTask = { run: (done: () => void) => void; cancelled: boolean }
const hiQueue: QueueTask[] = []

function pumpHiQueue() {
  while (hiActiveCount < MAX_HI_CONCURRENT && hiQueue.length > 0) {
    const task = hiQueue.shift()!
    if (task.cancelled) continue
    hiActiveCount += 1
    let released = false
    const done = () => {
      if (released) return
      released = true
      hiActiveCount = Math.max(0, hiActiveCount - 1)
      pumpHiQueue()
    }
    task.run(done)
  }
}

function enqueueHiTask(run: (done: () => void) => void): () => void {
  const task: QueueTask = { run, cancelled: false }
  hiQueue.push(task)
  pumpHiQueue()
  return () => {
    task.cancelled = true
    const idx = hiQueue.indexOf(task)
    if (idx >= 0) hiQueue.splice(idx, 1)
  }
}

const props = withDefaults(
  defineProps<{
    src: string
    thumb?: string | null
    alt?: string
    loading?: 'eager' | 'lazy'
    fetchpriority?: 'high' | 'low' | 'auto'
    referrerpolicy?: 'no-referrer' | 'no-referrer-when-downgrade' | 'origin' | 'origin-when-cross-origin' | 'same-origin' | 'strict-origin' | 'strict-origin-when-cross-origin' | 'unsafe-url'
  }>(),
  {
    thumb: null,
    alt: '',
    loading: 'lazy',
    fetchpriority: undefined,
    referrerpolicy: undefined
  }
)

const emit = defineEmits<{
  (e: 'error'): void
}>()

const CACHE_HIT_MS = 40
const FADE_DONE_MS = 720
const INSTANT_DONE_MS = 340
const THUMB_WAIT_FALLBACK_MS = 1500

const rootEl = ref<HTMLElement | null>(null)
const thumbEl = ref<HTMLImageElement | null>(null)
const singleEl = ref<HTMLImageElement | null>(null)

const hasThumb = computed(() => Boolean(props.thumb && props.thumb !== props.src))

const thumbReady = ref(false)
const hiSrc = ref('')
const hiReady = ref(false)
const hiInstant = ref(false)
const hiDone = ref(false)
const hiFailed = ref(false)

const isLoading = computed(() => !hiReady.value && !hiFailed.value)

let token = 0
let hideTimer = 0
let thumbFallbackTimer = 0
let observer: IntersectionObserver | null = null
let stopStageWait: (() => void) | null = null
let cancelQueuedTask: (() => void) | null = null
let hiStarted = false
let inView = false
let stageReady = false
let thumbSettled = false
let unmounted = false

function clearTimer() {
  if (hideTimer) {
    window.clearTimeout(hideTimer)
    hideTimer = 0
  }
  if (thumbFallbackTimer) {
    window.clearTimeout(thumbFallbackTimer)
    thumbFallbackTimer = 0
  }
}

function stopObserver() {
  if (observer) {
    observer.disconnect()
    observer = null
  }
}

function stopWaits() {
  stopStageWait?.()
  stopStageWait = null
  cancelQueuedTask?.()
  cancelQueuedTask = null
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function resetState() {
  token += 1
  hiStarted = false
  inView = false
  stageReady = false
  thumbSettled = false
  clearTimer()
  stopObserver()
  stopWaits()
  thumbReady.value = false
  hiSrc.value = ''
  hiReady.value = false
  hiInstant.value = false
  hiDone.value = false
  hiFailed.value = false
}

function decodeImage(img: HTMLImageElement | null, onDone: () => void) {
  if (!img) {
    onDone()
    return
  }
  if (typeof img.decode === 'function') {
    img.decode().then(onDone).catch(onDone)
  } else {
    onDone()
  }
}

function maybeStartHiLoad() {
  if (unmounted || !hasThumb.value || hiStarted || !props.src) return
  if (!stageReady || !inView || !thumbSettled) return
  startHiLoad()
}

function markThumbSettled() {
  if (thumbSettled) return
  thumbSettled = true
  if (thumbFallbackTimer) {
    window.clearTimeout(thumbFallbackTimer)
    thumbFallbackTimer = 0
  }
  maybeStartHiLoad()
}

function onThumbLoad() {
  const cur = token
  decodeImage(thumbEl.value, () => {
    if (unmounted || cur !== token) return
    thumbReady.value = true
    markThumbSettled()
  })
}

function onThumbError() {
  // 缩略图失败不阻断原图加载，继续等原图完成
  thumbReady.value = false
  markThumbSettled()
}

function onSingleLoad() {
  const cur = token
  decodeImage(singleEl.value, () => {
    if (unmounted || cur !== token) return
    hiReady.value = true
    hiDone.value = true
  })
}

function onSingleError() {
  hiFailed.value = true
  emit('error')
}

function startHiLoad() {
  if (unmounted || !hasThumb.value || hiStarted || !props.src) return
  hiStarted = true
  stopObserver()
  const cur = token
  const url = props.src

  cancelQueuedTask = enqueueHiTask((releaseSlot) => {
    cancelQueuedTask = null
    if (unmounted || cur !== token) {
      releaseSlot()
      return
    }
    const start = performance.now()
    const img = new Image()
    img.decoding = 'async'
    if (props.referrerpolicy) img.referrerPolicy = props.referrerpolicy
    img.src = url

    const reveal = () => {
      releaseSlot()
      if (unmounted || cur !== token) return
      const instant = performance.now() - start <= CACHE_HIT_MS
      hiInstant.value = instant
      hiSrc.value = url
      // 双 rAF：确保浏览器先提交初始透明+轻糊帧，再播放柔和对焦过渡
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (unmounted || cur !== token) return
          hiReady.value = true
          const delay = prefersReducedMotion() ? 0 : (instant ? INSTANT_DONE_MS : FADE_DONE_MS)
          hideTimer = window.setTimeout(() => {
            if (!unmounted && cur === token) hiDone.value = true
          }, delay)
        })
      })
    }

    const onReady = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(reveal).catch(reveal)
      } else {
        reveal()
      }
    }

    if (img.complete && img.naturalWidth > 0) {
      onReady()
    } else {
      img.addEventListener('load', onReady, { once: true })
      img.addEventListener(
        'error',
        () => {
          releaseSlot()
          if (!unmounted && cur === token) hiFailed.value = true
        },
        { once: true }
      )
    }
  })
}

function setupTriggers() {
  if (typeof window === 'undefined' || unmounted) return

  if (!hasThumb.value) {
    const img = singleEl.value
    if (img?.complete) {
      if (img.naturalWidth > 0) onSingleLoad()
      else onSingleError()
    }
    return
  }

  const tImg = thumbEl.value
  if (tImg?.complete && tImg.naturalWidth > 0) {
    onThumbLoad()
  } else {
    // 防止缩略图极端慢时原图永远不启动
    thumbFallbackTimer = window.setTimeout(() => {
      if (!unmounted) markThumbSettled()
    }, THUMB_WAIT_FALLBACK_MS)
  }

  // 等整页 5 拍编排落位后再排队拉原图，把首屏带宽让给背景、字体与 JS
  stopStageWait = whenBootStageAtLeast(4, () => {
    stopStageWait = null
    if (unmounted) return
    stageReady = true
    maybeStartHiLoad()
  })

  if (props.loading === 'eager' || typeof IntersectionObserver === 'undefined') {
    inView = true
    maybeStartHiLoad()
    return
  }

  const el = rootEl.value
  if (!el) return
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        stopObserver()
        inView = true
        maybeStartHiLoad()
      }
    },
    { rootMargin: '160px' }
  )
  observer.observe(el)
}

onMounted(() => {
  unmounted = false
  setupTriggers()
})

watch(
  () => [props.src, props.thumb, props.loading],
  () => {
    resetState()
    setupTriggers()
  }
)

onUnmounted(() => {
  unmounted = true
  clearTimer()
  stopObserver()
  stopWaits()
})
</script>

<style scoped>
.p-img {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.p-img__thumb,
.p-img__hi,
.p-img__single {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  color: transparent;
}

.p-img__thumb {
  opacity: 0;
  filter: blur(4px);
  transform: scale(1.04);
  transition: opacity 0.25s ease, filter 0.35s ease, transform 0.35s ease;
}

.p-img__thumb.is-ready {
  opacity: 1;
}

.p-img.is-hi-failed .p-img__thumb {
  filter: none;
  transform: none;
}

/* 原图就绪并浮现完成后隐藏模糊缩略图，卸掉 filter 开销（不设 visibility:hidden 保读屏语义） */
.p-img.is-hi-done .p-img__thumb {
  opacity: 0;
  filter: none;
  transform: none;
}

.p-img__hi {
  opacity: 0;
  filter: blur(6px);
  transition:
    opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1),
    filter 0.65s cubic-bezier(0.22, 1, 0.36, 1);
}

.p-img__hi.is-instant {
  filter: blur(3px);
  transition:
    opacity 0.28s ease-out,
    filter 0.28s ease-out;
}

.p-img__hi.is-ready {
  opacity: 1;
  filter: blur(0px);
}

.p-img.is-hi-done .p-img__hi {
  filter: none;
}

.p-img__single {
  opacity: 0;
  transition: opacity 0.35s ease;
}

.p-img__single.is-ready {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .p-img__thumb,
  .p-img__hi,
  .p-img__single {
    transition: none;
  }

  .p-img__hi.is-ready {
    filter: none;
  }
}
</style>
