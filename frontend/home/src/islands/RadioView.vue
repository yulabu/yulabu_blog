<template>
  <!--
    音乐电台（沉浸式页面）。刊头由 PageFrame 收到 none，导航栏保留。

    结构：同一张封面铺成两层模糊背景（切台时交叉淡入）→ 暗色遮罩 →
    左上波形 + 左侧播放器卡 + 右侧歌词列（≥1360）/ 卡片下方歌词条（<1360）
    → 底部「节目单」dock。页面固定 100svh；窄屏舞台可滚动，dock 固定底部。
  -->
  <main class="radio-page" aria-label="音乐电台">
    <div class="radio-bg-stack" aria-hidden="true">
      <div class="radio-bg" :class="{ 'is-on': front === 'a' }" :style="bgStyle(coverA)"></div>
      <div class="radio-bg" :class="{ 'is-on': front === 'b' }" :style="bgStyle(coverB)"></div>
    </div>
    <div class="radio-scrim" aria-hidden="true"></div>
    <div class="radio-top-scrim" aria-hidden="true"></div>

    <div class="radio-stage">
      <div class="radio-stage__main">
        <RadioWave variant="desktop" :paused="paused" />

        <div class="radio-stage__head">
          <span class="radio-dot" aria-hidden="true"></span>
          音乐电台
          <em>On Air</em>
        </div>

        <RadioPlayerCard
          :station="displayStation"
          :site-origin="siteOrigin"
          @open-lyrics="lyricsOpen = true"
        />

        <RadioWave variant="mobile" :paused="paused" />
      </div>

      <RadioLyrics
        :expanded="lyricsOpen"
        :cover="displayCover"
        @close="lyricsOpen = false"
      />
    </div>

    <StationDock
      :stations="stations"
      :active-id="displayStation?.id ?? null"
      :default-id="defaultStation?.id ?? null"
      :tuning-id="musicStore.tuningStationId"
      :paused="paused"
      :error="error"
      @tune="onTune"
      @retry="loadCatalog"
    />

    <!-- 进入 / 切台 / 深链的拉幕；时机与计时全在本文件，组件只管画面 -->
    <RadioCurtain
      :open="curtainOpen"
      :phase="curtainPhase"
      :cover="curtainCover"
      :station-name="curtainName"
      :status="curtainStatus"
    />
  </main>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { getMusicCatalog } from '@/api/music'
import { createSilentSync } from '@/utils/liveData'
import { parseTrackShareParams } from '@/utils/shareLink'
import { useMusicStore } from '@/stores/music'
import RadioCurtain from '@/components/radio/RadioCurtain.vue'
import RadioLyrics from '@/components/radio/RadioLyrics.vue'
import RadioPlayerCard from '@/components/radio/RadioPlayerCard.vue'
import RadioWave from '@/components/radio/RadioWave.vue'
import StationDock from '@/components/radio/StationDock.vue'

const props = defineProps({
  // 构建期烘焙的电台目录（radio.astro 注入）。页面必定传入（取数失败传空数组）。
  // 不写 default：Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
  initialStations: { type: Array },
  // 分享链接的 canonical origin（blog.yulabu.cn），由 radio.astro 传 Astro.site.origin
  siteOrigin: { type: String, default: '' }
})

const musicStore = useMusicStore()

const stations = ref(props.initialStations || [])
const error = ref('')
/** 全屏歌词层（手机由封面进入；桌面/平板也可点封面打开） */
const lyricsOpen = ref(false)

/** 配置的默认台（blog）：由 catalog 的 isDefault 标记；没有就不硬凑「第一个」 */
const defaultStation = computed(() => stations.value.find((station) => station.isDefault) || null)
/** 当前在播的台：store 里选中的台优先，否则默认台（null = 目录没就绪/未配置） */
const activeStation = computed(() => musicStore.currentStation || defaultStation.value)

