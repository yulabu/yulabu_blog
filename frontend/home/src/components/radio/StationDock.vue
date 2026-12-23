<template>
  <!--
    电台页底部的「节目单」dock：横向列出公开歌单，点一台就切台。
    桌面是一条横贯页底的带子；手机固定在底部、标题收成一行（20 个台横滑）。
    滚动到当前台由 activeId 变化触发（平滑滚动，减少动效时用 auto）。
  -->
  <div class="station-dock" :class="{ 'is-paused': paused }" aria-label="节目单">
    <div class="dock-label">
      <p class="dock-label__title">
        <b>节目单</b>
        <em>Stations</em>
        <span class="dock-label__count">{{ stations.length }}</span>
      </p>
      <p class="dock-label__meta" :class="{ 'is-alert': !!error || !stations.length }">
        <template v-if="error">
          {{ error }}
          <button type="button" class="dock-retry" @click="emit('retry')">重试</button>
        </template>
        <template v-else-if="stations.length">
          {{ stations.length }} 个公开歌单 <span>·</span> 点任意一台
        </template>
        <template v-else>暂无公开歌单</template>
      </p>
    </div>

    <div ref="scrollRef" class="dock-scroll">
      <button
        v-for="station in stations"
        :key="station.id"
        type="button"
        class="station-chip"
        :class="{ 'is-active': station.id === activeId }"
        :aria-pressed="station.id === activeId"
        :disabled="tuningId !== null"
        @click="emit('tune', station)"
      >
        <img
          v-if="station.cover"
          class="station-chip__cover"
          :src="station.cover"
          alt=""
          loading="lazy"
          decoding="async"
        >
        <span v-else class="station-chip__cover station-chip__cover--empty" aria-hidden="true">
          {{ station.name.slice(0, 1) }}
        </span>
        <span class="station-chip__copy">
          <span class="station-chip__name">{{ station.name }}</span>
          <span class="station-chip__meta">
            {{ station.trackCount }} 首<template v-if="station.id === defaultId"> · 默认</template>
          </span>
        </span>
        <span v-if="tuningId === station.id" class="station-chip__spinner" aria-hidden="true"></span>
        <span v-else class="chip-eq" aria-hidden="true"><i></i><i></i><i></i></span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'

const props = defineProps({
  /** 电台目录（RadioView 烘焙 + 静默对账后的列表） */
  stations: { type: Array, default: () => [] },
  /** 当前台（默认台也算）；null = 目录未就绪 */
  activeId: { type: Number, default: null },
  /** 配置的默认台 id（blog），用于「· 默认」标记 */
  defaultId: { type: Number, default: null },
  /** 正在切换的台 id；非空时整排禁用，对应 chip 显示转圈 */
  tuningId: { type: Number, default: null },
  /** 播放器暂停时冻结当前台的跳动柱 */
  paused: { type: Boolean, default: false },
  /** 目录取数失败时的说明；非空时显示「重试」 */
  error: { type: String, default: '' }
})

const emit = defineEmits(['tune', 'retry'])

const scrollRef = ref(null)

// 当前台可能在很长的一条横滑里（第 11 台）；切台/软导航回来自动把它滚到中间
function scrollToActive() {
  const scroller = scrollRef.value
  if (!scroller || typeof window === 'undefined') return
  const chip = scroller.querySelector('.station-chip.is-active')
  if (!chip) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  scroller.scrollTo({
    left: chip.offsetLeft - scroller.clientWidth / 2 + chip.clientWidth / 2,
    behavior: reduce ? 'auto' : 'smooth'
  })
}

watch(
  () => props.activeId,
  () => {
    void nextTick(scrollToActive)
  }
)

onMounted(() => {
  void nextTick(scrollToActive)
})
</script>

<style scoped>
.station-dock {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 24px;
  width: min(1160px, calc(100% - 48px));
  height: 92px;
  padding: 0 22px;
  border: 1px solid var(--radio-dock-border, rgba(233, 242, 229, .12));
  border-radius: var(--radius-card);
  background: var(--radio-dock-bg, rgba(8, 20, 15, .64));
  box-shadow: var(--radio-dock-shadow, 0 18px 44px -22px rgba(0, 0, 0, .5));
  backdrop-filter: blur(22px) saturate(1.08);
  -webkit-backdrop-filter: blur(22px) saturate(1.08);
}

.dock-label { flex: 0 0 160px; }

.dock-label__title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
}

