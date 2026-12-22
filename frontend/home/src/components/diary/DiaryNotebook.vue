<template>
  <Teleport v-if="isMounted" to="body">
    <Transition name="nb" @after-leave="emit('close')">
      <div
        v-if="open"
        class="nb"
        role="dialog"
        aria-modal="true"
        aria-labelledby="diary-nb-title"
        @click.self="close"
      >
        <div
          ref="cardEl"
          class="nb__card"
          :class="{
            'is-ready': ready,
            'is-rest': resting,
            'is-photo-only': layoutMode === 'photo-only',
            'is-text-only': layoutMode === 'text-only'
          }"
          tabindex="-1"
          @pointerdown="onPointerDown"
          @pointerup="onPointerUp"
          @pointercancel="onPointerCancel"
        >
          <button class="nb__close" type="button" aria-label="关闭" @click="close">
            <AppIcon icon="material-symbols:close" class="nb__close-icon" />
          </button>

          <Transition :name="slideName" mode="out-in">
            <article
              :key="diary.id"
              ref="scrollEl"
              class="nb__content"
              :class="`nb__content--${layoutMode}`"
            >
              <!-- 画幅区：自然比例完整展示，不裁切不歪斜，点击看全屏原图 -->
              <div v-if="image" class="nb__media">
                <button
                  class="nb__photo-btn"
                  type="button"
                  aria-label="查看日记原图"
                  @click="emit('preview-image', diary.images, 0)"
                >
                  <img class="nb__photo-img" :src="image" :alt="title" />
                </button>
              </div>

              <!-- 阅读区：纸感留白，日期 + 文楷标题 + 正文 -->
              <div class="nb__body">
                <div class="nb__meta">
                  <span class="nb__date">{{ longDate }}</span>
                  <span class="nb__weekday">{{ weekday }}</span>
                  <span v-if="ago" class="nb__ago">{{ ago }}</span>
                </div>

                <h2 id="diary-nb-title" class="nb__title">{{ title }}</h2>

                <p v-if="body" class="nb__text">{{ body }}</p>
              </div>
            </article>
          </Transition>

          <!-- 底部导航条：44px 舒适热区 + 柔和进度计数 -->
          <footer class="nb__foot">
            <button
              class="nb__step"
              type="button"
              :disabled="!hasPrev"
              aria-label="前一篇"
              @click="go(-1)"
            >
              <AppIcon icon="material-symbols:chevron-left" class="nb__step-icon" />
              <span>前一篇</span>
            </button>

            <span v-if="total > 0" class="nb__counter" aria-live="polite">
              {{ index + 1 }} / {{ total }}
            </span>

            <button
              class="nb__step"
              type="button"
              :disabled="!hasNext"
              aria-label="后一篇"
              @click="go(1)"
            >
              <span>后一篇</span>
              <AppIcon icon="material-symbols:chevron-right" class="nb__step-icon" />
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { formatDateLong, formatRelativeTime, formatWeekday } from '@/utils/date'
import { diaryBody, diaryTitle } from '@/utils/diary'

const props = defineProps({
  diary: { type: Object, required: true },
  index: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  /** 被点那张照片的屏幕矩形：卡片从它附近轻抬展开（FLIP） */
  originRect: { type: Object, default: null },
  hasPrev: { type: Boolean, default: false },
  hasNext: { type: Boolean, default: false },
  /** 灯箱压在展开卡之上时挂起键盘，避免 ESC 两边同时响应 */
  suspended: { type: Boolean, default: false }
})

const emit = defineEmits(['close', 'prev', 'next', 'preview-image'])

// Teleport 守卫：SSR 与客户端首帧都不输出 teleport 标记，挂载后再挂
const isMounted = ref(false)
// 关闭由本组件自己走完离场过渡，结束后再通知父级卸载
const open = ref(true)

const cardEl = ref(null)
const scrollEl = ref(null)
const ready = ref(false)
const resting = ref(false)
const dir = ref(1)

const title = computed(() => diaryTitle(props.diary))
const body = computed(() => diaryBody(props.diary))
const image = computed(() => (props.diary.images && props.diary.images[0]) || '')
const longDate = computed(() => formatDateLong(props.diary.created_at))
const weekday = computed(() => formatWeekday(props.diary.created_at))
// 相对时间仅客户端计算，避免预渲染烘焙过期文本
const ago = computed(() => formatRelativeTime(props.diary.created_at))
const slideName = computed(() => (dir.value > 0 ? 'leaf-next' : 'leaf-prev'))

