<template>
  <div class="hero-player" :class="{ compact }" data-banner-player @dblclick="onDoubleClick">
    <!-- 展开态 / 最小化态同处一个定位容器，靠 visibility+opacity 交叉淡入，
         高度不参与父级布局（两个槽都绝对定位、以 banner 中线为中心）。
         面板与迷你卡都等客户端挂载后才渲染：它们是 store 驱动的播放状态
         （曲目/进度/歌单），SSR 烘焙的默认曲目会在软导航后与内存状态不一致，
         Vue 报 hydration mismatch 且生产不回填。外层 [data-banner-player]
         始终在 SSR 里，浮窗 MusicPlayer 靠它判断归属。 -->
    <div class="slot slot--card">
      <div v-if="mounted" class="card-wrap">
        <!-- 纳西妲趴在卡片上沿（图片下方 2/3 是透明的，负偏移把她压到边上） -->
        <img class="nahida" :src="nahidaDeco" alt="" loading="lazy">
        <PlayerPanel tone="photo" :show-collapse="false" />
      </div>
    </div>

    <div class="slot slot--mini">
      <div v-if="mounted" class="mini-card">
        <img class="mini-cover" :src="musicStore.currentTrack.cover" alt="">
        <div class="mini-copy">
          <span class="mini-kicker">NOW PLAYING</span>
          <strong>{{ musicStore.currentTrack.title }}</strong>
          <span class="mini-meta">
            {{ musicStore.currentTrack.artist }}<template v-if="canStep"> · {{ musicStore.currentIndex + 1 }} / {{ musicStore.playlist.length }}</template>
          </span>
        </div>
        <button
          class="mini-play"
          :class="{ loading: isLoading }"
          :aria-label="musicStore.isPlaying ? '暂停' : '播放'"
          @click="musicStore.togglePlay"
        >
          <AppIcon
            v-if="!isLoading"
            :icon="musicStore.isPlaying ? 'material-symbols:pause-rounded' : 'material-symbols:play-arrow-rounded'"
          />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { navigate } from 'astro:transitions/client'
import AppIcon from '@/components/ui/AppIcon.vue'
import PlayerPanel from '@/components/common/PlayerPanel.vue'
import { useMusicStore } from '@/stores/music'
import nahidaDecoMeta from '@/assets/img/nahida_music.webp'

// Astro 下图片导入是 ImageMetadata 对象，用作 URL 必须取 .src
const nahidaDeco = nahidaDecoMeta.src

const musicStore = useMusicStore()

// 展开/最小化由滚动驱动（不再有点击开关）：向下滚过 48px 收成小卡，
// 回到顶部 8px 内自动展开。8/48 的差值形成滞回，避免贴边抖动。
const COLLAPSE_AT = 48
const EXPAND_AT = 8
// 与刊头可见范围一致：刊头在 ≤768 隐藏（PageFrame 的规则），
// 所以 769 起内嵌面板就应该存在。改前这里跟 CSS 都卡在 1160，
// 导致 769–1159 刊头还显示、播放器却被踢到右下角迷你条。
const PANEL_MIN_WIDTH = 769

const mounted = ref(false)
const compact = ref(false)

const canStep = computed(() => musicStore.playlist.length > 1)
const isLoading = computed(() => musicStore.playlistState === 'loading')

function syncCompact() {
  const y = window.scrollY
  if (!compact.value && y > COLLAPSE_AT) {
    compact.value = true
  } else if (compact.value && y < EXPAND_AT) {
    compact.value = false
  }
}

// 滚动处理不做 rAF 节流：这里只比较两个阈值、状态翻转才触发渲染，
// 浏览器本身已把 scroll 事件压到每帧一次。rAF 在后台标签/内嵌 webview 里
// 会被冻结，反而让状态滞后（实测 IAB 滚动后要等下一帧才切换）。
function onScroll() {
  syncCompact()
}

// 双击播放器的非控件区域 → 软导航到电台页（保留播放器与音频，不整页刷新）。
// 按钮 / 滑块 / 链接要排除，避免「双击播放键」被当成跳转。
const NO_NAV_SELECTOR = 'button, a, input, textarea, select, label, [role="button"], [role="slider"]'

function onDoubleClick(event) {
  const target = event.target
  if (target instanceof Element && target.closest(NO_NAV_SELECTOR)) return
  if (window.location.pathname.replace(/\/+$/, '') === '/radio') return
  navigate('/radio')
}