.dock-label__title b {
  color: var(--radio-ink, #eef6ea);
  font-size: 14.5px;
  font-weight: 700;
  letter-spacing: .06em;
}

.dock-label__title em {
  color: var(--radio-muted, #a4b8a9);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 11.5px;
  font-style: italic;
  font-weight: 600;
}

.dock-label__count { display: none; }

.dock-label__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 0 0;
  color: var(--radio-muted, #a4b8a9);
  font-size: 10.5px;
  letter-spacing: .02em;
  white-space: nowrap;
}

.dock-label__meta span {
  margin: 0 2px;
  color: var(--radio-faint, #7d9286);
}

.dock-retry {
  padding: 0;
  border: 0;
  background: none;
  color: var(--radio-accent, #a9dd97);
  font-family: var(--font-kai);
  font-size: 10.5px;
  text-decoration: underline;
  cursor: pointer;
}

.dock-scroll {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  min-width: 0;
  padding: 4px 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.dock-scroll::-webkit-scrollbar { display: none; }

.station-chip {
  display: flex;
  flex: 1 0 auto;
  max-width: 240px;
  align-items: center;
  gap: 10px;
  height: 56px;
  padding: 0 14px 0 7px;
  border: 1px solid transparent;
  border-radius: var(--radius-media);
  background: transparent;
  color: var(--radio-soft, #d3e0d6);
  font-family: var(--font-kai);
  text-align: left;
  cursor: pointer;
  transition: background .2s, border-color .2s, color .2s;
}

.station-chip:hover:not(:disabled) {
  background: var(--radio-hover-bg, rgba(233, 242, 229, .05));
  color: var(--radio-ink, #fff);
}

.station-chip:disabled { cursor: default; }

.station-chip.is-active {
  border-color: var(--radio-accent-border, rgba(169, 221, 151, .38));
  background: var(--radio-accent-soft, rgba(169, 221, 151, .1));
  color: var(--radio-ink, #f4faf0);
}

.station-chip__cover {
  display: block;
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  border-radius: var(--radius-control);
  object-fit: cover;
  box-shadow: 0 3px 9px rgba(0, 0, 0, .2);
}

.station-chip__cover--empty {
  display: grid;
  place-items: center;
  color: var(--radio-accent, #a9dd97);
  font-size: 15px;
  background: rgba(233, 242, 229, .08);
}

.station-chip__copy {
  display: block;
  max-width: 150px;
  min-width: 0;
}

.station-chip__name {
  display: block;
  overflow: hidden;
  font-size: 13px;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.station-chip.is-active .station-chip__name { font-weight: 700; }

.station-chip__meta {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: var(--radio-muted, #a4b8a9);
  font-size: 10px;
  line-height: 1;
  letter-spacing: .02em;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.chip-eq {
  display: none;
  align-items: flex-end;
  gap: 1.5px;
  height: 9px;
}

.station-chip.is-active .chip-eq { display: flex; }

.chip-eq i {
  width: 1.5px;
  border-radius: 1px;
  background: var(--radio-accent, #a9dd97);
  animation: dock-eq 1.1s ease-in-out infinite;
}

.chip-eq i:nth-child(1) { height: 4px; animation-delay: -.15s; }
.chip-eq i:nth-child(2) { height: 9px; animation-delay: -.5s; }
.chip-eq i:nth-child(3) { height: 6px; animation-delay: -.3s; }

@keyframes dock-eq {
  0%, 100% { transform: scaleY(.42); opacity: .55; }
  50% { transform: scaleY(1); opacity: 1; }
}

.station-dock.is-paused .chip-eq i {
  animation-play-state: paused;
}

.station-chip__spinner {
  flex: 0 0 auto;
  width: 13px;
  height: 13px;
  border: 1.5px solid rgba(233, 242, 229, .25);
  border-top-color: var(--radio-accent, #a9dd97);
  border-radius: 50%;
  animation: dock-spin .7s linear infinite;
}

@keyframes dock-spin {
  to { transform: rotate(360deg); }
}

/* ===== 手机：固定在底部，标题收成一行，台横滑 ===== */
@media (max-width: 768px) {
  .station-dock {
    bottom: 0;
    left: 0;
    right: 0;
    transform: none;
    width: 100%;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    height: 112px;
    padding: 8px 0 0;
    border-radius: var(--radius-card) var(--radius-card) 0 0;
    border-left: 0;
    border-right: 0;
    border-bottom: 0;
  }

  .dock-label {
    flex: 0 0 auto;
    padding: 0 16px;
  }

  .dock-label__title { align-items: center; }
  .dock-label__title b { font-size: 12px; }
  .dock-label__title em { font-size: 10.5px; }

  .dock-label__count {
    display: block;
    margin-left: auto;
    color: var(--radio-muted, #a4b8a9);
    font-family: 'Cormorant Garamond', Georgia, serif;
    font-size: 11.5px;
    font-weight: 600;
  }

  .dock-label__meta { display: none; }
  .dock-label__meta.is-alert { display: flex; margin-top: 2px; }

  .dock-scroll {
    gap: 4px;
    padding: 0 16px 8px;
    -webkit-mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 40px), transparent);
    mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 40px), transparent);
  }

  .station-chip {
    height: 48px;
    padding: 0 10px 0 6px;
    gap: 8px;
  }

  .station-chip__cover { width: 34px; height: 34px; }
  .station-chip__copy { max-width: 108px; }
  .station-chip__name { font-size: 12px; }
  .station-chip__meta { margin-top: 3px; font-size: 9px; }
}

@media (prefers-reduced-motion: reduce) {
  .chip-eq i, .station-chip__spinner { animation: none; }
}
</style>