// 自适应构图：有图有字 → 双栏明信片；纯图/极短无正文 → 居中单图拍立得；纯文字 → 信笺卡
const layoutMode = computed(() => {
  if (!image.value) return 'text-only'
  if (!body.value) return 'photo-only'
  return 'split'
})

let bodyOverflow = ''
let swipeStart = null

function close() {
  open.value = false
}

function go(step) {
  if (step < 0 && !props.hasPrev) return
  if (step > 0 && !props.hasNext) return
  dir.value = step
  emit(step < 0 ? 'prev' : 'next')
}

function onKeydown(e) {
  if (props.suspended) return
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    go(1)
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    go(-1)
  }
}

// 手机端轻滑切篇（避开垂直滚动与非触摸指针）
function onPointerDown(e) {
  if (e.pointerType !== 'touch' || props.suspended) return
  swipeStart = { x: e.clientX, y: e.clientY }
}

function onPointerUp(e) {
  if (!swipeStart || e.pointerType !== 'touch' || props.suspended) {
    swipeStart = null
    return
  }
  const dx = e.clientX - swipeStart.x
  const dy = e.clientY - swipeStart.y
  swipeStart = null
  if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return
  go(dx < 0 ? 1 : -1)
}

function onPointerCancel() {
  swipeStart = null
}

watch(
  () => props.diary.id,
  () => {
    if (scrollEl.value) scrollEl.value.scrollTop = 0
  }
)

onMounted(async () => {
  isMounted.value = true
  bodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeydown)

  await nextTick()
  const el = cardEl.value
  const o = props.originRect
  const reduce =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (el && o && o.height > 0 && !reduce) {
    const r = el.getBoundingClientRect()
    const cx = o.left + o.width / 2
    const cy = o.top + o.height / 2
    // 轻抬起点：从被点照片中心微缩起跳（限幅 0.65–0.9，利落不拖沓）
    const scale = Math.min(Math.max((o.width * 1.05) / r.width, 0.65), 0.9)
    el.style.setProperty('--fly-x', `${(cx - (r.left + r.width / 2)) * 0.45}px`)
    el.style.setProperty('--fly-y', `${(cy - (r.top + r.height / 2)) * 0.45}px`)
    el.style.setProperty('--fly-s', String(scale))
    void el.offsetWidth
    ready.value = true
    await nextTick()
    void el.offsetWidth
    resting.value = true
  } else {
    ready.value = true
    resting.value = true
  }

  if (cardEl.value) cardEl.value.focus({ preventScroll: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = bodyOverflow
})
</script>

<style scoped>
/* 遮罩：温润林间暗幕（亮暗两态都柔和，不用死沉黑棕） */
.nb {
  position: fixed;
  inset: 0;
  /* 在音乐播放器(1100) 与 PostSplash(3000) 之间；灯箱压在它之上(2600) */
  z-index: 2200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(10, 26, 17, 0.56);
  -webkit-backdrop-filter: blur(12px) saturate(1.04);
  backdrop-filter: blur(12px) saturate(1.04);
}

:global(html[data-theme='dark'] .nb) {
  background: rgba(4, 12, 8, 0.72);
}

/* 卡片本体：跟随全站主题与圆角令牌（亮色瓷白纸面，暗色深墨绿毛玻璃） */
.nb__card {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(920px, 92vw);
  max-height: min(680px, 84vh);
  max-height: min(680px, 84dvh);
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--bg-card-strong);
  box-shadow: 0 32px 72px -28px rgba(4, 20, 11, 0.52), 0 4px 18px rgba(4, 20, 11, 0.12);
  visibility: hidden;
  outline: none;
  opacity: 0;
  transform: translate3d(var(--fly-x, 0px), var(--fly-y, 16px), 0) scale(var(--fly-s, 0.94));
}

:global(html[data-theme='dark'] .nb__card) {
  background: rgba(25, 36, 30, 0.96);
  border-color: rgba(225, 235, 228, 0.14);
  box-shadow: 0 36px 80px -28px rgba(0, 0, 0, 0.78), 0 4px 16px rgba(0, 0, 0, 0.28);
}

.nb__card.is-photo-only {
  width: min(560px, 92vw);
  max-height: min(760px, 88vh);
  max-height: min(760px, 88dvh);
}