// 水合稳态：SSR 烘焙/预渲染时 store 一定还是「默认台」，而软导航回电台时客户端 store
// 可能已经选中了别的台。直接读 store 会让预渲染 HTML 与客户端首帧不一致，Vue 生产构建
// 不会修补 mismatch —— 表现就是「音频还在播电台、UI 却显示 blog」。挂载前一律用默认台，
// 挂载后再切到 store 的真实台（与 HeroPlayer 的 mounted 守卫同一条纪律）。
const mounted = ref(false)
const displayStation = computed(() => (mounted.value ? activeStation.value : defaultStation.value))
/** 背景铺满全屏，统一要 500px（曲目 VO 默认 300px；台封面本来就是 500px） */
function coverForBackground(url) {
  return url.replace(/([?&])param=\d+y\d+/, '$1param=500y500')
}
// 背景跟当前曲目封面走；队列未就绪时才用台封面占位（避免首屏空图）
const isSettled = computed(
  () =>
    mounted.value &&
    (musicStore.playlistState === 'ready' || musicStore.playlistState === 'error')
)
const displayCover = computed(() => {
  const trackCover = musicStore.currentTrack.cover
  const stationCover = displayStation.value?.cover
  const source = isSettled.value ? trackCover : stationCover || trackCover
  return source ? coverForBackground(source) : ''
})
const paused = computed(() => !mounted.value || !musicStore.isPlaying)

// ===== 背景交叉淡入：同一张封面两层，切台时把新图放到背层再翻上来 =====
const initialCover = displayCover.value
const coverA = ref(initialCover)
const coverB = ref(initialCover)
const front = ref('a')

watch(displayCover, (cover) => {
  if (!cover) return
  if (front.value === 'a') {
    coverB.value = cover
    front.value = 'b'
  } else {
    coverA.value = cover
    front.value = 'a'
  }
})

function bgStyle(cover) {
  return cover ? { backgroundImage: `url("${cover}")` } : {}
}

// ===== 幕布：进入电台 / 页内切台 =====
// 计时与 RadioCurtain.vue 的 CSS 对齐：500ms 拉起、250ms 扫光后开始 500ms 收幕。
// 三种时机：
//   · 进入（含深链）：预渲染 HTML 里幕布就是展开的，等到队列/目标曲目就绪且满最短停留才收；
//   · 切台：300ms 内完成就不出现，超过才拉幕，首曲可播（或被拦/失败）就收，最少停 600ms；
//   · 上游卡死：5000ms 兜底收幕，页面自己的错误态与重试接棒。
const CURTAIN_SHEEN_LEAD_MS = 250
const CURTAIN_COLLAPSE_MS = 500
const CURTAIN_SWITCH_DELAY_MS = 300
const CURTAIN_SWITCH_MIN_MS = 600
const CURTAIN_ENTRY_MIN_MS = 1200
const CURTAIN_ENTRY_MIN_MOBILE_MS = 900
const CURTAIN_MAX_MS = 5000

const curtainOpen = ref(true)
/** 'in' | 'sheen'（收幕前扫光）| 'out'（高度回缩） */
const curtainPhase = ref('in')
const curtainMode = ref('entry')
/** 切台时的目标台快照；进入时为 null，直接跟 displayStation（水合后才会切到真实台） */
const curtainStation = ref(null)

const curtainName = computed(() => curtainStation.value?.name || displayStation.value?.name || '')
const curtainCover = computed(() => {
  // 切台时只认目标台：目标台没有封面就落回渐变色，不能拿旧台的封面顶（会张冠李戴）
  const raw = curtainStation.value
    ? curtainStation.value.cover || ''
    : displayStation.value?.cover || ''
  return raw ? coverForBackground(raw) : ''
})
const curtainStatus = computed(() =>
  curtainMode.value === 'switch' ? '正在切换电台…' : '正在调频…'
)

let entryStartedAt = 0
let entryWarm = false
let entryCloseTimer = null
let entryMaxTimer = null
let switchDelayTimer = null
let switchCloseTimer = null
let switchMaxTimer = null
let switchReady = false
let switchStartedAt = 0
let curtainPhaseTimer = null
let curtainRemoveTimer = null
let pendingTuneStation = null

function isMobileViewport() {
  return window.matchMedia('(max-width: 768px)').matches
}

function clearCurtainTimers() {
  clearTimeout(entryCloseTimer)
  clearTimeout(entryMaxTimer)
  clearTimeout(switchDelayTimer)
  clearTimeout(switchCloseTimer)
  clearTimeout(switchMaxTimer)
  clearTimeout(curtainPhaseTimer)
  clearTimeout(curtainRemoveTimer)
  entryCloseTimer = null
  entryMaxTimer = null
  switchDelayTimer = null
  switchCloseTimer = null
  switchMaxTimer = null
  curtainPhaseTimer = null
  curtainRemoveTimer = null
}

