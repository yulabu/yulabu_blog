<template>
  <!--
    电台页的核心播放器卡（沉浸式版式）。
    封面是**小图**（桌面 260 / 手机 238）：网易云的歌单封面只有 500px，卡上的图不再放大，
    页面背景才用同一张封面做 46px 模糊，低分辨率不会被看出来。

    状态与直链解析全部来自 stores/music.ts；这里只负责版式与交互，不另写一套播放逻辑。
    data-page-player：让常驻浮窗 MusicPlayer 在这页让位（桌面与手机的刊头都不可见/收起）。
  -->
  <section
    class="radio-card"
    :class="{ 'is-paused': !displayPlaying }"
    data-page-player
    aria-label="正在播出"
  >
    <button
      type="button"
      class="radio-card__art"
      aria-label="查看歌词"
      @click="openLyrics"
    >
      <img v-if="cover" :src="cover" alt="">
      <span class="radio-card__lyrics-badge" aria-hidden="true">词</span>
    </button>

    <div class="radio-card__main">
      <div class="radio-card__top">
        <p class="radio-card__kicker">
          <span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          正在播放
          <b>{{ stationName }}</b>
        </p>
        <div class="radio-card__top-right">
          <button
            type="button"
            class="radio-card__queue-btn"
            :disabled="!canOpenDrawer"
            :aria-label="canOpenDrawer ? `查看歌单（${queueText}）` : '正在准备歌单'"
            :title="canOpenDrawer ? '查看歌单' : ''"
            @click.stop="drawerOpen = true"
          >
            <AppIcon icon="material-symbols:format-list-bulleted" class="radio-card__queue-icon" />
            <span class="radio-card__queue">{{ queueText }}</span>
          </button>
          <button
            type="button"
            class="radio-card__share"
            :disabled="!canShare"
            :aria-label="canShare ? '分享这首歌' : '正在准备电台'"
            :title="canShare ? '分享这首歌' : ''"
            @click.stop="openShare"
          >
            <AppIcon icon="material-symbols:share" />
          </button>
        </div>
      </div>

      <h1 class="radio-card__title">{{ displayTitle }}</h1>
      <p class="radio-card__artist">{{ displayArtist }}</p>

      <p v-if="failed" class="radio-card__hint">
        歌单暂时取不到，正在播放本地曲目
        <button type="button" class="radio-card__retry" @click="musicStore.loadPlaylists()">重试</button>
      </p>

      <input
        class="radio-card__seek"
        type="range"
        min="0"
        max="100"
        step="0.1"
        :value="displayProgress"
        :style="{ '--progress': `${displayProgress}%` }"
        :disabled="!mounted || (!ready && !failed)"
        aria-label="播放进度"
        @input="onSeek"
      >
      <div class="radio-card__times">
        <span>{{ displayTime }}</span>
        <span>{{ displayDuration }}</span>
      </div>

      <div class="radio-card__transport">
        <button
          type="button"
          class="radio-card__skip"
          :disabled="!displayCanStep"
          aria-label="上一首"
          @click="musicStore.prev"
        >
          <AppIcon icon="material-symbols:skip-previous-rounded" />
        </button>
        <button
          type="button"
          class="radio-card__play"
          :class="{ loading: displayLoading }"
          :aria-label="displayPlaying ? '暂停' : '播放'"
          @click="musicStore.togglePlay"
        >
          <AppIcon
            :icon="displayPlaying ? 'material-symbols:pause-rounded' : 'material-symbols:play-arrow-rounded'"
          />
        </button>
        <button
          type="button"
          class="radio-card__skip"
          :disabled="!displayCanStep"
          aria-label="下一首"
          @click="musicStore.next"
        >
          <AppIcon icon="material-symbols:skip-next-rounded" />
        </button>
      </div>

      <div class="radio-card__foot">
        <div class="radio-card__volume">
          <AppIcon icon="material-symbols:volume-up-outline-rounded" class="radio-card__volume-icon" />
          <input
            type="range"
            min="0"
            max="100"
            :value="displayVolume"
            :style="{ '--volume': `${displayVolume}%` }"
            aria-label="音量"
            @input="onVolume"
          >
        </div>
        <div class="radio-card__foot-right">
          <button
            type="button"
            class="radio-card__shuffle"
            :class="{ 'is-on': displayShuffle }"
            :aria-pressed="displayShuffle"
            :aria-label="displayShuffle ? '关闭随机播放' : '开启随机播放'"
            :title="displayShuffle ? '随机播放：开' : '随机播放：关'"
            @click="musicStore.toggleShuffle()"
          >
            <AppIcon icon="material-symbols:shuffle" />
          </button>
          <span class="radio-card__mark">Yulabu Radio</span>
        </div>
      </div>
    </div>

    <!-- 分享弹层与文章分享共用外壳/海报绘制；只在点击后才加载 chunk -->
    <SharePanel
      v-if="shareOpen"
      :poster="sharePoster"
      :share-url="shareUrl"
      dialog-label="分享歌曲"
      poster-alt="歌曲分享海报"
      @close="shareOpen = false"
    />

    <!-- 当前电台歌单抽屉：点击队列号打开，支持搜索和一键切歌 -->
    <StationTrackDrawer
      v-if="drawerOpen"
      :station-name="stationName"
      @close="drawerOpen = false"
    />
  </section>
