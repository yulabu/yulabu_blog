<template>
  <!-- 播放面板本体。两个消费方共用同一份模板与 store 订阅：
       · HeroPlayer  —— 刊头内嵌（tone="photo"：照片上的深色玻璃）
       · MusicPlayer —— 右下浮窗（默认 tone，跟随站点明暗）
       音乐状态由 stores/music.ts 的模块单例持有，实例并存时展示同一份播放状态。 -->
  <div class="panel" :class="{ 'panel--photo': tone === 'photo' }">
    <div class="track-row">
      <div class="album-art">
        <img :src="musicStore.currentTrack.cover" alt="音乐封面">
        <span class="album-wash"></span>
      </div>

      <div class="track-copy">
        <span class="kicker">NOW PLAYING</span>
        <strong>{{ musicStore.currentTrack.title }}</strong>
        <span class="artist">{{ musicStore.currentTrack.artist }}</span>
      </div>

      <!-- 播放中跳动的三根小柱：真实状态指示（暂停即静止） -->
      <span class="equalizer" :class="{ 'is-playing': musicStore.isPlaying }" aria-hidden="true">
        <i></i><i></i><i></i>
      </span>

      <!-- 浮窗形态才有「收起到迷你条」的去处；刊头内嵌形态不渲染 -->
      <button
        v-if="showCollapse"
        class="icon-btn"
        aria-label="收起"
        @click="emit('collapse')"
      >
        <AppIcon icon="material-symbols:keyboard-arrow-down" />
      </button>
    </div>

    <div class="progress-row">
      <span>{{ musicStore.formatTime(musicStore.currentTime) }}</span>
      <input
        type="range"
        class="seekbar"
        min="0"
        max="100"
        step="0.1"
        :value="musicStore.progress"
        aria-label="播放进度"
        @input="onSeek"
      >
      <span>{{ musicStore.formatTime(musicStore.duration) }}</span>
    </div>

    <p v-if="playlistFailed" class="playlist-hint">
      歌单暂时取不到，正在播放本地曲目
      <button type="button" class="hint-retry" @click="musicStore.loadPlaylists()">重试</button>
    </p>

    <div class="player-controls">
      <div class="transport">
        <button
          type="button"
          class="step-btn"
          :disabled="!canStep"
          aria-label="上一首"
          @click="musicStore.prev"
        >
          <AppIcon icon="material-symbols:skip-previous-rounded" />
        </button>
        <button
          type="button"
          class="play-button"
          :class="{ loading: isLoading }"
          :aria-label="musicStore.isPlaying ? '暂停' : '播放'"
          @click="musicStore.togglePlay"
        >
          <AppIcon
            v-if="!isLoading"
            :icon="musicStore.isPlaying ? 'material-symbols:pause-rounded' : 'material-symbols:play-arrow-rounded'"
          />
        </button>
        <button
          type="button"
          class="step-btn"
          :disabled="!canStep"
          aria-label="下一首"
          @click="musicStore.next"
        >
          <AppIcon icon="material-symbols:skip-next-rounded" />
        </button>
      </div>

      <div class="volume-control">
        <AppIcon icon="material-symbols:volume-up-outline-rounded" class="volume-icon" />
        <input
          type="range"
          class="volume-range"
          min="0"
          max="100"
          :value="musicStore.volume"
          aria-label="音量"
          @input="onVolumeChange"
        >
      </div>
    </div>

    <div class="panel-foot">
      <span class="foot-label">MUSIC CORNER</span>
      <span v-if="canStep" class="foot-count">{{ musicStore.currentIndex + 1 }} / {{ musicStore.playlist.length }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useMusicStore } from '@/stores/music'

defineProps({
  /** 浮窗形态传 true 渲染收起按钮；刊头内嵌形态没有迷你条可收 */
  showCollapse: { type: Boolean, default: true },
  /** page = 跟随站点主题的玻璃（浮窗）；photo = 刊头照片上的浅色玻璃 */
  tone: { type: String, default: 'page' }
})

const emit = defineEmits(['collapse'])

const musicStore = useMusicStore()

// 曲目切换控件只在有多首时可用（歌单取数失败时队列里只有本地那一首）
const canStep = computed(() => musicStore.playlist.length > 1)
// 取歌单中（首次展开/首次播放会真的发一次请求）
const isLoading = computed(() => musicStore.playlistState === 'loading')
// 取歌单失败：面板里留一行可见说明 + 可点重试（§14「失败要有可见出口」）
const playlistFailed = computed(() => musicStore.playlistState === 'error')

function onSeek(e) {
  musicStore.seek(Number(e.target.value))
}

function onVolumeChange(e) {
  musicStore.setVolume(Number(e.target.value))
}
</script>

<style scoped>
.panel {
  --panel-ink: var(--color-heading);
  --panel-meta: var(--color-muted);
  --panel-line: var(--border-divider);
  --panel-surface: linear-gradient(to right bottom,
      var(--bg-glass-start),
      var(--bg-glass-mid),
      var(--bg-glass-end));
  --panel-border: rgba(255, 255, 255, .55);
  --panel-shadow: 0 8px 32px var(--shadow-color);
  --panel-highlight: rgba(255, 255, 255, .55);

  padding: 16px 18px 14px;
  overflow: hidden;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius-card);
  background: var(--panel-surface);
  box-shadow: var(--panel-shadow), inset 0 1px 0 var(--panel-highlight);
  backdrop-filter: blur(18px);
  color: var(--panel-ink);
  animation: panelIn .4s var(--ease-standard) both;
}

/* 刊头照片上的深色玻璃：只压一层很淡的暗色 + 弱模糊，照片仍能透出来，
   不再用亮色块把右侧画面盖住（与左侧暗角同向） */
