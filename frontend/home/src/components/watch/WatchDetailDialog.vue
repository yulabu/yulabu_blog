<template>
  <Teleport v-if="isMounted" to="body">
    <Transition name="watch-pop" @after-leave="handleAfterLeave">
      <div v-if="open" class="watch-overlay" @click="close">
        <div
          class="watch-dialog"
          role="dialog"
          aria-modal="true"
          :aria-label="item.title"
          @click.stop
        >
          <button
            type="button"
            class="watch-dialog__close"
            aria-label="关闭详情"
            @click="close"
          >
            <AppIcon icon="material-symbols:close" />
          </button>

          <div class="watch-dialog__cover">
            <ProgressiveImage
              v-if="item.cover && !imgFailed"
              :src="item.cover"
              :alt="item.title"
              loading="eager"
              referrerpolicy="no-referrer"
              @error="imgFailed = true"
            />
            <CoverFallback v-else :text="firstChar" variant="tinted" class="watch-dialog__fallback" />
          </div>

          <div class="watch-dialog__content">
            <div class="watch-dialog__head">
              <span class="watch-dialog__status" :class="`is-${item.status}`">
                {{ statusLabel }}
              </span>
              <span class="watch-dialog__type">{{ item.typeName }}</span>
              <span v-if="item.score" class="watch-dialog__score">
                <AppIcon icon="material-symbols:star-rounded" class="watch-dialog__star" />
                {{ item.score.toFixed(1) }}
              </span>
            </div>

            <h2 class="watch-dialog__title">{{ item.title }}</h2>

            <div class="watch-dialog__facts">
              <span v-if="episodeText" class="watch-dialog__fact">
                <AppIcon icon="material-symbols:tv" />
                {{ episodeText }}
              </span>
              <span v-if="item.progressText" class="watch-dialog__fact">
                <AppIcon icon="material-symbols:play-arrow-rounded" />
                {{ item.progressText }}
              </span>
              <span class="watch-dialog__fact">
                <AppIcon icon="material-symbols:schedule-outline" />
                {{ item.isFinish ? '已完结' : '连载中' }}
              </span>
            </div>

            <div v-if="item.styles.length" class="watch-dialog__styles">
              <span v-for="style in item.styles" :key="style" class="watch-dialog__chip">
                {{ style }}
              </span>
            </div>

            <div class="watch-dialog__synopsis">
              {{ item.synopsis || '暂无简介。' }}
            </div>

            <div class="watch-dialog__actions">
              <a
                class="watch-dialog__link"
                :href="item.externalUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                <AppIcon icon="material-symbols:arrow-outward-rounded" />
                前往 B 站查看
              </a>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { WatchItem } from '@/api/watch'
import AppIcon from '@/components/ui/AppIcon.vue'
import CoverFallback from '@/components/ui/CoverFallback.vue'
import ProgressiveImage from '@/components/ui/ProgressiveImage.vue'

const STATUS_LABELS: Record<WatchItem['status'], string> = {
  doing: '在看',
  done: '看过',
  wish: '想看'
}

const props = defineProps<{
  item: WatchItem
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const isMounted = ref(false)
const open = ref(true)
const imgFailed = ref(false)

watch(
  () => props.item.cover,
  () => {
    imgFailed.value = false
  }
)

const firstChar = computed(() => props.item.title.trim().slice(0, 1) || '番')
const statusLabel = computed(() => STATUS_LABELS[props.item.status] || '想看')
const episodeText = computed(() => {
  if (props.item.indexShow) return props.item.indexShow
  if (props.item.totalEps) return props.item.isFinish ? `全${props.item.totalEps}话` : `共${props.item.totalEps}话`
  return ''
})

// 与 SharePanel 同款幂等 body 滚动锁：所有关闭路径统一走 restoreBodyOverflow
let locked = false
let savedOverflow = ''

function lockBodyScroll() {
  if (locked) return
  savedOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  locked = true
}

function restoreBodyOverflow() {
  if (!locked) return
  document.body.style.overflow = savedOverflow
  locked = false
}

function close() {
  restoreBodyOverflow()
  open.value = false
}

function handleAfterLeave() {
  restoreBodyOverflow()
  emit('close')
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}

onMounted(() => {
  isMounted.value = true
  lockBodyScroll()
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  restoreBodyOverflow()
})
</script>

<style scoped>
.watch-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(10, 18, 14, 0.62);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}

