<template>
  <!-- 守卫同 SharePanel：挂载后再 Teleport 到 body，避免水合 mismatch -->
  <Teleport v-if="isMounted" to="body">
    <Transition name="track-drawer" @after-leave="handleAfterLeave">
      <div v-if="open" class="td-overlay" @click="close">
        <aside
          class="td-panel"
          role="dialog"
          aria-modal="true"
          :aria-label="`${stationName} 歌单`"
          @click.stop
        >
          <header class="td-head">
            <div class="td-head__copy">
              <p class="td-head__eyebrow">PLAYLIST</p>
              <h2 class="td-head__title">{{ stationName }}</h2>
              <span class="td-head__count">共 {{ tracks.length }} 首</span>
            </div>
            <button
              type="button"
              class="td-close"
              aria-label="关闭歌单"
              @click="close"
            >
              <AppIcon icon="material-symbols:close" />
            </button>
          </header>

          <div class="td-tools">
            <div v-if="tracks.length > 8" class="td-search">
              <AppIcon icon="material-symbols:search" class="td-search__icon" />
              <input
                v-model="keyword"
                type="search"
                class="td-search__input"
                placeholder="搜索歌名或歌手…"
                aria-label="搜索歌单曲目"
              />
              <button
                v-if="keyword"
                type="button"
                class="td-search__clear"
                aria-label="清空搜索"
                @click="keyword = ''"
              >
                <AppIcon icon="material-symbols:close" />
              </button>
            </div>
            <div class="td-actions">
              <button
                type="button"
                class="td-chip"
                :class="{ 'is-on': shuffleMode }"
                :aria-pressed="shuffleMode"
                @click="musicStore.toggleShuffle()"
              >
                <AppIcon icon="material-symbols:shuffle" />
                <span>{{ shuffleMode ? '随机中' : '顺序' }}</span>
              </button>
              <button
                type="button"
                class="td-chip td-chip--accent"
                :disabled="tracks.length < 2"
                @click="onPlayRandom"
              >
                <AppIcon icon="material-symbols:play-arrow-rounded" />
                <span>随机一首</span>
              </button>
            </div>
          </div>

          <div ref="listEl" class="td-list" role="list">
            <p v-if="!filteredRows.length" class="td-empty">
              没有找到匹配的曲目
            </p>
            <button
              v-for="row in filteredRows"
              :key="`${row.index}-${row.track.id}`"
              type="button"
              role="listitem"
              class="td-row"
              :class="{
                'is-active': row.index === currentIndex,
                'is-playing': row.index === currentIndex && isPlaying,
                'is-disabled': row.track.unavailable
              }"
              :disabled="Boolean(row.track.unavailable)"
              :data-track-active="row.index === currentIndex ? '1' : undefined"
              @click="onSelect(row.index)"
            >
              <span class="td-row__num" aria-hidden="true">
                <span v-if="row.index === currentIndex && isPlaying" class="td-eq">
                  <i></i><i></i><i></i>
                </span>
                <template v-else>{{ String(row.index + 1).padStart(2, '0') }}</template>
              </span>

              <span class="td-row__art" aria-hidden="true">
                <img
                  v-if="row.track.cover"
                  :src="row.track.cover"
                  alt=""
                  width="40"
                  height="40"
                  loading="lazy"
                  decoding="async"
                />
              </span>

              <span class="td-row__meta">
                <span class="td-row__title">{{ row.track.title }}</span>
                <span class="td-row__artist">
                  {{ row.track.unavailable ? '暂不可播 · ' : '' }}{{ row.track.artist }}
                </span>
              </span>

              <span class="td-row__dur">
                {{ formatDuration(row.track.durationMs) }}
              </span>
            </button>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useMusicStore } from '@/stores/music'

defineProps<{
  stationName: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const musicStore = useMusicStore()

const isMounted = ref(false)
// 初值 false：挂载后下一帧再置 true，确保 <Transition> 完整播放进场滑入动画
const open = ref(false)
const keyword = ref('')
const listEl = ref<HTMLElement | null>(null)

const tracks = computed(() => musicStore.playlist)
const currentIndex = computed(() => musicStore.currentIndex)
const isPlaying = computed(() => musicStore.isPlaying)
const shuffleMode = computed(() => musicStore.shuffleMode)

const filteredRows = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return tracks.value
    .map((track, index) => ({ track, index }))
    .filter(({ track }) => {
      if (!q) return true
      return (
        track.title.toLowerCase().includes(q) ||
        track.artist.toLowerCase().includes(q)
      )
    })
})

