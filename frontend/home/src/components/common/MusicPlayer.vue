<template>
  <!-- 浮窗播放器（Layout 常驻 persist 岛）：服务没有 banner 内嵌面板、也没有页面
       自有播放器的场景（无 banner 的 404、窄于断点的桌面、移动端）。banner 面板或
       电台页的核心播放器可见时整根隐藏；音乐状态在 stores/music.ts 的模块单例里，
       与 UI 位置无关。 -->
  <div class="music-player" :class="{ expanded, collapsed: !expanded, hidden: playerOwned }">
    <!-- 展开态：完整面板（浮窗形态，点迷你条后出现） -->
    <div class="panel-wrapper" v-show="expanded">
      <!-- 装饰图只在浮窗真正展开时渲染（v-if 让隐藏态根本不发请求） -->
      <img v-if="expanded" class="nahida-deco" :src="nahidaDeco" alt="" loading="lazy" />
      <PlayerPanel @collapse="expanded = false" />
    </div>

    <!-- 收起态：迷你条 -->
    <div v-show="!expanded" class="mini-bar" @click="expanded = true">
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
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import PlayerPanel from '@/components/common/PlayerPanel.vue'
import { useMusicStore } from '@/stores/music'
import nahidaDecoMeta from '@/assets/img/nahida_music.webp'

// Astro 下图片导入是 ImageMetadata 对象，用作 URL 必须取 .src
const nahidaDeco = nahidaDecoMeta.src

const musicStore = useMusicStore()

// 组件带 transition:persist，跨页存活；是否由页面自己的播放器接管，直接看真实 DOM：
//   · [data-banner-player] = 刊头内嵌面板（WelcomeBanner → HeroPlayer）
//   · [data-page-player]   = 沉浸式页面（电台）的核心播放器卡
// 元素存在且真的被渲染（checkVisibility，会检查 display:none 的祖先）就让位
// ——断点隐藏、移动端刊头 display:none、404 没有 banner，这三种情况都自然落到
// 「不接管」，不需要在浮窗里再镜像一份「哪些页面 / 多宽」的路径白名单。
// 面板挂载前外层是高度 0 的居中空盒，checkVisibility 仍为 true，
// 所以软导航时浮窗立刻让位，不会和随后出现的面板同时显示。
const playerOwned = ref(false)

// 元素真的被渲染出来吗：checkVisibility 会一并检查 display:none 的祖先
// （移动端刊头隐藏、断点隐藏），对「面板挂载前高度为 0 的空盒」仍返回 true，
// 正好用来提前接管、避免软导航时迷你条一闪。旧浏览器退回布局盒判断。
function isRendered(el) {
  if (!el) return false
  if (typeof el.checkVisibility === 'function') return el.checkVisibility()
  return el.getClientRects().length > 0
}

function refreshPlayerOwned() {
  // 两个标记都可能有：刊头内嵌面板在移动端是 display:none（checkVisibility=false），
  // 电台页的核心卡才是真正可见的那个。必须遍历取「任一可见」，不能只查第一个命中
  playerOwned.value = Array.from(
    document.querySelectorAll('[data-banner-player], [data-page-player]')
  ).some(isRendered)
}

// resize 事件在个别环境里可能早于媒体查询重新计算（读到旧的 display），
// 再补一次延迟读取；100ms 足够让样式与布局落定
let resizeTimer = 0
function scheduleRefreshPlayerOwned() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(refreshPlayerOwned, 100)
}

// 响应式检测：768px 以下为移动端（遵循项目 @sm 断点约定）。
// 初值直接读 matchMedia：本岛是 client:only（没有 SSR 输出，不存在水合不一致问题）。
const isMobile = ref(
  typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches
)
let mql = null

function updateMobile() {
  isMobile.value = mql ? mql.matches : isMobile.value
}

onMounted(() => {
  mql = window.matchMedia('(max-width: 768px)')
  updateMobile()
  mql.addEventListener('change', updateMobile)
  // 初次 + 软导航换页 + 窗口缩放（断点切换会改变面板 display）都要重算；
  // after-swap 抢在换页首帧，page-load 在新页完全就绪后再校准一次
  refreshPlayerOwned()
  document.addEventListener('astro:after-swap', refreshPlayerOwned)
  document.addEventListener('astro:page-load', refreshPlayerOwned)
  window.addEventListener('resize', scheduleRefreshPlayerOwned, { passive: true })
})

onUnmounted(() => {
  clearTimeout(resizeTimer)
  mql?.removeEventListener('change', updateMobile)
  document.removeEventListener('astro:after-swap', refreshPlayerOwned)
  document.removeEventListener('astro:page-load', refreshPlayerOwned)
  window.removeEventListener('resize', scheduleRefreshPlayerOwned)
})

// 浮窗面板开关：纯点击驱动（迷你条点开 / 面板收起按钮收回），没有自动展开
// ——banner 面板由 HeroPlayer 常驻承担
const expanded = ref(false)

// banner 面板接管 / 移动端断点变化时收回浮窗：其余场景的常态是迷你条
watch(playerOwned, (owns) => {
  if (owns) expanded.value = false
})
watch(isMobile, () => {
  expanded.value = false
})

// 取歌单中（迷你条上的播放键转圈用）
const isLoading = computed(() => musicStore.playlistState === 'loading')

// 歌单取数时机 =「浮窗被点开」或「按下播放」（store 内幂等单飞，只会请求一次）：
// banner 面板那次由 HeroPlayer 挂载时取，这里兜没有 banner 面板时的展开动作
// ——与既有的 preload='none' 同一条纪律，不让没打算听歌的访客多付请求
watch(expanded, (value) => {
  if (value) void musicStore.loadPlaylists()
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

.music-player.collapsed {
  width: 220px;
}

.music-player.expanded {
  width: 300px;
}

/* banner 内嵌面板正在显示：UI 由 HeroPlayer 接管，浮窗退场。
   用 display 而非 v-if：迷你条的展开状态等组件状态靠 persist 存活，
   断点/路径变化回来时要原样恢复 */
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

/* ===== 收起态迷你条 ===== */
.mini-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 48px;
  padding: 0 12px 0 0;
  border-radius: 6px;
  border-top: 1px solid var(--border-light);
  border-left: 1px solid var(--border-light);
  box-shadow: 0 4px 20px var(--shadow-color);
  background: linear-gradient(to right bottom,
      var(--bg-glass-start),
      var(--bg-glass-mid),
      var(--bg-glass-end));
  backdrop-filter: blur(16px);
  cursor: pointer;
  transition: box-shadow 0.2s, transform 0.2s;
  animation: miniIn 0.25s ease;
}

@keyframes miniIn {
  from { opacity: 0; transform: translateY(8px) scale(0.95); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}

.mini-bar:hover {
  box-shadow: 0 6px 28px var(--shadow-color);
  transform: translateY(-2px);
}

.mini-art {
  position: relative;
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid rgba(255, 255, 255, .5);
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
  box-shadow: 0 0 0 2px rgba(255, 255, 255, .8);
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
  background: rgba(99, 149, 86, 0.12);
  color: var(--color-muted);
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
  flex-shrink: 0;
}

.icon-btn:hover {
  background: rgba(99, 149, 86, 0.25);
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

/* 取歌单中：图标换成转圈 */
.mini-play-btn.loading :deep(svg) {
  display: none;
}

.mini-play-btn.loading::after {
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

/* ===== 响应式 ===== */
@media (max-width: 480px) {
  .music-player {
    bottom: 16px;
    right: 16px;
  }

  .music-player.expanded {
    width: 260px;
  }
}
</style>