.nb__card.is-text-only {
  width: min(620px, 92vw);
}

.nb__card.is-ready {
  visibility: visible;
  transition: transform 0.34s var(--ease-standard), opacity 0.26s ease;
}

.nb__card.is-rest {
  opacity: 1;
  transform: none;
}

/* 关闭按钮：收进卡片右上角内侧，视线直达且压在明暗照片上都清晰 */
.nb__close {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid rgba(var(--color-primary-rgb), 0.14);
  border-radius: 50%;
  background: rgba(252, 254, 249, 0.86);
  color: var(--color-heading);
  cursor: pointer;
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  transition: background 0.2s ease, transform 0.2s ease;
}

:global(html[data-theme='dark'] .nb__close) {
  border-color: rgba(225, 235, 228, 0.16);
  background: rgba(22, 33, 27, 0.82);
  color: #edf4ec;
}

.nb__close:hover {
  background: rgba(var(--color-primary-rgb), 0.14);
  transform: scale(1.04);
}

:global(html[data-theme='dark'] .nb__close:hover) {
  background: rgba(225, 235, 228, 0.18);
}

.nb__close:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.nb__close-icon {
  font-size: 19px;
}

/* ---------- 内容布局：三种自适应构图 ---------- */
.nb__content {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

/* 1. 双栏明信片（有图 + 有字） */
.nb__content--split {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(300px, 0.88fr);
  align-items: stretch;
}

/* 2. 纯图居中画册（有图无正文） */
.nb__content--photo-only {
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* 3. 纯文字信笺（无图） */
.nb__content--text-only {
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* ---------- 画幅区 ---------- */
.nb__media {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 0;
  padding: 20px;
  background: rgba(var(--color-primary-rgb), 0.055);
}

:global(html[data-theme='dark'] .nb__media) {
  background: rgba(8, 16, 12, 0.45);
}

.nb__content--photo-only .nb__media {
  padding: 22px 22px 12px;
  background: transparent;
}

.nb__photo-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: fit-content;
  max-width: 100%;
  max-height: 100%;
  margin-inline: auto;
  padding: 0;
  border: 0;
  background: none;
  cursor: zoom-in;
}

.nb__photo-btn:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
  border-radius: var(--radius-media);
}

.nb__photo-img {
  display: block;
  max-width: 100%;
  max-height: min(580px, calc(84vh - 96px));
  max-height: min(580px, calc(84dvh - 96px));
  border-radius: var(--radius-media);
  object-fit: contain;
  box-shadow: 0 12px 28px -14px rgba(10, 32, 18, 0.35);
  transition: transform 0.25s var(--ease-standard);
}

.nb__content--photo-only .nb__photo-img {
  max-height: min(580px, calc(88vh - 170px));
  max-height: min(580px, calc(88dvh - 170px));
}

.nb__photo-btn:hover .nb__photo-img {
  transform: scale(1.012);
}

/* ---------- 阅读区 ---------- */
.nb__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 36px 56px 26px 32px;
}

.nb__content--photo-only .nb__body {
  overflow: visible;
  padding: 10px 24px 20px;
}

.nb__content--text-only .nb__body {
  overflow: visible;
  padding: 40px 58px 28px 38px;
}

.nb__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  margin-bottom: 12px;
  font-family: var(--font-ui);
  font-size: 12.5px;
  color: var(--color-muted);
}

.nb__date {
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--color-primary-hover);
}

.nb__ago {
  margin-left: auto;
  font-size: 12px;
  opacity: 0.85;
}

.nb__content--photo-only .nb__meta {
  margin-bottom: 6px;
}

.nb__title {
  position: relative;
  margin: 0;
  padding-bottom: 14px;
  font-family: var(--font-kai);
  font-size: 22px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--color-heading);
  word-break: break-word;
}

.nb__content--photo-only .nb__title {
  padding-bottom: 0;
  font-size: 19px;
}

.nb__title::after {
  content: '';
  display: block;
  width: 36px;
  height: 1.5px;
  margin-top: 12px;
  border-radius: 999px;
  background: rgba(var(--color-gold-rgb), 0.72);
}

.nb__content--photo-only .nb__title::after {
  display: none;
}

.nb__text {
  margin: 0;
  font-family: var(--font-ui);
  font-size: 14.5px;
  line-height: 1.95;
  color: var(--color-text);
  white-space: pre-wrap;
  word-break: break-word;
}