.watch-dialog {
  position: relative;
  display: grid;
  grid-template-columns: 230px minmax(0, 1fr);
  gap: 24px;
  width: min(740px, 100%);
  max-height: min(86vh, 640px);
  padding: 24px;
  border: 1px solid var(--glass-border);
  border-radius: calc(var(--radius-card) + 2px);
  background: var(--glass-bg-strong);
  box-shadow: 0 28px 64px -20px rgba(0, 0, 0, 0.55);
  overflow: hidden;
  font-family: var(--font-ui);
}

.watch-dialog__close {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--border-light);
  border-radius: 50%;
  background: var(--bg-card);
  color: var(--color-muted);
  font-size: 18px;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}

.watch-dialog__close:hover {
  color: var(--color-heading);
  border-color: rgba(var(--color-primary-rgb), 0.35);
  background: rgba(var(--color-primary-rgb), 0.08);
}

.watch-dialog__cover {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 3;
  align-self: start;
  border-radius: var(--radius-media);
  overflow: hidden;
  background: rgba(var(--color-primary-rgb), 0.08);
  box-shadow: 0 14px 30px -18px rgba(0, 0, 0, 0.5);
}

.watch-dialog__fallback {
  width: 100%;
  height: 100%;
}

.watch-dialog__content {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-height: calc(min(86vh, 640px) - 48px);
  overflow-y: auto;
  padding-right: 6px;
}

.watch-dialog__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-right: 36px;
}

.watch-dialog__status {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: rgba(var(--color-primary-rgb), 0.9);
}

.watch-dialog__status.is-wish {
  background: rgba(154, 118, 46, 0.9);
}

.watch-dialog__status.is-done {
  background: rgba(54, 72, 62, 0.9);
}

.watch-dialog__type {
  font-size: 12.5px;
  color: var(--color-muted);
}

.watch-dialog__score {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-gold);
}

.watch-dialog__star {
  font-size: 15px;
}

.watch-dialog__title {
  margin: 12px 0 0;
  font-family: var(--font-kai);
  font-size: 24px;
  line-height: 1.32;
  color: var(--color-heading);
}

.watch-dialog__facts {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  font-size: 13px;
  color: var(--color-muted);
}

.watch-dialog__fact {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.watch-dialog__styles {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.watch-dialog__chip {
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-light);
  background: rgba(var(--color-primary-rgb), 0.06);
  color: var(--color-text);
  font-size: 12px;
}

.watch-dialog__synopsis {
  margin-top: 16px;
  flex: 1;
  font-size: 14px;
  line-height: 1.78;
  color: var(--color-text);
  white-space: pre-wrap;
}

.watch-dialog__actions {
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid var(--border-light);
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.watch-dialog__link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 18px;
  border-radius: 999px;
  background: var(--color-primary);
  color: #fff;
  font-size: 13.5px;
  font-weight: 600;
  text-decoration: none;
  transition: background 0.2s ease, transform 0.2s ease;
}

[data-theme='dark'] .watch-dialog__link {
  color: var(--bg-page);
}

.watch-dialog__link:hover {
  background: var(--color-primary-hover);
  transform: translateY(-1px);
}

.watch-pop-enter-active,
.watch-pop-leave-active {
  transition: opacity 0.24s ease;
}

.watch-pop-enter-active .watch-dialog,
.watch-pop-leave-active .watch-dialog {
  transition: transform 0.24s var(--ease-standard), opacity 0.24s ease;
}

.watch-pop-enter-from,
.watch-pop-leave-to {
  opacity: 0;
}

.watch-pop-enter-from .watch-dialog,
.watch-pop-leave-to .watch-dialog {
  transform: translateY(10px) scale(0.97);
  opacity: 0;
}

@media (max-width: 640px) {
  .watch-dialog {
    grid-template-columns: 1fr;
    gap: 16px;
    padding: 18px;
    max-height: 88vh;
    overflow-y: auto;
  }

  .watch-dialog__cover {
    width: 148px;
    margin: 0 auto;
  }

  .watch-dialog__content {
    max-height: none;
    overflow-y: visible;
    padding-right: 0;
  }

  .watch-dialog__head {
    padding-right: 0;
    justify-content: center;
  }

  .watch-dialog__title {
    font-size: 20px;
    text-align: center;
  }

  .watch-dialog__facts,
  .watch-dialog__styles {
    justify-content: center;
  }

  .watch-dialog__actions {
    justify-content: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .watch-pop-enter-active,
  .watch-pop-leave-active,
  .watch-pop-enter-active .watch-dialog,
  .watch-pop-leave-active .watch-dialog,
  .watch-dialog__link,
  .watch-dialog__close {
    transition: none;
  }
}
</style>
