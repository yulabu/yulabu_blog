<template>
  <!--
    歌词视口：只负责滚动列表、当前行高亮与自动居中，不取数。
    inline = 桌面侧栏 / 平板横条 / 手机隐藏；fullscreen = 手机全屏歌词层。
    状态与当前行由 RadioLyrics 的 useLyrics 统一提供，避免两套请求。
  -->
  <div
    ref="viewportEl"
    class="lyrics-viewport"
    :class="{ 'is-fullscreen': size === 'fullscreen' }"
  >
    <div class="lyrics-viewport__inner">
      <p
        v-for="(line, index) in lines"
        :key="index"
        :ref="(el) => setLineEl(el, index)"
        class="lyrics-viewport__line"
        :class="{ 'is-current': index === currentIndex }"
      >
        {{ line.text }}
      </p>
    </div>

    <p v-if="state !== 'ready'" class="lyrics-viewport__placeholder">{{ placeholder }}</p>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'

const props = defineProps({
  lines: { type: Array, default: () => [] },
  state: { type: String, default: 'idle' },
  currentIndex: { type: Number, default: -1 },
  size: { type: String, default: 'inline' }
})

const viewportEl = ref(null)
const lineEls = ref([])
// 当前歌曲第一次出现有效歌词行时直接居中，避免从顶部平滑滚一大段
let centeredOnce = false

const placeholder = computed(() => {
  switch (props.state) {
    case 'loading':
      return '歌词加载中…'
    case 'empty':
      return '暂无歌词'
    case 'error':
      return '歌词暂时不可用'
    default:
      return '等待开播'
  }
})

function setLineEl(el, index) {
  lineEls.value[index] = el || undefined
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function scrollToCurrent(behavior) {
  const viewport = viewportEl.value
  const line = lineEls.value[props.currentIndex]
  if (!viewport || !line) return

  const top = line.offsetTop - viewport.clientHeight / 2 + line.offsetHeight / 2
  // 原生平滑；首次进入/换歌/首个有效行由调用方传 auto，避免长距离滚动
  const fallback = prefersReducedMotion() ? 'auto' : 'smooth'
  viewport.scrollTo({ top, behavior: behavior ?? fallback })
  centeredOnce = true
}

watch(
  () => props.currentIndex,
  () => {
    nextTick(() => scrollToCurrent(centeredOnce ? undefined : 'auto'))
  }
)

watch(
  () => props.state,
  (value) => {
    if (value === 'ready') {
      // 首次进入/换歌后直接居中，避免长距离平滑滚动
      nextTick(() => scrollToCurrent('auto'))
      return
    }

    // 切歌/加载/失败时把旧滚动位置收回；等新歌词渲染后再居中
    lineEls.value = []
    centeredOnce = false
    if (viewportEl.value) viewportEl.value.scrollTop = 0
  }
)

watch(
  () => props.lines,
  () => {
    lineEls.value = []
    centeredOnce = false
    nextTick(() => scrollToCurrent('auto'))
  }
)

onMounted(() => nextTick(() => scrollToCurrent('auto')))
</script>

<style scoped>
.lyrics-viewport {
  position: relative;
  height: 100%;
  overflow-y: hidden;
  scrollbar-width: none;
}

.lyrics-viewport::-webkit-scrollbar {
  display: none;
}

/* 全屏层允许手动翻歌词；内联条仍只跟当前行自动走 */
.lyrics-viewport.is-fullscreen {
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.lyrics-viewport__inner {
  position: relative;
  padding-block: 180px;
}

.lyrics-viewport__line {
  margin: 0;
  padding: 9px 0;
  overflow-wrap: anywhere;
  color: var(--radio-lyric-dim, rgba(238, 246, 234, .52));
  font-family: var(--font-kai);
  font-size: 14px;
  line-height: 1.55;
  letter-spacing: .01em;
  transition: color .35s ease, opacity .35s ease;
}

.lyrics-viewport__line.is-current {
  color: var(--radio-accent, var(--radio-ink, #eef6ea));
  font-size: 18px;
  font-weight: 700;
}

.lyrics-viewport__placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  color: var(--radio-muted, #a4b8a9);
  font-family: var(--font-kai);
  font-size: 12.5px;
  letter-spacing: .08em;
}

/* 内联版：平板横条与矮屏侧栏 */
@media (max-width: 1359px) {
  .lyrics-viewport:not(.is-fullscreen) .lyrics-viewport__inner {
    padding-block: 52px;
  }

  .lyrics-viewport:not(.is-fullscreen) .lyrics-viewport__line {
    padding: 6px 0;
    font-size: 13px;
  }

  .lyrics-viewport:not(.is-fullscreen) .lyrics-viewport__line.is-current {
    font-size: 16px;
  }
}

@media (min-width: 1360px) and (max-height: 720px) {
  .lyrics-viewport:not(.is-fullscreen) .lyrics-viewport__inner {
    padding-block: 153px;
  }
}

@media (max-width: 1359px) and (min-width: 769px) and (max-height: 720px) {
  .lyrics-viewport:not(.is-fullscreen) .lyrics-viewport__inner {
    padding-block: 44px;
  }
}

/* 全屏版：更大的行距、当前行居中放大、可手动滚 */
.lyrics-viewport.is-fullscreen .lyrics-viewport__inner {
  padding-block: 45vh;
}

.lyrics-viewport.is-fullscreen .lyrics-viewport__line {
  padding: 12px 0;
  color: rgba(238, 246, 234, .46);
  font-size: 18px;
  line-height: 32px;
  text-align: center;
}

.lyrics-viewport.is-fullscreen .lyrics-viewport__line.is-current {
  color: #eef6ea;
  font-size: 24px;
  font-weight: 600;
}

.lyrics-viewport.is-fullscreen .lyrics-viewport__placeholder {
  color: var(--radio-muted, #a4b8a9);
  font-size: 14px;
}

@media (prefers-reduced-motion: reduce) {
  .lyrics-viewport__line {
    transition: none;
  }
}
</style>
