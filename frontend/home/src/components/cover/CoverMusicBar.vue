<template>
  <!-- 封面底部居中的小音乐条：默认一行胶囊，点开才展开进度/切歌/音量。
       与站内播放器共用 stores/music.ts 的状态，取歌单时机同样是「展开或按下播放」。 -->
  <div class="cover-player">
    <Transition name="cover-panel">
      <section v-if="expanded" class="player-panel" aria-label="音乐播放器">
        <div class="player-head">
          <img class="player-art" :src="musicStore.currentTrack.cover" alt="" />
          <div class="player-copy">
            <strong class="player-title">{{ musicStore.currentTrack.title }}</strong>
            <span class="player-artist">{{ musicStore.currentTrack.artist }}</span>
          </div>
          <button
            type="button"
            class="player-icon-btn"
            aria-label="收起播放器"
            @click="expanded = false"
          >
            <AppIcon icon="material-symbols:keyboard-arrow-down" />
          </button>
        </div>

        <div class="player-progress">
          <span class="player-time">{{ musicStore.formatTime(musicStore.currentTime) }}</span>
          <input
            class="player-range"
            type="range"
            min="0"
            max="100"
            step="0.1"
            :value="musicStore.progress"
            aria-label="播放进度"
            @input="onSeek"
          />
          <span class="player-time">{{ musicStore.formatTime(musicStore.duration) }}</span>
        </div>

        <div class="player-controls">
          <div class="player-transport">
            <button
              type="button"
              class="player-step"
              :disabled="!canStep"
              aria-label="上一首"
              @click="musicStore.prev"
            >
              <AppIcon icon="material-symbols:skip-previous-rounded" />
            </button>
            <button
              type="button"
              class="player-play"
              :aria-label="musicStore.isPlaying ? '暂停' : '播放'"
              @click="musicStore.togglePlay"
            >
              <AppIcon
                v-if="!isLoading"
                :icon="musicStore.isPlaying ? 'material-symbols:pause-rounded' : 'material-symbols:play-arrow-rounded'"
              />
              <span v-else class="player-spinner" aria-hidden="true"></span>
            </button>
            <button
              type="button"
              class="player-step"
              :disabled="!canStep"
              aria-label="下一首"
              @click="musicStore.next"
            >
              <AppIcon icon="material-symbols:skip-next-rounded" />
            </button>
          </div>

          <label class="player-volume">
            <AppIcon
              icon="material-symbols:volume-up-outline-rounded"
              class="player-volume__icon"
            />
            <input
              class="player-range player-range--volume"
              type="range"
              min="0"
              max="100"
              :value="musicStore.volume"
              aria-label="音量"
              @input="onVolume"
            />
          </label>
        </div>
      </section>
    </Transition>

    <div v-if="!expanded" class="player-pill">
      <button
        type="button"
        class="pill-main"
        aria-label="展开音乐播放器"
        :aria-expanded="expanded"
        @click="expand"
      >
        <span class="pill-art" :class="{ 'is-playing': musicStore.isPlaying }">
          <img :src="musicStore.currentTrack.cover" alt="" />
        </span>
        <span class="pill-title">{{ musicStore.currentTrack.title }}</span>
        <AppIcon icon="material-symbols:keyboard-arrow-down" class="pill-chev" />
      </button>
      <button
        type="button"
        class="pill-play"
        :aria-label="musicStore.isPlaying ? '暂停' : '播放'"
        @click="musicStore.togglePlay"
      >
        <AppIcon
          v-if="!isLoading"
          :icon="musicStore.isPlaying ? 'material-symbols:pause-rounded' : 'material-symbols:play-arrow-rounded'"
        />
        <span v-else class="player-spinner" aria-hidden="true"></span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useMusicStore } from '@/stores/music'

const musicStore = useMusicStore()
const expanded = ref(false)
const isLoading = computed(() => musicStore.playlistState === 'loading')
const canStep = computed(() => musicStore.playlist.length > 1)

function expand() {
  expanded.value = true
  void musicStore.loadPlaylists()
}

function onSeek(e) {
  musicStore.seek(Number(e.target.value))
}

function onVolume(e) {
  musicStore.setVolume(Number(e.target.value))
}
</script>

<style scoped>
.cover-player {
  position: absolute;
  left: 50%;
  bottom: clamp(18px, 3.4vh, 30px);
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: calc(100vw - 24px);
  transform: translateX(-50%);
  pointer-events: none;
  animation: cover-player-in 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) 0.55s both;
}

.cover-player > * {
  pointer-events: auto;
}

@keyframes cover-player-in {
  from {
    opacity: 0;
    transform: translate(-50%, 10px);
  }
}

