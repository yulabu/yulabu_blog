<template>
  <!-- 音乐播放器（Layout 常驻 persist 岛）：桌面由右侧快捷栏音乐按钮开合；
       窄屏（<1180）保留底部迷你条，点开面板。电台页由页面自己的播放器接管时隐藏。 -->
  <div
    class="music-player"
    :class="{ 'is-open': uiStore.musicPanelOpen, hidden: playerOwned }"
  >
    <!-- 展开态：完整面板（浮窗形态） -->
    <div class="panel-wrapper" v-show="uiStore.musicPanelOpen">
      <!-- 装饰图只在真正展开时渲染（v-if 让隐藏态根本不发请求） -->
      <img v-if="uiStore.musicPanelOpen" class="nahida-deco" :src="nahidaDeco" alt="" loading="lazy" />
      <PlayerPanel @collapse="uiStore.closeMusicPanel()" />
    </div>

    <!-- 窄屏迷你条 -->
    <div
      v-show="!uiStore.musicPanelOpen"
      class="mini-bar"
      role="button"
      tabindex="0"
      aria-label="打开音乐面板"
      @click="uiStore.musicPanelOpen = true"
      @keydown.enter.prevent="uiStore.musicPanelOpen = true"
    >
      <div class="mini-art">
        <img :src="musicStore.currentTrack.cover" alt="封面">
        <span v-if="musicStore.isPlaying" class="mini-playing-dot"></span>
      </div>
      <span class="mini-title">{{ musicStore.currentTrack.title }}</span>
      <button
        class="icon-btn mini-play-btn"
        :class="{ loading: isLoading }"
        :aria-label="musicStore.isPlaying ? '暂停' : '播放'"
        @click.stop="musicStore.togglePlay"
      >
        <AppIcon
          v-if="!isLoading"
          :icon="musicStore.isPlaying ? 'material-symbols:pause-rounded' : 'material-symbols:play-arrow-rounded'"
        />
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, watch, onMounted, onUnmounted, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import PlayerPanel from '@/components/common/PlayerPanel.vue'
import { useMusicStore } from '@/stores/music'
import { useUiStore } from '@/stores/ui'
import nahidaDecoMeta from '@/assets/img/nahida_music.webp'

// Astro 下图片导入是 ImageMetadata 对象，用作 URL 必须取 .src
const nahidaDeco = nahidaDecoMeta.src

const musicStore = useMusicStore()
const uiStore = useUiStore()

// 是否由页面自己的播放器接管：看真实 DOM 的 [data-page-player]（电台页）。
// 元素不存在或不可见都落到「不接管」。
const playerOwned = ref(false)

function isRendered(el) {
  if (!el) return false
  if (typeof el.checkVisibility === 'function') return el.checkVisibility()
  return el.getClientRects().length > 0
}

function refreshPlayerOwned() {
  playerOwned.value = Array.from(document.querySelectorAll('[data-page-player]')).some(isRendered)
}

let resizeTimer = 0
function scheduleRefreshPlayerOwned() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(refreshPlayerOwned, 100)
}

watch(playerOwned, (owns) => {
  if (owns) uiStore.closeMusicPanel()
})

// 取歌单中（播放键转圈用）
const isLoading = computed(() => musicStore.playlistState === 'loading')

// 歌单取数时机 =「面板被打开」或「按下播放」（store 内幂等单飞，只会请求一次）
watch(
  () => uiStore.musicPanelOpen,
  (open) => {
    if (open) void musicStore.loadPlaylists()
  }
)

function onRouteSwap() {
  // 换页后收起面板，音频继续在后台播放；电台页仍由页面播放器接管
  uiStore.closeMusicPanel()
  refreshPlayerOwned()
}

onMounted(() => {
  refreshPlayerOwned()
  document.addEventListener('astro:after-swap', onRouteSwap)
  document.addEventListener('astro:page-load', refreshPlayerOwned)
  window.addEventListener('resize', scheduleRefreshPlayerOwned, { passive: true })
})

onUnmounted(() => {
  clearTimeout(resizeTimer)
  document.removeEventListener('astro:after-swap', onRouteSwap)
  document.removeEventListener('astro:page-load', refreshPlayerOwned)
  window.removeEventListener('resize', scheduleRefreshPlayerOwned)
})
</script>

<style scoped>
.music-player {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 1100;
  transition: width 0.35s cubic-bezier(0.4, 0, 0.2, 1),
              height 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

.music-player.is-open {
  width: 300px;
}

/* 页面自有播放器接管（电台）时隐藏 */
.music-player.hidden {
  display: none;
}

/* ===== 纳西妲装饰 ===== */
.panel-wrapper {
  position: relative;
  overflow: visible;
}

.nahida-deco {
  position: absolute;
  bottom: 100%;
  left: 25%;
  transform: translateX(-50%);
  width: 55%;
  max-width: 150px;
  margin-bottom: -102px;
  z-index: 10;
  pointer-events: none;
}

/* ===== 收起态迷你条：只在窄于 1180px 时出现 ===== */
.mini-bar {
  display: none;
  align-items: center;
  gap: 10px;
  width: 220px;
  height: 48px;
  padding: 0 12px 0 0;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  box-shadow: var(--glass-shadow);
  background: var(--glass-bg);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  cursor: pointer;
  transition: box-shadow 0.2s, transform 0.2s;
  animation: miniIn 0.25s ease;
}

@keyframes miniIn {
  from { opacity: 0; transform: translateY(8px) scale(0.95); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}

.mini-bar:hover {
  box-shadow: var(--glass-shadow-hover);
  transform: translateY(-2px);
}

.mini-art {
  position: relative;
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid rgba(255, 255, 255, 0.5);
}

.mini-art img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.mini-playing-dot {
  position: absolute;
  bottom: 3px;
  right: 3px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-primary);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.8);
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.mini-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--color-heading);
  font-family: 'LXGW WenKai', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(var(--color-primary-rgb), 0.12);
  color: var(--color-muted);
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
  flex-shrink: 0;
}

.icon-btn:hover {
  background: rgba(var(--color-primary-rgb), 0.25);
  color: var(--color-primary);
}

.mini-play-btn {
  width: 32px;
  height: 32px;
  background: var(--color-primary);
  color: #fff;
  flex-shrink: 0;
}

.mini-play-btn:hover {
  background: var(--color-primary-hover);
}

.mini-play-btn :deep(svg) {
  font-size: 18px;
}

.mini-play-btn.loading :deep(svg) {
  display: none;
}

.mini-play-btn.loading::after {
  content: '';
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.4);
  border-top-color: #fff;
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 窄于 1180px：收起时显示迷你条；桌面端收起时完全隐藏 */
@media (max-width: 1239px) {
  .music-player:not(.is-open) .mini-bar {
    display: flex;
  }
}

@media (max-width: 480px) {
  .music-player {
    bottom: 14px;
    right: 14px;
  }

  .music-player.is-open {
    width: min(300px, calc(100vw - 28px));
  }
}

@media (prefers-reduced-motion: reduce) {
  .mini-bar,
  .mini-playing-dot,
  .mini-play-btn.loading::after {
    animation: none;
    transition: none;
  }
}
</style>