function formatDuration(ms?: number) {
  if (!ms || ms <= 0) return ''
  return musicStore.formatTime(ms / 1000)
}

function onSelect(index: number) {
  if (index === musicStore.currentIndex) {
    musicStore.togglePlay()
    return
  }
  musicStore.playAt(index)
}

function onPlayRandom() {
  musicStore.playRandom()
  nextTick(() => {
    window.requestAnimationFrame(scrollActiveIntoCenter)
  })
}

// ---- body 滚动锁（与 SharePanel 同款：唯一幂等释放函数）----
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
  if (!open.value) return
  open.value = false
  restoreBodyOverflow()
}

function handleAfterLeave() {
  restoreBodyOverflow()
  emit('close')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') close()
}

function scrollActiveIntoCenter() {
  const list = listEl.value
  const active = list?.querySelector('[data-track-active="1"]') as HTMLElement | null
  if (!list || !active) return
  const listRect = list.getBoundingClientRect()
  const activeRect = active.getBoundingClientRect()
  const offset = activeRect.top - listRect.top + list.scrollTop
  list.scrollTop = Math.max(0, offset - list.clientHeight * 0.36)
}

onMounted(() => {
  isMounted.value = true
  lockBodyScroll()
  window.addEventListener('keydown', onKeydown)
  nextTick(() => {
    window.requestAnimationFrame(() => {
      open.value = true
      nextTick(() => {
        window.requestAnimationFrame(scrollActiveIntoCenter)
      })
    })
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  restoreBodyOverflow()
})
</script>

<style scoped>
.td-overlay {
  position: fixed;
  inset: 0;
  z-index: 2200;
  display: flex;
  justify-content: flex-end;
  background: rgba(2, 10, 6, 0.56);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
}

.td-panel {
  width: min(410px, 92vw);
  height: 100%;
  display: flex;
  flex-direction: column;
  border-left: 1px solid rgba(206, 232, 198, 0.14);
  background: rgba(11, 24, 17, 0.9);
  -webkit-backdrop-filter: blur(26px) saturate(1.18);
  backdrop-filter: blur(26px) saturate(1.18);
  box-shadow: -24px 0 60px -24px rgba(0, 0, 0, 0.68);
  color: var(--radio-ink, #eef6ea);
}

.td-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 20px 18px 14px 20px;
  border-bottom: 1px solid rgba(206, 232, 198, 0.1);
}

.td-head__copy {
  min-width: 0;
}

.td-head__eyebrow {
  margin: 0;
  font-family: var(--font-ui);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.24em;
  color: var(--radio-accent, #a9dd97);
  opacity: 0.86;
}

.td-head__title {
  margin: 4px 0 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-kai);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.3;
  color: #f4fbf3;
}

.td-head__count {
  font-family: var(--font-ui);
  font-size: 12px;
  color: var(--radio-muted, #a4b8a9);
}

.td-close {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid rgba(206, 232, 198, 0.14);
  border-radius: 50%;
  background: rgba(233, 242, 229, 0.06);
  color: rgba(238, 246, 234, 0.88);
  font-size: 18px;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.td-close:hover {
  border-color: rgba(169, 221, 151, 0.42);
  background: rgba(169, 221, 151, 0.14);
  color: #fff;
}

.td-tools {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px 8px;
  border-bottom: 1px solid rgba(206, 232, 198, 0.08);
}

.td-search {
  position: relative;
  display: flex;
  align-items: center;
  margin: 0;
  padding: 0 10px 0 34px;
  height: 36px;
  border: 1px solid rgba(206, 232, 198, 0.14);
  border-radius: 999px;
  background: rgba(233, 242, 229, 0.06);
}

.td-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.td-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid rgba(206, 232, 198, 0.14);
  border-radius: 999px;
  background: rgba(233, 242, 229, 0.05);
  color: rgba(238, 246, 234, 0.82);
  font-family: var(--font-ui);
  font-size: 12px;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.td-chip:hover:not(:disabled) {
  border-color: rgba(169, 221, 151, 0.36);
  background: rgba(169, 221, 151, 0.12);
  color: #fff;
}

.td-chip.is-on {
  border-color: rgba(169, 221, 151, 0.56);
  background: rgba(169, 221, 151, 0.18);
  color: var(--radio-accent, #a9dd97);
}

.td-chip--accent {
  border-color: rgba(169, 221, 151, 0.28);
  color: var(--radio-accent, #a9dd97);
}

.td-chip:disabled {
  opacity: 0.4;
  cursor: default;
}

.td-chip :deep(svg) {
  font-size: 15px;
}

.td-search:focus-within {
  border-color: rgba(169, 221, 151, 0.48);
  background: rgba(233, 242, 229, 0.09);
}

.td-search__icon {
  position: absolute;
  left: 11px;
  font-size: 16px;
  color: var(--radio-muted, #a4b8a9);
  pointer-events: none;
}

.td-search__input {
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: #eef6ea;
  font-family: var(--font-ui);
  font-size: 13px;
}

.td-search__input::placeholder {
  color: rgba(164, 184, 169, 0.72);
}

.td-search__input::-webkit-search-cancel-button {
  display: none;
}

.td-search__clear {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--radio-muted, #a4b8a9);
  cursor: pointer;
}

.td-search__clear:hover {
  color: #fff;
}

.td-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px 10px calc(22px + env(safe-area-inset-bottom, 0px));
  scrollbar-width: thin;
  scrollbar-color: rgba(169, 221, 151, 0.24) transparent;
}

.td-list::-webkit-scrollbar {
  width: 4px;
}

.td-list::-webkit-scrollbar-track {
  background: transparent;
}

.td-list::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(169, 221, 151, 0.24);
}

.td-empty {
  margin: 40px 0;
  text-align: center;
  font-size: 13px;
  color: var(--radio-muted, #a4b8a9);
}

.td-row {
  width: 100%;
  display: grid;
  grid-template-columns: 28px 40px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}

.td-row:hover:not(:disabled) {
  background: rgba(233, 242, 229, 0.08);
}

.td-row.is-active {
  background: rgba(169, 221, 151, 0.14);
}

.td-row.is-disabled {
  opacity: 0.45;
  cursor: default;
}

.td-row__num {
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--radio-muted, #a4b8a9);
}

.td-row.is-active .td-row__num {
  color: var(--radio-accent, #a9dd97);
}

.td-eq {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
}

.td-eq i {
  width: 2.5px;
  height: 5px;
  border-radius: 999px;
  background: var(--radio-accent, #a9dd97);
  animation: td-eq-bounce 0.85s ease-in-out infinite alternate;
}

.td-eq i:nth-child(2) {
  height: 11px;
  animation-delay: -0.25s;
}

.td-eq i:nth-child(3) {
  height: 7px;
  animation-delay: -0.5s;
}

@keyframes td-eq-bounce {
  from {
    transform: scaleY(0.35);
  }
  to {
    transform: scaleY(1);
  }
}

.td-row__art {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  overflow: hidden;
  background: rgba(233, 242, 229, 0.08);
}

.td-row__art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.td-row__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.td-row__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-ui);
  font-size: 13.5px;
  font-weight: 500;
  color: #eef6ea;
}

.td-row.is-active .td-row__title {
  color: var(--radio-accent, #a9dd97);
  font-weight: 600;
}

.td-row__artist {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--radio-muted, #a4b8a9);
}

.td-row__dur {
  font-family: var(--font-ui);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: rgba(164, 184, 169, 0.8);
}

/* 抽屉进退场动画 */
.track-drawer-enter-active {
  transition: opacity 0.28s ease;
}

.track-drawer-leave-active {
  transition: opacity 0.22s ease;
}

.track-drawer-enter-active .td-panel {
  transition: transform 0.36s cubic-bezier(0.16, 1, 0.3, 1);
  will-change: transform;
}

.track-drawer-leave-active .td-panel {
  transition: transform 0.24s cubic-bezier(0.4, 0, 1, 1);
  will-change: transform;
}

.track-drawer-enter-from,
.track-drawer-leave-to {
  opacity: 0;
}

.track-drawer-enter-from .td-panel,
.track-drawer-leave-to .td-panel {
  transform: translateX(100%);
}

@media (max-width: 640px) {
  .td-overlay {
    align-items: flex-end;
    justify-content: stretch;
  }

  .td-panel {
    width: 100%;
    height: 76svh;
    border-left: 0;
    border-top: 1px solid rgba(206, 232, 198, 0.16);
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -20px 56px -20px rgba(0, 0, 0, 0.72);
  }

  .track-drawer-enter-from .td-panel,
  .track-drawer-leave-to .td-panel {
    transform: translateY(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .track-drawer-enter-active,
  .track-drawer-leave-active,
  .track-drawer-enter-active .td-panel,
  .track-drawer-leave-active .td-panel,
  .td-eq i {
    transition: none;
    animation: none;
  }
}
</style>
