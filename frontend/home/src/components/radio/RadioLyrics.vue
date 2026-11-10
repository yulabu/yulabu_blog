<template>
  <!--
    电台页歌词：
    - 桌面 ≥1360：右侧透明歌词列（内联）；
    - 平板 769–1359：卡片下方 128px 横条（内联）；
    - 手机 ≤768：隐藏内联条，点播放器封面进入全屏歌词层。
    内联与全屏共用同一个 useLyrics 状态，只挂一个歌词视口，避免重复请求。
  -->
  <aside
    class="radio-lyrics"
    aria-label="歌词"
    :aria-hidden="expanded ? 'true' : null"
  >
    <LyricsViewport :lines="lines" :state="state" :current-index="currentIndex" />
  </aside>

  <Teleport v-if="isMounted" to="body">
    <div
      v-if="expanded"
      class="lyrics-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="歌词"
    >
      <div class="lyrics-overlay__bg" :style="coverStyle" aria-hidden="true"></div>
      <div class="lyrics-overlay__scrim" aria-hidden="true"></div>

      <div
        class="lyrics-overlay__bar"
        @touchstart.passive="onTouchStart"
        @touchend="onTouchEnd"
      >
        <span class="lyrics-overlay__label">歌词 <em>Lyrics</em></span>
        <button
          type="button"
          class="lyrics-overlay__close"
          aria-label="收起歌词"
          @click="close"
        >
          <AppIcon icon="material-symbols:keyboard-arrow-down" />
        </button>
      </div>

      <div class="lyrics-overlay__body">
        <LyricsViewport
          :lines="lines"
          :state="state"
          :current-index="currentIndex"
          size="fullscreen"
        />
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useLyrics } from '@/composables/useLyrics'
import LyricsViewport from '@/components/radio/LyricsViewport.vue'

const props = defineProps({
  /** 手机全屏歌词层是否展开；桌面/平板也可以点封面打开 */
  expanded: { type: Boolean, default: false },
  /** 全屏层的模糊背景用的当前曲目封面 */
  cover: { type: String, default: '' }
})

const emit = defineEmits(['close'])

const { lines, state, currentIndex } = useLyrics()

const isMounted = ref(false)
let touchStartY = 0

const coverStyle = computed(() =>
  props.cover ? { backgroundImage: `url("${props.cover}")` } : {}
)

function close() {
  emit('close')
}

function onKeydown(e) {
  if (!props.expanded || e.key !== 'Escape') return
  e.preventDefault()
  close()
}

// 只在顶部栏下滑关闭，避免和歌词区的滚动抢手势
function onTouchStart(e) {
  touchStartY = e.touches[0]?.clientY ?? 0
}

function onTouchEnd(e) {
  const endY = e.changedTouches[0]?.clientY ?? touchStartY
  if (endY - touchStartY > 80) close()
}

onMounted(() => {
  isMounted.value = true
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
/* ===== 内联：桌面右侧列 / 平板卡片下横条 ===== */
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

@media (max-width: 1359px) {
  .radio-lyrics {
    flex: 0 0 auto;
    width: min(1000px, 100%);
    height: 128px;
    padding: 10px 0 0;
    border-top: 1px solid var(--radio-line, rgba(233, 242, 229, .13));
    border-left: 0;
  }
}

@media (min-width: 1360px) and (max-height: 720px) {
  .radio-lyrics {
    height: 330px;
  }
}

@media (max-width: 1359px) and (min-width: 769px) and (max-height: 720px) {
  .radio-lyrics {
    height: 112px;
  }
}

/* 手机不再保留卡片下方横条：入口改为封面，内容进全屏层 */
@media (max-width: 768px) {
  .radio-lyrics {
    display: none;
  }
}

/* ===== 全屏层（Teleport 到 body，自带电台深色变量） ===== */
.lyrics-overlay {
  --radio-ink: #eef6ea;
  --radio-soft: #d3e0d6;
  --radio-muted: #a4b8a9;
  --radio-faint: #7d9286;
  --radio-accent: #a9dd97;
  --radio-line: rgba(233, 242, 229, .13);

  position: fixed;
  inset: 0;
  z-index: 2400;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #05100b;
  color: var(--radio-ink);
  font-family: var(--font-kai);
}

.lyrics-overlay__bg {
  position: absolute;
  inset: -64px;
  background-color: #0a1a12;
  background-position: center;
  background-size: cover;
  filter: blur(46px) saturate(.86) brightness(.62);
  transform: scale(1.16);
}

.lyrics-overlay__scrim {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(4, 14, 10, .5) 0%, rgba(4, 14, 10, .72) 42%, rgba(4, 14, 10, .94) 100%),
    radial-gradient(circle at 50% 30%, rgba(255, 255, 255, .08) 0, transparent 60%);
}

.lyrics-overlay__bar {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 0 0 auto;
  min-height: 56px;
  padding: calc(env(safe-area-inset-top, 0px) + 8px) 12px 8px 20px;
  border-bottom: 1px solid rgba(233, 242, 229, .08);
  background: rgba(4, 14, 10, .24);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  touch-action: none;
  user-select: none;
}

.lyrics-overlay__label {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: rgba(238, 246, 234, .72);
  font-size: 11px;
  letter-spacing: .22em;
}

.lyrics-overlay__label em {
  color: var(--radio-accent);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 13px;
  font-style: italic;
  font-weight: 600;
  letter-spacing: .08em;
}

.lyrics-overlay__close {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--radio-soft);
  cursor: pointer;
  transition: background .2s ease, color .2s ease, transform .15s ease;
}

.lyrics-overlay__close:hover {
  background: rgba(233, 242, 229, .08);
  color: #fff;
}

.lyrics-overlay__close:active {
  transform: scale(.94);
}

.lyrics-overlay__close:focus-visible {
  outline: 2px solid var(--radio-accent);
  outline-offset: 2px;
}

.lyrics-overlay__close :deep(svg) {
  font-size: 20px;
}

.lyrics-overlay__body {
  position: relative;
  z-index: 2;
  flex: 1;
  min-height: 0;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 0 20px env(safe-area-inset-bottom, 0px);
  -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 12%, #000 88%, transparent 100%);
  mask-image: linear-gradient(180deg, transparent 0, #000 12%, #000 88%, transparent 100%);
}

@media (prefers-reduced-motion: reduce) {
  .lyrics-overlay__close {
    transition: none;
  }

  .lyrics-overlay__close:active {
    transform: none;
  }
}
</style>