function startCurtainClose() {
  if (!curtainOpen.value || curtainPhase.value !== 'in') return
  curtainPhase.value = 'sheen'
  curtainPhaseTimer = setTimeout(() => {
    curtainPhaseTimer = null
    curtainPhase.value = 'out'
    curtainRemoveTimer = setTimeout(() => {
      curtainRemoveTimer = null
      curtainOpen.value = false
      curtainPhase.value = 'in'
      curtainMode.value = 'entry'
      curtainStation.value = null
      clearCurtainTimers()
    }, CURTAIN_COLLAPSE_MS + 30)
  }, CURTAIN_SHEEN_LEAD_MS)
}

function scheduleEntryClose() {
  if (!entryWarm || !curtainOpen.value || curtainPhase.value !== 'in' || entryCloseTimer) return
  const min = isMobileViewport() ? CURTAIN_ENTRY_MIN_MOBILE_MS : CURTAIN_ENTRY_MIN_MS
  const wait = Math.max(0, min - (Date.now() - entryStartedAt))
  entryCloseTimer = setTimeout(() => {
    entryCloseTimer = null
    startCurtainClose()
  }, wait)
}

function scheduleSwitchClose() {
  if (!switchReady || !curtainOpen.value || curtainPhase.value !== 'in' || switchCloseTimer) return
  if (curtainMode.value !== 'switch') return
  const wait = Math.max(0, CURTAIN_SWITCH_MIN_MS - (Date.now() - switchStartedAt))
  switchCloseTimer = setTimeout(() => {
    switchCloseTimer = null
    startCurtainClose()
  }, wait)
}

function openSwitchCurtain(station) {
  curtainMode.value = 'switch'
  curtainStation.value = { name: station.name, cover: station.cover }
  curtainPhase.value = 'in'
  curtainOpen.value = true
  switchStartedAt = Date.now()
  switchReady = false
  switchMaxTimer = setTimeout(() => {
    switchMaxTimer = null
    switchReady = true
    scheduleSwitchClose()
  }, CURTAIN_MAX_MS)
}

// tuningStationId 从 null 变成台 id = 切台开始；回到 null = 首曲已就绪（成功 / 不可播 / 被拦）
watch(
  () => musicStore.tuningStationId,
  (id) => {
    if (id !== null) {
      clearTimeout(switchDelayTimer)
      clearTimeout(switchMaxTimer)
      switchDelayTimer = null
      switchMaxTimer = null
      // 入口幕布没收时 dock 被盖住，正常点不到；真遇到也不叠层，等它收完
      if (curtainOpen.value) return
      const target = pendingTuneStation
      if (!target) return
      switchDelayTimer = setTimeout(() => {
        switchDelayTimer = null
        if (musicStore.tuningStationId !== id || curtainOpen.value) return
        openSwitchCurtain(target)
      }, CURTAIN_SWITCH_DELAY_MS)
      return
    }

    clearTimeout(switchDelayTimer)
    switchDelayTimer = null
    if (curtainMode.value === 'switch' && curtainOpen.value && curtainPhase.value === 'in') {
      switchReady = true
      scheduleSwitchClose()
    }
  }
)

// ===== 目录烘焙 + 水合对账 =====
function fingerprintOf(list) {
  return (list || []).map((station) => `${station.id}:${station.trackCount}:${station.updatedAt}`).join(',')
}

const silentSync = createSilentSync({
  baked: fingerprintOf(props.initialStations),
  load: () => getMusicCatalog(),
  key: (data) => fingerprintOf(data.playlists),
  apply: (data) => {
    stations.value = data.playlists
  }
})

async function loadCatalog() {
  error.value = ''
  try {
    const data = await getMusicCatalog()
    stations.value = data.playlists
  } catch {
    error.value = '电台目录加载失败'
  }
}

async function onTune(station) {
  // 先记下目标台：tuningStationId 变化时用它给幕布取台名/封面（store 里没有这份快照）
  pendingTuneStation = { name: station.name, cover: station.cover }
  await musicStore.tuneStation(station, { isDefault: station.isDefault === true })
}

