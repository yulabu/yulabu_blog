<template>
  <!--
    电台页歌词列：透明文字 + 上下渐隐遮罩，不套第二张玻璃卡。
    当前行提亮并自动滚到中间；上下行淡出，读起来像歌词本身而不是一块面板。
    状态：idle（等待开播）/ loading / ready / empty（纯音乐）/ error。
  -->
  <aside class="radio-lyrics" aria-label="歌词">
    <div ref="viewportEl" class="radio-lyrics__viewport">
      <div class="radio-lyrics__inner">
        <p
          v-for="(line, index) in lines"
          :key="index"
          :ref="(el) => setLineEl(el, index)"
          class="radio-lyrics__line"
          :class="{ 'is-current': index === currentIndex }"
        >
          {{ line.text }}
        </p>
      </div>
    </div>

    <p v-if="state !== 'ready'" class="radio-lyrics__placeholder">{{ placeholder }}</p>
  </aside>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useLyrics } from '@/composables/useLyrics'

const { lines, state, currentIndex } = useLyrics()

const viewportEl = ref(null)
const lineEls = ref([])

const placeholder = computed(() => {
  switch (state.value) {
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
  if (el) lineEls.value[index] = el
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function scrollToCurrent() {
  const viewport = viewportEl.value
  const line = lineEls.value[currentIndex.value]
  if (!viewport || !line) return

  const top = line.offsetTop - viewport.clientHeight / 2 + line.offsetHeight / 2
  viewport.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

watch(currentIndex, () => nextTick(scrollToCurrent))

watch(state, (value) => {
  if (value === 'ready') {
    nextTick(scrollToCurrent)
    return
  }

  // 切歌/加载/失败时把旧滚动位置收回；等新歌词渲染后再居中
  lineEls.value = []
  if (viewportEl.value) viewportEl.value.scrollTop = 0
})

onMounted(() => nextTick(scrollToCurrent))
</script>

<style scoped>
.radio-lyrics {
  position: relative;
  flex: 0 0 clamp(220px, 19vw, 260px);
  align-self: center;
  height: 380px;
  padding-left: 22px;
  overflow: hidden;
  border-left: 1px solid var(--radio-line, rgba(233, 242, 229, .13));
  -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 17%, #000 83%, transparent 100%);
  mask-image: linear-gradient(180deg, transparent 0, #000 17%, #000 83%, transparent 100%);
}

.radio-lyrics__viewport {
  height: 100%;
  overflow-y: hidden;
  scrollbar-width: none;
}

.radio-lyrics__viewport::-webkit-scrollbar {
  display: none;
}

.radio-lyrics__inner {
  position: relative;
  padding-block: 180px;
}

.radio-lyrics__line {
  margin: 0;
  padding: 9px 0;
  overflow-wrap: anywhere;
  color: rgba(238, 246, 234, .44);
  font-family: var(--font-kai);
  font-size: 14px;
  line-height: 1.55;
  letter-spacing: .01em;
  transition: color .35s ease, opacity .35s ease;
}

.radio-lyrics__line.is-current {
  color: var(--radio-ink, #eef6ea);
  font-size: 18px;
  font-weight: 600;
}

.radio-lyrics__placeholder {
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

/* 窄屏：歌词变成卡片下方一条 3 行高的滚动区，舞台改成上下排 */
@media (max-width: 1359px) {
  .radio-lyrics {
    flex: 0 0 auto;
    width: min(1000px, 100%);
    height: 128px;
    padding: 10px 0 0;
    border-top: 1px solid var(--radio-line, rgba(233, 242, 229, .13));
    border-left: 0;
  }

  .radio-lyrics__inner {
    padding-block: 52px;
  }

  .radio-lyrics__line {
    padding: 6px 0;
    font-size: 13px;
  }

  .radio-lyrics__line.is-current {
    font-size: 16px;
  }
}

@media (min-width: 1360px) and (max-height: 720px) {
  .radio-lyrics {
    height: 330px;
  }

  .radio-lyrics__inner {
    padding-block: 153px;
  }
}

@media (max-width: 1359px) and (min-width: 769px) and (max-height: 720px) {
  .radio-lyrics {
    height: 112px;
  }

  .radio-lyrics__inner {
    padding-block: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .radio-lyrics__line {
    transition: none;
  }
}
</style>