.player-pill {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 46px;
  padding: 0 6px 0 4px;
  border: 1px solid rgba(255, 253, 244, 0.24);
  border-radius: 999px;
  background: rgba(8, 24, 16, 0.38);
  box-shadow:
    0 14px 40px -20px rgba(0, 0, 0, 0.7),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
  color: #fffdf4;
  backdrop-filter: blur(18px);
  transition: border-color 0.25s ease, background 0.25s ease;
}

.player-pill:hover {
  border-color: rgba(255, 253, 244, 0.4);
  background: rgba(8, 24, 16, 0.46);
}

.pill-main {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 4px 2px;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.pill-art {
  position: relative;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.36);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
}

.pill-art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pill-art.is-playing::after {
  content: '';
  position: absolute;
  right: 1px;
  bottom: 1px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #d8f7c6;
  box-shadow: 0 0 0 2px rgba(8, 24, 16, 0.55);
  animation: cover-pill-pulse 1.5s ease-in-out infinite;
}

@keyframes cover-pill-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.4;
  }
}

.pill-title {
  max-width: 138px;
  overflow: hidden;
  font-family: var(--font-kai);
  font-size: 13px;
  letter-spacing: 0.04em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pill-chev {
  flex: 0 0 auto;
  font-size: 15px;
  opacity: 0.62;
}

.pill-play {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 50%;
  background: rgba(255, 253, 244, 0.14);
  color: #fffdf4;
  font-size: 18px;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}

.pill-play:hover {
  background: rgba(255, 253, 244, 0.24);
}

.pill-play:active {
  transform: scale(0.94);
}

.player-panel {
  width: min(330px, calc(100vw - 28px));
  padding: 14px 15px 13px;
  border: 1px solid rgba(255, 253, 244, 0.22);
  border-radius: var(--radius-card);
  background: rgba(8, 24, 16, 0.5);
  box-shadow:
    0 24px 60px -28px rgba(0, 0, 0, 0.75),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
  color: #fffdf4;
  font-family: var(--font-ui);
  backdrop-filter: blur(22px);
}

.player-head {
  display: flex;
  align-items: center;
  gap: 11px;
}

.player-art {
  display: block;
  width: 42px;
  height: 42px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 4px;
  object-fit: cover;
}

.player-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.player-title {
  overflow: hidden;
  font-family: var(--font-kai);
  font-size: 14px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player-artist {
  overflow: hidden;
  font-size: 11px;
  opacity: 0.72;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player-icon-btn {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgba(255, 253, 244, 0.72);
  font-size: 18px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.player-icon-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}

.player-progress {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  margin-top: 11px;
  font-size: 10px;
  opacity: 0.82;
}

.player-time {
  font-variant-numeric: tabular-nums;
}

.player-range {
  width: 100%;
  height: 16px;
  margin: 0;
  accent-color: #c9e8b0;
  cursor: pointer;
}

.player-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 9px;
}

.player-transport {
  display: flex;
  align-items: center;
  gap: 8px;
}

.player-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgba(255, 253, 244, 0.78);
  font-size: 19px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.player-step:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}

.player-step:disabled {
  opacity: 0.3;
  cursor: default;
}

.player-play {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: rgba(255, 253, 244, 0.9);
  color: #1a2e21;
  font-size: 20px;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}

.player-play:hover {
  background: #fffdf4;
}

.player-play:active {
  transform: scale(0.95);
}

.player-volume {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  max-width: 140px;
  margin-left: 14px;
  color: rgba(255, 253, 244, 0.66);
}

.player-volume__icon {
  flex: 0 0 auto;
  font-size: 15px;
}

.player-range--volume {
  flex: 1;
}

.player-spinner {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 1.5px solid rgba(255, 253, 244, 0.35);
  border-top-color: #fffdf4;
  border-radius: 50%;
  animation: cover-spin 0.7s linear infinite;
}

.player-play .player-spinner {
  border-color: rgba(26, 46, 33, 0.25);
  border-top-color: #1a2e21;
}

@keyframes cover-spin {
  to {
    transform: rotate(360deg);
  }
}

.cover-panel-enter-active,
.cover-panel-leave-active {
  transition: opacity 0.22s ease, transform 0.25s ease;
}

.cover-panel-enter-from,
.cover-panel-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

.cover-player :deep(button:focus-visible),
.cover-player :deep(a:focus-visible),
.cover-player :deep(input:focus-visible) {
  outline: 2px solid #fffdf4;
  outline-offset: 3px;
}

@media (max-width: 768px) {
  .pill-title {
    max-width: 106px;
  }

  .player-panel {
    width: min(330px, calc(100vw - 24px));
  }
}

@media (prefers-reduced-motion: reduce) {
  .cover-player {
    animation: none;
  }

  .pill-art.is-playing::after {
    animation: none;
  }

  .player-spinner {
    animation: none;
  }

  .cover-panel-enter-active,
  .cover-panel-leave-active {
    transition: none;
  }
}
</style>
