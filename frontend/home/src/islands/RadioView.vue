<template>
  <!--
    音乐电台（沉浸式页面）。刊头由 PageFrame 收到 none，导航栏保留。

    结构：同一张封面铺成两层模糊背景（切台时交叉淡入）→ 暗色遮罩 →
    左上波形 + 左侧播放器卡 + 右侧歌词列（≥1360）/ 卡片下方歌词条（<1360）
    → 底部「节目单」dock。页面固定 100svh；窄屏舞台可滚动，dock 固定底部。
  -->
  <section class="radio-page" aria-label="音乐电台">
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
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { getMusicCatalog } from '@/api/music'
import { createSilentSync } from '@/utils/liveData'
import { parseTrackShareParams } from '@/utils/shareLink'
import { useMusicStore } from '@/stores/music'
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
  await musicStore.tuneStation(station, { isDefault: station.isDefault === true })
}

// 深链参数解析在 utils/shareLink.ts（与卡片的 build 同一契约）：
// /radio?station=<playlistId>&track=<songId>；没有合法 track 就当普通电台页。
onMounted(() => {
  mounted.value = true
  const shared = parseTrackShareParams(window.location.search)
  // 深链优先：跳过默认队列，避免两个来源在挂载时抢 store
  if (shared) void musicStore.openSharedTrack(shared)
  else void musicStore.loadPlaylists()
  if (stations.value.length) void silentSync()
  else void loadCatalog()
})
</script>

<style scoped>
.radio-page {
  /* 电台页是固定深色场景（与刊头同一类「照片上的玻璃」），不随站点明暗翻转；
     导航栏在深色页面态下单独适配。 */
  --radio-ink: #eef6ea;
  --radio-soft: #d3e0d6;
  --radio-muted: #a4b8a9;
  --radio-faint: #7d9286;
  --radio-accent: #a9dd97;
  --radio-accent-deep: #62b45a;
  --radio-line: rgba(233, 242, 229, .13);
  --radio-card-bg: rgba(8, 20, 15, .56);

  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100svh;
  overflow: hidden;
  background: #05100b;
  color: var(--radio-ink);
  font-family: var(--font-kai);
}

/* ===== 背景：当前台封面铺满 + 46px 模糊 + 白色薄雾（参考图二的遮罩） ===== */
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
  filter: blur(46px) saturate(.86) brightness(.68);
  transform: scale(1.16);
  opacity: 0;
  transition: opacity .75s ease;
}

.radio-bg.is-on { opacity: 1; }

.radio-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    linear-gradient(180deg, rgba(248, 252, 244, .1) 0%, rgba(248, 252, 244, .03) 26%, rgba(4, 14, 10, .6) 72%, rgba(4, 14, 10, .9) 100%),
    radial-gradient(circle at 50% 30%, rgba(255, 255, 255, .09) 0, transparent 60%),
    linear-gradient(180deg, rgba(4, 14, 10, .48) 0%, rgba(4, 14, 10, .6) 42%, rgba(4, 14, 10, .86) 100%);
}

/* 顶部压暗：桌面导航的透明浅色字需要它；手机上导航本身是深色玻璃，可隐藏 */
.radio-top-scrim {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: 3;
  height: 120px;
  background: linear-gradient(180deg, rgba(4, 13, 9, .82) 0%, rgba(4, 13, 9, .5) 48%, transparent 100%);
  pointer-events: none;
}

/* ===== 舞台：主列（波形 → 页标 → 播放器卡）+ 歌词列 ===== */
.radio-stage {
  position: absolute;
  inset: 56px 0 132px;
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
  color: rgba(238, 246, 234, .8);
  font-size: 11px;
  letter-spacing: .22em;
}

.radio-stage__head em {
  color: var(--radio-accent);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 13px;
  font-style: italic;
  font-weight: 600;
  letter-spacing: .08em;
}

.radio-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--radio-accent);
  box-shadow: 0 0 0 4px rgba(169, 221, 151, .12);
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
  /* 手机导航是 sticky、占据文档流的 56px；页面本身只应占余下的一屏，
     否则 dock 的底边会被推出视口（实踩：dock bottom 900 > 844） */
  .radio-page { height: calc(100svh - 56px); }

  .radio-bg { filter: blur(38px) saturate(.86) brightness(.66); }

  .radio-top-scrim { display: none; }

  .radio-stage {
    inset: 0 0 112px;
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