</template>

<script setup>
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useMusicStore } from '@/stores/music'
import { buildTrackShareUrl } from '@/utils/shareLink'

// 与文章分享同一个弹层/海报实现，只在点击分享后才下载 chunk
const SharePanel = defineAsyncComponent(() => import('@/components/common/SharePanel.vue'))
const StationTrackDrawer = defineAsyncComponent(() => import('@/components/radio/StationTrackDrawer.vue'))

const props = defineProps({
  /** 当前在播的台（RadioView 从目录/currentStation 算好传入）；null = 目录还没拿到 */
  station: { type: Object, default: null },
  /** 分享链接的 canonical origin（blog.yulabu.cn），由 radio.astro 经 RadioView 传入 */
  siteOrigin: { type: String, default: '' }
})

const emit = defineEmits(['open-lyrics'])

const musicStore = useMusicStore()

// 水合稳态：预渲染 HTML 与客户端首帧必须是同一份占位，挂载后才读 store 的实时状态。
// 否则软导航回电台时（store 已选中别的台、预渲染仍是默认台）Vue 生产构建不修补 mismatch，
// UI 会停在 blog。与 RadioView / HeroPlayer 的 mounted 守卫同一条纪律。
const mounted = ref(false)
const drawerOpen = ref(false)
const canOpenDrawer = computed(() => mounted.value && musicStore.playlist.length > 0)
const displayShuffle = computed(() => mounted.value && musicStore.shuffleMode)
onMounted(() => {
  mounted.value = true
})

const ready = computed(() => musicStore.playlistState === 'ready')
const failed = computed(() => musicStore.playlistState === 'error')
const isLoading = computed(() => musicStore.playlistState === 'loading')

// 正图跟当前曲目走：队列就绪后一律用歌曲封面；加载期才拿台封面占位，避免首屏空图。
// mounted 守卫与标题/序号同一条纪律：软导航回来时预渲染 HTML 仍是默认台，首帧不能先读 store。
const cover = computed(() => {
  const trackCover = musicStore.currentTrack.cover
  const stationCover = mounted.value
    ? props.station?.cover || musicStore.currentStation?.cover
    : props.station?.cover
  return mounted.value && (ready.value || failed.value) ? trackCover : stationCover || trackCover
})
const stationName = computed(() =>
  mounted.value
    ? props.station?.name || musicStore.currentStation?.name || 'YULABU RADIO'
    : props.station?.name || 'YULABU RADIO'
)

// 队列未就绪时不把本地降级曲目《我爱你》当作「正在播出」——先给一句占位，避免首屏闪一下降级曲目
const settled = computed(() => mounted.value && (ready.value || failed.value))
const displayTitle = computed(() =>
  settled.value ? musicStore.currentTrack.title : '正在准备电台'
)
const displayArtist = computed(() =>
  settled.value ? musicStore.currentTrack.artist : '稍等片刻'
)

const canStep = computed(() => (ready.value || failed.value) && musicStore.playlist.length > 1)
const displayCanStep = computed(() => mounted.value && canStep.value)
const displayPlaying = computed(() => mounted.value && musicStore.isPlaying)
const displayLoading = computed(() => mounted.value && isLoading.value)
const displayProgress = computed(() => (mounted.value ? musicStore.progress : 0))
const displayTime = computed(() =>
  mounted.value ? musicStore.formatTime(musicStore.currentTime) : '0:00'
)
const displayDuration = computed(() =>
  mounted.value ? musicStore.formatTime(musicStore.duration) : '0:00'
)
// 16 = stores/music.ts 的模块初始音量；SSR 与客户端首帧都用它，挂载后跟随真实音量
const displayVolume = computed(() => (mounted.value ? musicStore.volume : 16))