// 深链参数解析在 utils/shareLink.ts（与卡片的 build 同一契约）：
// /radio?station=<playlistId>&track=<songId>；没有合法 track 就当普通电台页。
onMounted(() => {
  mounted.value = true
  entryStartedAt = Date.now()
  const shared = parseTrackShareParams(window.location.search)
  // 深链优先：跳过默认队列，避免两个来源在挂载时抢 store
  const warm = shared ? musicStore.openSharedTrack(shared) : musicStore.loadPlaylists()
  void warm.finally(() => {
    entryWarm = true
    clearTimeout(entryMaxTimer)
    entryMaxTimer = null
    scheduleEntryClose()
  })
  // 上游卡死时幕布也要收：页面自己的错误态 / 重试接棒
  entryMaxTimer = setTimeout(() => {
    entryMaxTimer = null
    entryWarm = true
    scheduleEntryClose()
  }, CURTAIN_MAX_MS)
  if (stations.value.length) void silentSync()
  else void loadCatalog()
})

onUnmounted(clearCurtainTimers)
</script>

<style scoped>
.radio-page {
  /* 跟随全站昼夜主题：默认温润纸白午后电台，暗色为深林墨绿 + 暖金夜播 */
  --radio-bg: #f1f4ec;
  --radio-ink: #213326;
  --radio-soft: #3d5243;
  --radio-muted: #5d7063;
  --radio-faint: #7e8f83;
  --radio-accent: var(--color-primary);
  --radio-accent-soft: rgba(var(--color-primary-rgb), 0.12);
  --radio-accent-border: rgba(var(--color-gold-rgb), 0.56);
  --radio-accent-deep: rgb(var(--color-gold-rgb));
  --radio-line: rgba(38, 66, 48, 0.13);
  --radio-track: rgba(38, 66, 48, 0.16);
  --radio-card-bg: rgba(255, 253, 246, 0.8);
  --radio-card-border: rgba(255, 255, 255, 0.78);
  --radio-card-shadow: 0 28px 72px -34px rgba(18, 46, 28, 0.26), inset 0 1px 0 rgba(255, 255, 255, 0.86);
  --radio-dock-bg: rgba(255, 253, 246, 0.84);
  --radio-dock-border: rgba(38, 66, 48, 0.12);
  --radio-dock-shadow: 0 16px 40px -24px rgba(18, 46, 28, 0.28);
  --radio-hover-bg: rgba(var(--color-primary-rgb), 0.08);
  --radio-play-bg: var(--color-primary);
  --radio-play-ink: #fffdf8;
  --radio-thumb-bg: var(--color-primary);
  --radio-lyric-dim: rgba(33, 51, 38, 0.5);
  --radio-wave: rgba(var(--color-primary-rgb), 0.44);

  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100svh;
  overflow: hidden;
  background: var(--radio-bg);
  color: var(--radio-ink);
  font-family: var(--font-kai);
}

:global(html[data-theme='dark'] .radio-page) {
  --radio-bg: #131f18;
  --radio-ink: #eef5ea;
  --radio-soft: #cfded1;
  --radio-muted: #9eb2a3;
  --radio-faint: #768b7d;
  --radio-accent: rgb(var(--color-gold-rgb));
  --radio-accent-soft: rgba(var(--color-gold-rgb), 0.14);
  --radio-accent-border: rgba(var(--color-gold-rgb), 0.5);
  --radio-accent-deep: var(--color-primary);
  --radio-line: rgba(233, 242, 229, 0.13);
  --radio-track: rgba(233, 242, 229, 0.17);
  --radio-card-bg: rgba(22, 34, 27, 0.72);
  --radio-card-border: rgba(233, 242, 229, 0.14);
  --radio-card-shadow: 0 32px 80px -30px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  --radio-dock-bg: rgba(20, 32, 25, 0.8);
  --radio-dock-border: rgba(233, 242, 229, 0.12);
  --radio-dock-shadow: 0 18px 46px -22px rgba(0, 0, 0, 0.55);
  --radio-hover-bg: rgba(233, 242, 229, 0.07);
  --radio-play-bg: rgb(var(--color-gold-rgb));
  --radio-play-ink: #15231a;
  --radio-thumb-bg: #f6f3e8;
  --radio-lyric-dim: rgba(238, 245, 234, 0.56);
  --radio-wave: rgba(238, 245, 234, 0.5);
}

/* ===== 背景：当前封面模糊铺满 + 昼夜薄雾遮罩 ===== */
.radio-bg-stack {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
}

.radio-bg {
  position: absolute;
  inset: -64px;
  background-position: center;
  background-size: cover;
  filter: blur(48px) saturate(0.95) brightness(1.06);
  transform: scale(1.16);
  opacity: 0;
  transition: opacity 0.75s ease, filter 0.5s ease;
}