/* ---------- 底部翻页栏：舒适 44px 热区 + 进度计数 ---------- */
.nb__foot {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  min-height: 52px;
  padding: 4px 12px;
  border-top: 1px solid var(--border-light);
  background: rgba(var(--color-primary-rgb), 0.03);
}

.nb__step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  font-family: var(--font-ui);
  font-size: 13px;
  color: var(--color-text);
  cursor: pointer;
  transition: color 0.2s ease, background 0.2s ease;
}

.nb__step:first-child {
  justify-self: start;
}

.nb__step:last-child {
  justify-self: end;
}

.nb__step:hover:not(:disabled) {
  color: var(--color-primary-hover);
  background: rgba(var(--color-primary-rgb), 0.08);
}

.nb__step:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

.nb__step:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.nb__step-icon {
  font-size: 19px;
}

.nb__counter {
  font-family: var(--font-ui);
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

/* 遮罩淡入淡出 */
.nb-enter-active,
.nb-leave-active {
  transition: opacity 0.24s ease;
}

.nb-enter-from,
.nb-leave-to {
  opacity: 0;
}

.nb-leave-active .nb__card {
  transition: transform 0.22s ease, opacity 0.22s ease;
  transform: translate3d(0, 8px, 0) scale(0.96);
  opacity: 0;
}

/* 切篇轻滑 */
.leaf-next-enter-active,
.leaf-next-leave-active,
.leaf-prev-enter-active,
.leaf-prev-leave-active {
  transition: opacity 0.18s ease, transform 0.22s var(--ease-standard);
}

.leaf-next-enter-from {
  opacity: 0;
  transform: translate3d(16px, 0, 0);
}

.leaf-next-leave-to {
  opacity: 0;
  transform: translate3d(-16px, 0, 0);
}

.leaf-prev-enter-from {
  opacity: 0;
  transform: translate3d(-16px, 0, 0);
}

.leaf-prev-leave-to {
  opacity: 0;
  transform: translate3d(16px, 0, 0);
}

/* ---------- 手机端：单列统一滚动，图片永不被底栏裁切 ---------- */
@media (max-width: 768px) {
  .nb {
    padding: 12px;
  }

  .nb__card,
  .nb__card.is-photo-only,
  .nb__card.is-text-only {
    width: 100%;
    max-width: 480px;
    max-height: 88vh;
    max-height: 88dvh;
  }

  .nb__content--split,
  .nb__content--photo-only,
  .nb__content--text-only {
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
  }

  .nb__content--split::-webkit-scrollbar,
  .nb__content--photo-only::-webkit-scrollbar,
  .nb__content--text-only::-webkit-scrollbar {
    display: none;
  }

  .nb__media,
  .nb__content--photo-only .nb__media {
    flex: 0 0 auto;
    padding: 14px 14px 6px;
    background: transparent;
  }

  .nb__photo-img,
  .nb__content--photo-only .nb__photo-img {
    width: auto;
    max-width: 100%;
    max-height: 54vh;
    max-height: 54dvh;
  }

  .nb__body,
  .nb__content--photo-only .nb__body,
  .nb__content--text-only .nb__body {
    flex: 0 0 auto;
    overflow: visible;
    padding: 12px 18px 20px;
  }

  .nb__content--text-only .nb__body {
    padding-top: 28px;
    padding-right: 48px;
  }

  .nb__meta {
    margin-bottom: 8px;
    font-size: 12px;
  }

  .nb__ago {
    margin-left: auto;
  }

  .nb__title {
    padding-bottom: 12px;
    font-size: 19px;
    line-height: 1.45;
  }

  .nb__title::after {
    margin-top: 10px;
  }

  .nb__text {
    font-size: 14px;
    line-height: 1.85;
  }

  .nb__close {
    top: 10px;
    right: 10px;
    width: 34px;
    height: 34px;
  }

  .nb__foot {
    padding: 2px 8px;
  }

  .nb__step {
    padding: 0 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nb__card,
  .nb__photo-img,
  .nb__close,
  .nb__step,
  .nb-enter-active,
  .nb-leave-active,
  .leaf-next-enter-active,
  .leaf-next-leave-active,
  .leaf-prev-enter-active,
  .leaf-prev-leave-active {
    transition: none !important;
  }

  .nb__photo-btn:hover .nb__photo-img,
  .nb__close:hover {
    transform: none;
  }
}
</style>