const queueText = computed(() => {
  if (!settled.value) return '-- / --'
  const total = musicStore.playlist.length || 1
  const current = Math.min(musicStore.currentIndex + 1, total)
  return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`
})

// ===== 分享这首歌 =====
// 链接是 canonical 的 /radio?station=&track=；海报二维码与复制文本是同一个 computed
const shareOpen = ref(false)
const shareStationId = computed(
  () => props.station?.id ?? musicStore.currentStation?.id ?? null
)
const shareUrl = computed(() => {
  const trackId = musicStore.currentTrack.remoteId
  if (!trackId) return ''
  const origin =
    props.siteOrigin || (typeof window !== 'undefined' ? window.location.origin : '')
  return buildTrackShareUrl(origin, shareStationId.value, trackId)
})
const canShare = computed(() => settled.value && !!shareUrl.value)
// 海报里的封面要 600px（播放器只拿 300px）；网易云 CDN 的 param 可换尺寸
const posterCover = computed(() =>
  musicStore.currentTrack.cover.replace(/([?&])param=\d+y\d+/, '$1param=600y600')
)
// 曲目海报的内容由电台域自己拼；共同弹层只认 poster + shareUrl
// 时长文案用 mm:ss（与播放器的 m:ss 区分开：海报是静态物件，两位分钟更稳）
function posterDuration(ms) {
  if (!ms || ms < 0) return ''
  // 与播放器一致按秒向下取整，避免海报比进度条多 1 秒
  const total = Math.floor(ms / 1000)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
const sharePoster = computed(() => ({
  layout: 'album',
  title: musicStore.currentTrack.title,
  summary: musicStore.currentTrack.artist,
  coverUrl: posterCover.value,
  author: stationName.value,
  siteName: 'Yulabu Radio',
  avatarUrl: '/avatar.webp',
  authorLabel: '电台',
  qrLabel: '扫码听歌',
  topLabel: 'YULABU RADIO',
  statusLabel: 'NOW PLAYING',
  durationText: posterDuration(musicStore.currentTrack.durationMs)
}))

function openLyrics() {
  emit('open-lyrics')
}

function openShare() {
  if (!canShare.value) return
  shareOpen.value = true
}

function onSeek(event) {
  musicStore.seek(Number(event.target.value))
}

function onVolume(event) {
  musicStore.setVolume(Number(event.target.value))
}
</script>

<style scoped>
.radio-card {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  column-gap: 36px;
  width: min(1000px, 100%);
  min-height: 380px;
  padding: 24px;
  overflow: hidden;
  border: 1px solid var(--radio-card-border, rgba(255, 255, 255, .16));
  border-radius: var(--radius-card);
  background: var(--radio-card-bg, rgba(8, 20, 15, .56));
  box-shadow: var(--radio-card-shadow, 0 40px 90px rgba(0, 0, 0, .5));
  backdrop-filter: blur(26px) saturate(1.1);
  -webkit-backdrop-filter: blur(26px) saturate(1.1);
  animation: radio-card-in .8s cubic-bezier(.2, .8, .2, 1) both;
}

@keyframes radio-card-in {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: none; }
}

.radio-card__art {
  position: relative;
  display: block;
  align-self: center;
  width: 260px;
  height: 260px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--radio-line, rgba(255, 255, 255, .14));
  border-radius: var(--radius-media);
  background: transparent;
  box-shadow: 0 18px 36px -14px rgba(10, 28, 18, .35);
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
}

.radio-card__art:focus-visible {
  outline: 2px solid var(--radio-accent, #a9dd97);
  outline-offset: 3px;
}

.radio-card__art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 封面上的「词」角标：整张封面都是查看歌词的入口 */
.radio-card__lyrics-badge {
  position: absolute;
  right: 10px;
  bottom: 10px;
  padding: 5px 9px;
  border: 1px solid rgba(255, 255, 255, .2);
  border-radius: 999px;
  background: rgba(12, 26, 18, .62);
  color: #f4faf0;
  font-family: var(--font-kai);
  font-size: 11px;
  line-height: 1;
  letter-spacing: .08em;
  pointer-events: none;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  transition: background .2s ease, border-color .2s ease;
}

.radio-card__art:hover .radio-card__lyrics-badge {
  border-color: rgba(169, 221, 151, .55);
  background: rgba(20, 46, 30, .72);
}

.radio-card__main {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
  padding: 8px 26px 8px 0;
}

.radio-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.radio-card__kicker {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  margin: 0;
  color: var(--radio-muted, #a4b8a9);
  font-size: 10.5px;
  letter-spacing: .18em;
  white-space: nowrap;
}

.radio-card__kicker b {
  overflow: hidden;
  max-width: 12em;
  color: var(--radio-accent, #a9dd97);
  font-family: var(--font-kai);
  font-size: 11.5px;
  font-weight: 400;
  letter-spacing: .02em;
  text-overflow: ellipsis;
}

.radio-card__queue-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 9px;
  border: 1px solid rgba(206, 232, 198, 0.14);
  border-radius: 999px;
  background: rgba(233, 242, 229, 0.04);
  color: var(--radio-muted, #a4b8a9);
  cursor: pointer;
  transition: background .2s ease, border-color .2s ease, color .2s ease;
}

.radio-card__queue-btn:hover:not(:disabled) {
  border-color: rgba(169, 221, 151, 0.36);
  background: rgba(169, 221, 151, 0.12);
  color: var(--radio-ink, #eef6ea);
}

.radio-card__queue-btn:disabled {
  opacity: .4;
  cursor: default;
}

.radio-card__queue-btn:focus-visible {
  outline: 2px solid var(--radio-accent, #a9dd97);
  outline-offset: 2px;
}

.radio-card__queue-icon {
  font-size: 15px;
  opacity: .85;
}

.radio-card__queue {
  flex: 0 0 auto;
  color: inherit;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: .09em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.radio-card__top-right {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 10px;
}

/* 分享入口：与卡片同一套透明控件语汇；禁用态只降透明度，不隐藏（避免布局跳动） */
.radio-card__share {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--radio-muted, #a4b8a9);
  cursor: pointer;
  transition: background .2s ease, color .2s ease, transform .15s ease;
}

.radio-card__share:hover:not(:disabled) {
  background: var(--radio-hover-bg, rgba(233, 242, 229, .08));
  color: var(--radio-ink, #eef6ea);
}

.radio-card__share:active:not(:disabled) {
  transform: scale(.94);
}

.radio-card__share:disabled {
  opacity: .35;
  cursor: default;
}

.radio-card__share:focus-visible {
  outline: 2px solid var(--radio-accent, #a9dd97);
  outline-offset: 2px;
}

.radio-card__share :deep(svg) { font-size: 17px; }

.eq {
  display: flex;
  align-items: flex-end;
  flex: 0 0 auto;
  gap: 2px;
  height: 12px;
}

.eq i {
  width: 2px;
  border-radius: 1px;
  background: var(--radio-accent, #a9dd97);
  animation: eq-bounce 1.1s ease-in-out infinite;
}

.eq i:nth-child(1) { height: 5px; animation-delay: -.2s; }
.eq i:nth-child(2) { height: 11px; animation-delay: -.55s; }
.eq i:nth-child(3) { height: 7px; animation-delay: -.35s; }
.eq i:nth-child(4) { height: 9px; animation-delay: -.7s; }

@keyframes eq-bounce {
  0%, 100% { transform: scaleY(.42); opacity: .55; }
  50% { transform: scaleY(1); opacity: 1; }
}

.radio-card.is-paused .eq i {
  animation-play-state: paused;
}

.radio-card__title {
  max-width: 12em;
  margin: 20px 0 0;
  overflow-wrap: anywhere;
  color: var(--radio-ink, #f4faf0);
  font-family: var(--font-kai);
  font-size: clamp(28px, 2.8vw, 38px);
  font-weight: 700;
  line-height: 1.16;
  letter-spacing: .01em;
}

.radio-card__artist {
  margin: 9px 0 0;
  color: var(--radio-muted, #a4b8a9);
  font-size: 15px;
  line-height: 1.5;
  letter-spacing: .01em;
}

.radio-card__hint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0 0;
  color: var(--radio-muted, #a4b8a9);
  font-size: 11px;
}

.radio-card__retry {
  padding: 0;
  border: 0;
  background: none;
  color: var(--radio-accent, #a9dd97);
  font-family: var(--font-kai);
  font-size: 11px;
  text-decoration: underline;
  cursor: pointer;
}

/* ===== 进度：原生 range，填充用 --progress 画在轨道上 ===== */
.radio-card__seek {
  width: 100%;
  height: 16px;
  margin-top: 30px;
  padding: 0;
  appearance: none;
  -webkit-appearance: none;
  background: transparent;
  cursor: pointer;
}

.radio-card__seek:disabled {
  cursor: default;
  opacity: .7;
}

.radio-card__seek::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    var(--radio-accent-deep, #62b45a) 0%,
    var(--radio-accent, #a9dd97) var(--progress, 0%),
    var(--radio-track, rgba(233, 242, 229, .17)) var(--progress, 0%)
  );
}

.radio-card__seek::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 11px;
  height: 11px;
  margin-top: -4px;
  border: 0;
  border-radius: 50%;
  background: var(--radio-thumb-bg, #f4faf0);
  box-shadow: 0 0 0 4px var(--radio-accent-soft, rgba(169, 221, 151, .13));
}

.radio-card__seek::-moz-range-track {
  height: 3px;
  border-radius: 999px;
  background: var(--radio-track, rgba(233, 242, 229, .17));
}

.radio-card__seek::-moz-range-progress {
  height: 3px;
  border-radius: 999px;
  background: var(--radio-accent, #a9dd97);
}

.radio-card__seek::-moz-range-thumb {
  width: 11px;
  height: 11px;
  border: 0;
  border-radius: 50%;
  background: var(--radio-thumb-bg, #f4faf0);
  box-shadow: 0 0 0 4px var(--radio-accent-soft, rgba(169, 221, 151, .13));
}

.radio-card__times {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  color: var(--radio-muted, #a4b8a9);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: .05em;
  font-variant-numeric: tabular-nums;
}

.radio-card__transport {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 22px;
  margin-top: 24px;
}

.radio-card__skip {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid var(--radio-line, rgba(233, 242, 229, .13));
  border-radius: 50%;
  background: transparent;
  color: var(--radio-soft, #d3e0d6);
  cursor: pointer;
  transition: border-color .2s, background .2s, color .2s;
}

.radio-card__skip:hover:not(:disabled) {
  border-color: var(--radio-accent-border, rgba(233, 242, 229, .3));
  background: var(--radio-hover-bg, rgba(233, 242, 229, .05));
  color: var(--radio-ink, #fff);
}

.radio-card__skip:disabled {
  opacity: .35;
  cursor: default;
}

.radio-card__skip :deep(svg) { font-size: 17px; }

.radio-card__play {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--radio-play-bg, #eef6ea);
  color: var(--radio-play-ink, #0b2417);
  box-shadow: 0 12px 28px -10px rgba(10, 32, 18, .4);
  cursor: pointer;
  transition: transform .2s, box-shadow .2s;
}

.radio-card__play:hover {
  transform: translateY(-1px);
  box-shadow: 0 18px 38px rgba(0, 0, 0, .42);
}

.radio-card__play :deep(svg) { font-size: 22px; }

.radio-card__play.loading :deep(svg) { display: none; }

.radio-card__play.loading::after {
  content: '';
  width: 15px;
  height: 15px;
  border: 2px solid rgba(11, 36, 23, .28);
  border-top-color: #0b2417;
  border-radius: 50%;
  animation: radio-spin .7s linear infinite;
}

@keyframes radio-spin {
  to { transform: rotate(360deg); }
}

.radio-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-top: 26px;
  padding-top: 16px;
  border-top: 1px solid var(--radio-line, rgba(233, 242, 229, .13));
}

.radio-card__volume {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--radio-muted, #a4b8a9);
}

.radio-card__volume-icon { font-size: 16px; }

.radio-card__volume input {
  width: 104px;
  height: 14px;
  padding: 0;
  appearance: none;
  -webkit-appearance: none;
  background: transparent;
  cursor: pointer;
}

.radio-card__volume input::-webkit-slider-runnable-track {
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    var(--radio-accent, #a9dd97) var(--volume, 0%),
    var(--radio-track, rgba(233, 242, 229, .17)) var(--volume, 0%)
  );
}

.radio-card__volume input::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 7px;
  height: 7px;
  margin-top: -2.5px;
  border: 0;
  border-radius: 50%;
  background: var(--radio-thumb-bg, #f4faf0);
}

.radio-card__volume input::-moz-range-track {
  height: 2px;
  border-radius: 999px;
  background: var(--radio-track, rgba(233, 242, 229, .17));
}

.radio-card__volume input::-moz-range-progress {
  height: 2px;
  border-radius: 999px;
  background: var(--radio-accent, #a9dd97);
}

.radio-card__volume input::-moz-range-thumb {
  width: 7px;
  height: 7px;
  border: 0;
  border-radius: 50%;
  background: var(--radio-thumb-bg, #f4faf0);
}

.radio-card__foot-right {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.radio-card__shuffle {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--radio-muted, #a4b8a9);
  cursor: pointer;
  transition: background .2s ease, color .2s ease, transform .15s ease;
}

.radio-card__shuffle:hover {
  background: var(--radio-hover-bg, rgba(233, 242, 229, .08));
  color: var(--radio-ink, #eef6ea);
}

.radio-card__shuffle.is-on {
  background: rgba(169, 221, 151, .16);
  color: var(--radio-accent, #a9dd97);
}

.radio-card__shuffle:active {
  transform: scale(.92);
}

.radio-card__shuffle:focus-visible {
  outline: 2px solid var(--radio-accent, #a9dd97);
  outline-offset: 2px;
}

.radio-card__shuffle :deep(svg) {
  font-size: 16px;
}

.radio-card__mark {
  color: var(--radio-faint, #7d9286);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: .18em;
}

/* ===== 手机：封面缩小、竖排 ===== */
@media (max-width: 768px) {
  .radio-card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    width: 100%;
    min-height: 0;
    padding: 14px;
  }

  .radio-card__art {
    align-self: center;
    width: 238px;
    height: 238px;
  }

  .radio-card__main { padding: 0 4px; }
  .radio-card__top { gap: 10px; }
  .radio-card__kicker { gap: 7px; font-size: 9.5px; letter-spacing: .14em; }
  .radio-card__kicker b { max-width: 10em; font-size: 10.5px; }
  .radio-card__queue { font-size: 12px; }
  .radio-card__share { width: 40px; height: 40px; }
  .radio-card__title { margin-top: 12px; font-size: 26px; line-height: 1.2; }
  .radio-card__artist { margin-top: 6px; font-size: 12px; }
  .radio-card__seek { margin-top: 22px; }
  .radio-card__times { margin-top: 5px; font-size: 11px; }
  .radio-card__transport { gap: 20px; margin-top: 17px; }
  .radio-card__play { width: 50px; height: 50px; }
  .radio-card__play :deep(svg) { font-size: 20px; }
  .radio-card__skip { width: 34px; height: 34px; }
  .radio-card__skip :deep(svg) { font-size: 15px; }
  .radio-card__foot { margin-top: 18px; padding-top: 13px; }
  .radio-card__volume input { width: 84px; }
  .radio-card__foot-right { gap: 6px; }
  .radio-card__shuffle { width: 26px; height: 26px; }
  .radio-card__mark { font-size: 9px; }
}

/* 矮屏（1366×768 的内视口等）：卡片缩一号，给波形/页标让出高度 */
@media (max-height: 720px) and (min-width: 769px) {
  .radio-card {
    grid-template-columns: 220px minmax(0, 1fr);
    column-gap: 28px;
    min-height: 330px;
    padding: 20px;
  }

  .radio-card__art { width: 220px; height: 220px; }
  .radio-card__main { padding: 4px 20px 4px 0; }
  .radio-card__title { margin-top: 14px; font-size: clamp(26px, 2.4vw, 32px); }
  .radio-card__artist { margin-top: 6px; font-size: 13px; }
  .radio-card__seek { margin-top: 20px; }
  .radio-card__transport { margin-top: 16px; }
  .radio-card__foot { margin-top: 18px; padding-top: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  .radio-card { animation: none; }
  .radio-card__share { transition: none; }
  .radio-card__share:active:not(:disabled) { transform: none; }
  .radio-card__lyrics-badge { transition: none; }
  .eq i, .radio-card__play.loading::after { animation: none; }
}
</style>