onMounted(() => {
  mounted.value = true
  syncCompact()
  window.addEventListener('scroll', onScroll, { passive: true })

  // 取歌单时机 = 面板可见：宽屏进入页面时取一次（store 内幂等单飞，
  // 与迷你条展开/按下播放的那一次天然合并）。窄于断点时面板被 CSS 隐藏，
  // 这里同步守卫，不让隐藏的 UI 付请求。
  if (window.matchMedia(`(min-width: ${PANEL_MIN_WIDTH}px)`).matches) {
    void musicStore.loadPlaylists()
  }
})

onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
})
</script>

<style scoped>
.hero-player {
  position: relative;
  flex: 0 0 340px;
  width: 340px;
  /* 高度 0：两个形态都绝对定位、各自 translateY(-50%) 居中，
     切换时不会把整列文案往下顶 */
  height: 0;
}

.slot {
  position: absolute;
  top: 0;
  right: 0;
  transform: translateY(-50%);
}

.slot--card {
  width: 340px;
  opacity: 1;
  visibility: visible;
  transition: opacity .3s var(--ease-standard),
              transform .3s var(--ease-standard),
              visibility 0s linear 0s;
}

.card-wrap {
  position: relative;
}

/* 趴在卡片上沿的纳西妲：图片是 320×320，人物只占上方约 1/3，
   剩下透明区用负 margin 压到卡片边上 */
.nahida {
  position: absolute;
  bottom: 100%;
  left: 22%;
  z-index: 2;
  width: 150px;
  margin-bottom: -102px;
  transform: translateX(-50%);
  pointer-events: none;
  user-select: none;
}

.hero-player.compact .slot--card {
  opacity: 0;
  visibility: hidden;
  transform: translateY(-50%) translateY(-8px) scale(.97);
  transition: opacity .3s var(--ease-standard),
              transform .3s var(--ease-standard),
              visibility 0s linear .3s;
}

.slot--mini {
  width: 300px;
  opacity: 0;
  visibility: hidden;
  transform: translateY(-50%) translateY(10px) scale(.97);
  transition: opacity .3s var(--ease-standard),
              transform .3s var(--ease-standard),
              visibility 0s linear .3s;
}

.hero-player.compact .slot--mini {
  opacity: 1;
  visibility: visible;
  transform: translateY(-50%);
  transition: opacity .3s var(--ease-standard),
              transform .3s var(--ease-standard),
              visibility 0s linear 0s;
}

/* ===== 最小化态：一条窄玻璃卡（与展开卡同一套深色玻璃 + 奶油字） ===== */
.mini-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px 8px 8px;
  border: 1px solid rgba(255, 255, 255, .22);
  border-radius: 6px;
  background: linear-gradient(150deg,
      rgba(10, 30, 20, .34),
      rgba(8, 24, 16, .2) 52%,
      rgba(8, 24, 16, .12));
  box-shadow: 0 12px 32px rgba(4, 16, 10, .28),
              inset 0 1px 0 rgba(255, 255, 255, .18);
  backdrop-filter: blur(10px) saturate(1.06);
}

.mini-cover {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, .4);
  object-fit: cover;
}

.mini-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.mini-kicker {
  color: rgba(240, 248, 238, .6);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: .18em;
  line-height: 1;
}

.mini-copy strong {
  overflow: hidden;
  color: rgba(255, 252, 244, .96);
  font-family: 'LXGW WenKai', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mini-meta {
  overflow: hidden;
  color: rgba(240, 248, 238, .74);
  font-size: 10px;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mini-play {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  margin-left: auto;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, .2);
  border-radius: 50%;
  background: rgba(var(--color-primary-rgb), .92);
  color: #fff;
  cursor: pointer;
  transition: background .2s ease, transform .2s ease;
}

.mini-play:hover {
  background: var(--color-primary-hover);
  transform: translateY(-1px);
}

.mini-play :deep(svg) {
  font-size: 19px;
}

/* 取歌单中：图标换成转圈（与面板里的加载态同一套） */
.mini-play.loading :deep(svg) {
  display: none;
}

.mini-play.loading::after {
  content: '';
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, .4);
  border-top-color: #fff;
  animation: spin .7s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 面板的显示断点：只跟刊头同步（≤768 刊头隐藏，面板随之隐藏），
   769–1159 的中等桌面/平板继续由刊头内嵌面板接管，不再落到右下迷你条 */
@media (max-width: 768px) {
  .hero-player {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .slot--card,
  .slot--mini {
    transition: none;
  }

  .mini-play.loading::after {
    animation: none;
  }
}
</style>