.panel--photo {
  --panel-ink: rgba(255, 252, 244, .96);
  --panel-meta: rgba(240, 248, 238, .8);
  --panel-line: rgba(255, 255, 255, .14);
  --panel-surface: linear-gradient(150deg,
      rgba(10, 30, 20, .34),
      rgba(8, 24, 16, .2) 52%,
      rgba(8, 24, 16, .12));
  --panel-border: rgba(255, 255, 255, .22);
  --panel-shadow: 0 18px 44px rgba(4, 16, 10, .28);
  --panel-highlight: rgba(255, 255, 255, .18);
  backdrop-filter: blur(10px) saturate(1.06);
}

@keyframes panelIn {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* ===== 曲目行 ===== */
.track-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.album-art {
  position: relative;
  isolation: isolate;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  overflow: hidden;
  border: 2px solid rgba(255, 255, 255, .55);
  border-radius: 4px;
  background: rgba(var(--color-primary-rgb), .12);
  box-shadow: 0 5px 14px rgba(var(--color-primary-rgb), .18);
}

.album-art img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.album-wash {
  position: absolute;
  z-index: 1;
  inset: 0;
  background: linear-gradient(135deg, rgba(14, 42, 28, .02), rgba(14, 42, 28, .35));
}

.track-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.kicker {
  color: var(--panel-meta);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: .2em;
  line-height: 1;
  opacity: .9;
}

.track-copy strong {
  overflow: hidden;
  color: var(--panel-ink);
  font-family: 'LXGW WenKai', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.track-copy .artist {
  overflow: hidden;
  color: var(--panel-meta);
  font-size: 11px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 播放状态的三根小柱 */
.equalizer {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  color: var(--panel-meta);
  opacity: .75;
}

.equalizer i {
  width: 2px;
  height: 100%;
  border-radius: 1px;
  background: currentColor;
  transform: scaleY(.3);
  transform-origin: bottom;
}

.equalizer.is-playing i {
  animation: eq-bounce 1s ease-in-out infinite;
}

.equalizer.is-playing i:nth-child(2) {
  animation-delay: .18s;
}

.equalizer.is-playing i:nth-child(3) {
  animation-delay: .36s;
}

@keyframes eq-bounce {
  0%, 100% { transform: scaleY(.3); }
  50% { transform: scaleY(1); }
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(var(--color-primary-rgb), .12);
  color: var(--panel-meta);
  cursor: pointer;
  transition: background .2s, color .2s;
}

.icon-btn:hover {
  background: rgba(var(--color-primary-rgb), .25);
  color: var(--color-primary);
}

/* ===== 进度 ===== */
.progress-row {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) 34px;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  color: var(--panel-meta);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.progress-row span:last-child {
  text-align: right;
}

.seekbar,
.volume-range {
  width: 100%;
  height: 3px;
  margin: 0;
  border-radius: 4px;
  accent-color: var(--color-primary);
  cursor: pointer;
}

/* 取歌单失败的说明行（面板内可见出口） */
.playlist-hint {
  margin: 10px 0 0;
  color: var(--panel-meta);
  font-size: 10px;
  line-height: 1.5;
}

.hint-retry {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-primary);
  font-family: inherit;
  font-size: 10px;
  text-decoration: underline;
  cursor: pointer;
}

.hint-retry:hover {
  color: var(--color-primary-hover);
}

/* ===== 控制 ===== */
.player-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
}

.transport {
  display: flex;
  align-items: center;
  gap: 6px;
}

.step-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--panel-meta);
  cursor: pointer;
  transition: background .2s, color .2s;
}

.step-btn:hover:not(:disabled) {
  background: rgba(var(--color-primary-rgb), .14);
  color: var(--color-primary);
}

.step-btn:disabled {
  opacity: .3;
  cursor: default;
}

.step-btn :deep(svg) {
  font-size: 19px;
}

.play-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid rgba(var(--color-primary-rgb), .18);
  border-radius: 50%;
  background: var(--color-primary);
  color: #fff;
  box-shadow: 0 5px 12px rgba(var(--color-primary-rgb), .25);
  cursor: pointer;
  transition: transform .2s ease, box-shadow .2s ease, background .2s ease;
}

.play-button:hover {
  background: var(--color-primary-hover);
  box-shadow: 0 7px 16px rgba(var(--color-primary-rgb), .32);
  transform: translateY(-2px);
}

.play-button:focus-visible {
  outline: 3px solid rgba(var(--color-primary-rgb), .25);
  outline-offset: 2px;
}

.play-button :deep(svg) {
  font-size: 20px;
}

/* 取歌单中：图标换成转圈 */
.play-button.loading :deep(svg) {
  display: none;
}

.play-button.loading::after {
  content: '';
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, .4);
  border-top-color: #fff;
  animation: spin .7s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.volume-control {
  display: flex;
  align-items: center;
  flex: 1;
  gap: 8px;
  max-width: 128px;
}

.volume-icon {
  flex: 0 0 auto;
  color: var(--panel-meta);
  font-size: 16px;
}

/* ===== 页脚：MUSIC CORNER + 曲目序号 ===== */
.panel-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--panel-line);
}

.foot-label {
  color: var(--panel-meta);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: .2em;
  opacity: .8;
}

.foot-count {
  color: var(--panel-meta);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
  letter-spacing: .04em;
  opacity: .85;
}

/* ===== 响应式 ===== */
@media (max-width: 480px) {
  .panel {
    padding: 14px;
  }

  .volume-control {
    max-width: 110px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .panel {
    animation: none;
  }

  .equalizer.is-playing i,
  .play-button.loading::after {
    animation: none;
  }
}
</style>