:global(html[data-theme='dark'] .radio-bg) {
  filter: blur(46px) saturate(0.84) brightness(0.64);
}

.radio-bg.is-on { opacity: 1; }

.radio-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    radial-gradient(circle at 30% 24%, rgba(255, 252, 242, 0.52) 0, transparent 58%),
    linear-gradient(180deg, rgba(246, 249, 242, 0.52) 0%, rgba(242, 246, 237, 0.68) 46%, rgba(236, 242, 232, 0.84) 100%);
}

:global(html[data-theme='dark'] .radio-scrim) {
  background:
    radial-gradient(circle at 50% 30%, rgba(222, 190, 118, 0.08) 0, transparent 60%),
    linear-gradient(180deg, rgba(12, 24, 17, 0.44) 0%, rgba(12, 22, 16, 0.62) 48%, rgba(10, 18, 13, 0.86) 100%);
}

/* 顶部柔和过渡：保证透明导航栏文字可读 */
.radio-top-scrim {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: 3;
  height: 112px;
  background: linear-gradient(180deg, rgba(16, 36, 24, 0.52) 0%, rgba(16, 36, 24, 0.22) 52%, transparent 100%);
  pointer-events: none;
}

:global(html[data-theme='dark'] .radio-top-scrim) {
  background: linear-gradient(180deg, rgba(4, 13, 9, 0.72) 0%, rgba(4, 13, 9, 0.34) 50%, transparent 100%);
}

/* ===== 舞台：主列（波形 → 页标 → 播放器卡）+ 歌词列 ===== */
.radio-stage {
  position: absolute;
  inset: 64px 0 126px;
  z-index: 4;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 24px;
  padding: 20px 44px;
}

.radio-stage__main {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 0 1 900px;
  min-width: 0;
  gap: 14px;
}

.radio-stage__head {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  color: var(--radio-soft);
  font-size: 11.5px;
  letter-spacing: 0.2em;
}

.radio-stage__head em {
  color: var(--radio-accent);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 13.5px;
  font-style: italic;
  font-weight: 600;
  letter-spacing: 0.08em;
}

.radio-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--radio-accent);
  box-shadow: 0 0 0 4px var(--radio-accent-soft);
  animation: radio-pulse 2.4s ease-in-out infinite;
}

@keyframes radio-pulse {
  0%, 100% { opacity: .45; transform: scale(.9); }
  45% { opacity: 1; transform: scale(1.08); }
}

/* 窄屏：主列与歌词上下排；内容高于舞台时让舞台滚动（dock 固定） */
@media (max-width: 1359px) {
  .radio-stage {
    flex-direction: column;
    justify-content: flex-start;
    gap: 14px;
    overflow-y: auto;
    scrollbar-width: none;
  }

  .radio-stage::-webkit-scrollbar { display: none; }

  .radio-stage__main {
    flex: 0 0 auto;
    width: 100%;
    max-width: 1000px;
  }

  /* 歌词已经在卡片下方，大波形再占 122px 会把歌词推到折叠线以下；
     这一档让桌面波形让位（手机短波形在 ≤768 仍保留） */
  .radio-stage :deep(.wave--desktop) {
    display: none;
  }
}

/* ===== 手机：舞台滚动，dock 固定底部 ===== */
@media (max-width: 768px) {
  /* 手机导航改为 fixed 后不再占文档流，页面自己占满一屏，舞台顶部让开 56px */
  .radio-page { height: 100svh; }

  .radio-bg { filter: blur(38px) saturate(.86) brightness(.66); }

  .radio-top-scrim { display: none; }

  .radio-stage {
    inset: 56px 0 112px;
    justify-content: flex-start;
    gap: 14px;
    padding: 28px 16px 0;
    overflow-y: auto;
    scrollbar-width: none;
  }

  .radio-stage::-webkit-scrollbar { display: none; }

  .radio-stage__head {
    width: 100%;
    font-size: 10px;
    letter-spacing: .18em;
  }

  .radio-stage__head em { font-size: 12px; }
}

/* 矮屏（1366×768 的内视口等）：收一点间距，波形让位 */
@media (max-height: 720px) and (min-width: 769px) {
  .radio-stage {
    gap: 10px;
    padding: 14px 44px 10px;
  }

  .radio-stage :deep(.wave--desktop) {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .radio-bg { transition: none; }
  .radio-dot { animation: none; }
}
</style>
