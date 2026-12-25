<template>
  <button type="button" class="watch-card" @click="$emit('select', item)">
    <div class="watch-card__poster">
      <ProgressiveImage
        v-if="item.cover && !imgFailed"
        class="watch-card__media"
        :src="item.cover"
        :alt="item.title"
        loading="lazy"
        referrerpolicy="no-referrer"
        @error="imgFailed = true"
      />
      <CoverFallback v-else :text="firstChar" variant="tinted" class="watch-card__fallback" />

      <div class="watch-card__scrim" aria-hidden="true"></div>

      <span class="watch-card__status" :class="`is-${item.status}`">
        {{ statusLabel }}
      </span>

      <div class="watch-card__badges">
        <span v-if="item.score" class="watch-card__score">
          <AppIcon icon="material-symbols:star-rounded" class="watch-card__star" />
          {{ item.score.toFixed(1) }}
        </span>
        <span v-if="episodeBadge" class="watch-card__ep">{{ episodeBadge }}</span>
      </div>

      <div v-if="progressPercent !== null" class="watch-card__progress" aria-hidden="true">
        <span class="watch-card__progress-bar" :style="{ width: `${progressPercent}%` }"></span>
      </div>
    </div>

    <div class="watch-card__body">
      <h3 class="watch-card__title">{{ item.title }}</h3>
      <p class="watch-card__meta">
        <span>{{ item.typeName }}</span>
        <template v-if="metaExtra">
          <span class="watch-card__dot" aria-hidden="true">·</span>
          <span>{{ metaExtra }}</span>
        </template>
      </p>
    </div>
  </button>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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

defineEmits<{
  (e: 'select', item: WatchItem): void
}>()

const imgFailed = ref(false)
watch(
  () => props.item.cover,
  () => {
    imgFailed.value = false
  }
)

const firstChar = computed(() => props.item.title.trim().slice(0, 1) || '番')
const statusLabel = computed(() => STATUS_LABELS[props.item.status] || '想看')

const episodeBadge = computed(() => {
  if (props.item.indexShow) return props.item.indexShow
  if (props.item.totalEps) return props.item.isFinish ? `全${props.item.totalEps}话` : `共${props.item.totalEps}话`
  return ''
})

const progressPercent = computed<number | null>(() => {
  if (props.item.status !== 'doing') return null
  if (!props.item.progress || !props.item.totalEps || props.item.totalEps <= 0) return null
  return Math.min(100, Math.max(4, Math.round((props.item.progress / props.item.totalEps) * 100)))
})

const metaExtra = computed(() => {
  if (props.item.status === 'doing' && props.item.progress) {
    return props.item.totalEps ? `已看 ${props.item.progress}/${props.item.totalEps}` : `已看第 ${props.item.progress} 话`
  }
  return props.item.isFinish ? '已完结' : '连载中'
})
</script>

<style scoped>
.watch-card {
  display: flex;
  flex-direction: column;
  width: 100%;
  padding: 0;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg);
  box-shadow: var(--glass-shadow);
  overflow: hidden;
  text-align: left;
  cursor: pointer;
  color: inherit;
  font-family: var(--font-ui);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  transition: transform 0.28s var(--ease-standard), box-shadow 0.28s var(--ease-standard), border-color 0.28s ease;
}

.watch-card:hover {
  transform: translateY(-4px);
  border-color: rgba(var(--color-primary-rgb), 0.34);
  box-shadow: var(--glass-shadow-hover);
}

.watch-card:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.watch-card__poster {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  background: rgba(var(--color-primary-rgb), 0.08);
}

.watch-card__media {
  transition: transform 0.48s var(--ease-standard);
}

.watch-card:hover .watch-card__media {
  transform: scale(1.045);
}

.watch-card__fallback {
  width: 100%;
  height: 100%;
}

.watch-card__scrim {
  position: absolute;
  inset: auto 0 0;
  height: 44%;
  background: linear-gradient(to top, rgba(14, 24, 18, 0.72), transparent);
  pointer-events: none;
}

.watch-card__status {
  position: absolute;
  top: 9px;
  right: 9px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #fff;
  background: rgba(20, 32, 26, 0.62);
  border: 1px solid rgba(255, 255, 255, 0.2);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}

.watch-card__status.is-doing {
  background: rgba(32, 114, 62, 0.86);
  border-color: rgba(180, 240, 198, 0.35);
}

.watch-card__status.is-done {
  background: rgba(24, 38, 30, 0.68);
}

.watch-card__status.is-wish {
  background: rgba(154, 118, 46, 0.82);
  border-color: rgba(255, 232, 178, 0.35);
}

.watch-card__badges {
  position: absolute;
  inset: auto 9px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  pointer-events: none;
}

.watch-card__score,
.watch-card__ep {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
  color: #fff;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
}

.watch-card__score {
  color: #ffd982;
}

.watch-card__star {
  font-size: 13px;
}

.watch-card__ep {
  margin-left: auto;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.92);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.watch-card__progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(255, 255, 255, 0.25);
}

.watch-card__progress-bar {
  display: block;
  height: 100%;
  background: rgb(118, 224, 152);
}

.watch-card__body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 11px 12px 12px;
}

.watch-card__title {
  margin: 0;
  font-family: var(--font-kai);
  font-size: 14.5px;
  font-weight: 700;
  line-height: 1.38;
  color: var(--color-heading);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 2.76em;
}

.watch-card__meta {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--color-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.watch-card__dot {
  opacity: 0.55;
}

@media (max-width: 480px) {
  .watch-card__body {
    padding: 9px 10px 10px;
  }

  .watch-card__title {
    font-size: 13.5px;
  }

  .watch-card__meta {
    font-size: 11.5px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .watch-card,
  .watch-card__media {
    transition: none;
  }

  .watch-card:hover {
    transform: none;
  }

  .watch-card:hover .watch-card__media {
    transform: none;
  }
}
</style>
