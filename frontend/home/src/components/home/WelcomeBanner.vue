<template>
  <div ref="rootEl" class="banner" :data-state="bannerState">
    <div class="bg"></div>

    <!-- 萤火虫：纯 CSS 漂浮光点。坐标/时长是写死的常量表（不用随机数），
         SSR 与客户端输出一致；z2 在暗角之上、文案之下，不参与交互 -->
    <div class="fireflies" aria-hidden="true">
      <i
        v-for="(f, index) in FIREFLIES"
        :key="index"
        :style="{
          '--x': f.x,
          '--y': f.y,
          '--size': f.size + 'px',
          '--dur': f.dur + 's',
          '--delay': f.delay + 's',
          '--drift': f.drift + 'px'
        }"
      ></i>
    </div>

    <div class="content">
      <!-- 左列文案：眉标 → 衬线标题 → 打字机 → 细分隔 → 一句话 -->
      <div class="copy">
        <p class="kicker">
          <AppIcon icon="mdi:sprout" class="kicker-icon" />
          <span>WELCOME TO MY NEST · {{ year }}</span>
          <span class="kicker-rule" aria-hidden="true"></span>
        </p>
        <h1 class="site-title">yulabu's nest</h1>
        <h2 class="subtitle">
          <span>{{ currentText }}</span>
          <span v-if="isTyping" class="cursor"></span>
        </h2>
        <span class="rule" aria-hidden="true"></span>
        <p class="tagline">记录生活，分享图片，睡觉摸鱼。</p>
      </div>

      <!-- 右列播放器：所有用 banner 的页面共用这一份（位置/断点逻辑在
           HeroPlayer 内部），滚动时它自己收成小卡 -->
      <HeroPlayer />
    </div>

    <div class="waves">
      <svg class="wave wave-1" viewBox="0 0 2400 120" preserveAspectRatio="none">
        <path d="M0,60 C150,120 350,0 600,60 C850,120 1050,0 1200,60 L1200,120 L0,120 Z" />
        <path d="M1200,60 C1350,120 1550,0 1800,60 C2050,120 2250,0 2400,60 L2400,120 L1200,120 Z" />
      </svg>
      <svg class="wave wave-2" viewBox="0 0 2400 120" preserveAspectRatio="none">
        <path d="M0,70 C200,10 400,130 600,70 C800,10 1000,130 1200,70 L1200,120 L0,120 Z" />
        <path d="M1200,70 C1400,10 1600,130 1800,70 C2000,10 2200,130 2400,70 L2400,120 L1200,120 Z" />
      </svg>
      <svg class="wave wave-3" viewBox="0 0 2400 120" preserveAspectRatio="none">
        <path d="M0,80 C250,140 450,20 600,80 C750,140 950,20 1200,80 L1200,120 L0,120 Z" />
        <path d="M1200,80 C1450,140 1650,20 1800,80 C1950,140 2150,20 2400,80 L2400,120 L1200,120 Z" />
      </svg>
      <svg class="wave wave-4" viewBox="0 0 2400 120" preserveAspectRatio="none">
        <path d="M0,90 C180,30 420,150 600,90 C780,30 1020,150 1200,90 L1200,120 L0,120 Z" />
        <path d="M1200,90 C1380,30 1620,150 1800,90 C1980,30 2220,150 2400,90 L2400,120 L1200,120 Z" />
      </svg>
    </div>

    <!-- 全屏态专属：滚动提示。放在 banner 内部，底边对齐波浪；two-thirds /
         half / none 用 CSS 淡出，不做 v-if（保留 opacity 过渡） -->
    <div
      class="scroll-hint"
      :aria-hidden="bannerState === 'full' ? null : 'true'"
      @click="scrollToContent"
    >
      <span>SCROLL TO EXPLORE</span>
      <span class="hint-arrow" aria-hidden="true"></span>
    </div>
  </div>
</template>
<script setup>
/**
 * 全站唯一的刊头（所有 banner 页共用，跨页由 PageFrame 的 header 持久化）。
 *
 * 高度是状态机：full（首页 100svh）/ two-thirds（首页折叠 2/3）/ half（其他页
 * 420px）/ none（收起：电台页）。状态通过根节点 data-state 切，高度、标题/副标题
 * 字号、content padding、波浪透明度全部走同一条 CSS transition；波浪锚在底部，
 * 所以状态一变自然上下移动。none 用「高度 0 + 透明度 0」而不是 display:none，
 * 这样从其他页软导航进电台时，常驻刊头会沿同一条 0.8s 曲线收掉，而不是硬切。
 *
 * 跨页：PageFrame 的 header 带 transition:persist，本岛（含 HeroPlayer）不重建；
 * 软导航后在 astro:after-swap 里从新页 PageFrame 的 data-banner-* 读状态/文案组，
 * 改 data-state 触发过渡。首页滚动折叠也走同一状态机（full → two-thirds）。
 *
 * 首帧纪律：currentText 初值就是该组第一句（= 该页原静态副标题），SSR 预渲染
 * 产物里因此是真实文字而非空白，水合时客户端初值又与之相同，不会有 mismatch。
 * 打字机在 onMounted 之后才接管——从「首句已完整显示」的状态开始删字续播。
 */
import { ref, computed, onMounted, onUnmounted } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { resolveBannerTexts } from '@/utils/bannerTexts'
import HeroPlayer from '@/components/home/HeroPlayer.vue'
import { useUiStore } from '@/stores/ui'
// 标题的衬线体：站点已有依赖（@fontsource 自托管），在组件内引入 → 只有用到
// 刊头的页面带这份 @font-face，404 等无刊头页面不加载
import '@fontsource/cormorant-garamond/600-italic.css'

const props = defineProps({
  /** 文案组 key，见 utils/bannerTexts.ts；缺省落到首页那组 */
  variant: { type: String, default: '' },
  /** 初始状态：full / two-thirds / half / none（软导航后从 PageFrame 的 data 读） */
  state: { type: String, default: 'half' },
  /** 是否首页（决定首页滚动折叠/滚动提示；软导航后同样从 data 读） */
  home: { type: Boolean, default: false },
  /** PageFrame 传构建/SSR 年份，只作首帧与水合的稳定初值 */
  year: { type: Number, default: 0 }
})

const uiStore = useUiStore()
const rootEl = ref(null)
const variantKey = ref(props.variant)
const bannerState = ref(props.state)
const isHome = ref(props.home)

// 文案组跟着 variantKey 变；打字机重置由 startTypewriter 统一处理
const texts = computed(() => resolveBannerTexts(variantKey.value))

const typeSpeed = 120
const deleteSpeed = 60
const stayAfterType = 2000
const switchDelay = 300

const currentText = ref(texts.value[0] ?? '')
const isTyping = ref(false)

// 眉标年份：PageFrame 传构建/SSR 年的稳定初值，保证首帧与水合一致；
// 挂载后和每次软导航再用访客当前年份覆盖，静态页跨年也不会停在旧年份。
const year = ref(props.year || new Date().getFullYear())

// 萤火虫位置表：避开左上文案区，主要落在中部与右侧空景。
// 参数含义：x/y 百分比、size 直径、dur 单次漂移周期、delay 负延迟错峰、drift 漂移幅度
const FIREFLIES = [
  { x: '38%', y: '22%', size: 5, dur: 9, delay: -1.5, drift: 26 },
  { x: '52%', y: '58%', size: 4, dur: 11, delay: -4.2, drift: 18 },
  { x: '64%', y: '31%', size: 6, dur: 8.5, delay: -2.6, drift: 30 },
  { x: '73%', y: '68%', size: 4, dur: 12, delay: -6.4, drift: 22 },
  { x: '86%', y: '42%', size: 5, dur: 10, delay: -3.1, drift: 16 },
  { x: '45%', y: '76%', size: 3, dur: 13, delay: -8.2, drift: 20 },
  { x: '58%', y: '12%', size: 4, dur: 10.5, delay: -5.5, drift: 24 },
  { x: '92%', y: '74%', size: 5, dur: 9.5, delay: -7.1, drift: 14 }
]

let timer = null
let textIndex = 0
let charIndex = currentText.value.length
let isDeleting = true
let scrollListener = null

function tick() {
  const fullText = texts.value[textIndex]
  if (!fullText) return

  if (isDeleting) {
    currentText.value = fullText.slice(0, charIndex - 1)
    charIndex--
  } else {
    currentText.value = fullText.slice(0, charIndex + 1)
    charIndex++
  }

  if (!isDeleting && charIndex === fullText.length) {
    isDeleting = true
    timer = setTimeout(tick, stayAfterType)
  } else if (isDeleting && charIndex === 0) {
    isDeleting = false
    textIndex = (textIndex + 1) % texts.value.length
    timer = setTimeout(tick, switchDelay)
  } else {
    timer = setTimeout(tick, isDeleting ? deleteSpeed : typeSpeed)
  }
}

// 重新接管打字机：首句完整显示 → 停顿 → 删除 → 下一句（与首屏语义一致）
function startTypewriter() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  textIndex = 0
  isDeleting = true
  currentText.value = texts.value[0] ?? ''
  charIndex = currentText.value.length
  isTyping.value = false

  // 单句没有循环可言；reduced-motion 停在首句（连光标也不闪）
  if (texts.value.length < 2) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  isTyping.value = true
  timer = setTimeout(tick, stayAfterType)
}

// 首页 full 状态才挂滚动监听：滚过 20px → two-thirds，写 session 并通知 Navbar。
// reduced-motion 也要挂：状态照样要切（否则 Navbar 一直不出来），只是 CSS 过渡被关掉
function syncScrollListener() {
  if (scrollListener) {
    window.removeEventListener('scroll', scrollListener)
    scrollListener = null
  }
  if (!isHome.value || bannerState.value !== 'full') return

  scrollListener = () => {
    if (window.scrollY <= 20) return
    bannerState.value = 'two-thirds'
    uiStore.setHomeHeroCollapsed(true)
    if (scrollListener) {
      window.removeEventListener('scroll', scrollListener)
      scrollListener = null
    }
  }
  window.addEventListener('scroll', scrollListener, { passive: true })
}

function scrollToContent() {
  window.scrollTo({ top: 100, behavior: 'smooth' })
}

// 软导航后：从新页 PageFrame 的 data 读状态/文案组，改 data-state 触发 CSS 过渡。
// after-swap 在浏览器绘制前跑；banner 是持久化的同一个 DOM，过渡从旧状态开始。
// **必须查 document 里的 .page-frame，不能查 rootEl.closest()**：after-swap 时持久化
// 的 header 还挂在旧页 frame 下，closest 会读到旧状态（实踩：首页 full 进电台时
// 刊头停在 900px 不收）。page-load 再补一次，覆盖 header 被搬进新 frame 之后的时机。
function onRouteSwap() {
  year.value = new Date().getFullYear()
  const frame = document.querySelector('.page-frame')
  const home = frame?.getAttribute('data-banner-home') === 'true'
  const pageState = frame?.getAttribute('data-banner-state') || 'half'
  const nextVariant = frame?.getAttribute('data-banner-variant') ?? ''

  isHome.value = home
  bannerState.value = home
    ? (uiStore.homeHeroCollapsed ? 'two-thirds' : 'full')
    : pageState

  if (nextVariant !== variantKey.value) {
    variantKey.value = nextVariant
    startTypewriter()
  }
  syncScrollListener()
}

onMounted(() => {
  year.value = new Date().getFullYear()
  // 老访客：首帧已由 html[data-hero-collapsed] 的 CSS 镜像成 2/3，这里把状态
  // 真值补上（计算值相同，不会补播 0.8s 动画）
  if (isHome.value && uiStore.homeHeroCollapsed) bannerState.value = 'two-thirds'

  syncScrollListener()
  startTypewriter()
  document.addEventListener('astro:after-swap', onRouteSwap)
  document.addEventListener('astro:page-load', onRouteSwap)
})

onUnmounted(() => {
  if (timer) clearTimeout(timer)
  if (scrollListener) window.removeEventListener('scroll', scrollListener)
  document.removeEventListener('astro:after-swap', onRouteSwap)
  document.removeEventListener('astro:page-load', onRouteSwap)
})
</script>
<style scoped>
/* 状态机（根节点 data-state）：
   half = 其他页 420px；two-thirds = 首页折叠 2/3；full = 首页 100svh；
   none = 收起（电台页）：高度 0 + 透明度 0。高度/透明度走同一条过渡 */
.banner {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 420px;
  overflow: hidden;
  transition: height 0.8s cubic-bezier(0.25, 0.8, 0.25, 1), opacity 0.5s ease;
}

.banner[data-state='two-thirds'] {
  height: max(calc(100svh / 3 * 2), 360px);
}

.banner[data-state='full'] {
  height: 100vh;
  height: 100svh;
}

.banner[data-state='none'] {
  height: 0;
  opacity: 0;
  pointer-events: none;
}

/* 压暗层：垂直暗角 + 居中径向暗角（按氛围时段换色，保持不变） */
.banner::before {
  content: '';
  position: absolute;
  z-index: 1;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(8, 28, 19, .12), transparent 42%, rgba(8, 28, 19, .28)),
    radial-gradient(circle at 50% 42%, transparent 0, rgba(8, 28, 19, .2) 100%);
  pointer-events: none;
}

[data-period="dawn"] .banner::before {
  background:
    linear-gradient(180deg, rgba(10, 28, 26, .14), transparent 42%, rgba(10, 26, 28, .30)),
    radial-gradient(circle at 50% 42%, transparent 0, rgba(8, 22, 26, .22) 100%);
}

[data-period="dusk"] .banner::before {
  background:
    linear-gradient(180deg, rgba(26, 24, 12, .13), transparent 42%, rgba(34, 24, 10, .32)),
    radial-gradient(circle at 50% 42%, transparent 0, rgba(28, 20, 10, .22) 100%);
}

[data-period="night"] .banner::before {
  background:
    linear-gradient(180deg, rgba(6, 14, 26, .18), transparent 42%, rgba(4, 10, 22, .42)),
    radial-gradient(circle at 50% 42%, transparent 0, rgba(6, 12, 24, .30) 100%);
}

/* 左重右轻的横向压暗：文案从居中改到左侧后，左边需要更深的底才能压住照片 */
.banner::after {
  content: '';
  position: absolute;
  z-index: 1;
  inset: 0;
  background: linear-gradient(90deg,
      rgba(6, 20, 14, .58) 0%,
      rgba(6, 20, 14, .24) 40%,
      rgba(6, 20, 14, 0) 66%);
  pointer-events: none;
}

.bg {
  position: absolute;
  z-index: 0;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-image: url('@/assets/img/banner2.webp');
  background-size: cover;
  background-position: center;
  filter: brightness(0.72) saturate(0.92) hue-rotate(0deg);
  transform: scale(1.015);
  transition: filter 1.2s ease;
}

/* 全屏态顶部对齐（与原来 HomeHero 的展开态一致） */
.banner[data-state='full'] .bg {
  background-position: top center;
}

[data-period="dawn"] .bg {
  filter: brightness(0.70) saturate(0.88) hue-rotate(-6deg);
}

[data-period="day"] .bg {
  filter: brightness(0.72) saturate(0.92) hue-rotate(0deg);
}

[data-period="dusk"] .bg {
  filter: brightness(0.66) saturate(0.96) hue-rotate(14deg);
}

[data-period="night"] .bg {
  filter: brightness(0.44) saturate(0.82) hue-rotate(-12deg);
}

/* ===== 萤火虫 ===== */
.fireflies {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

.fireflies i {
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  background: radial-gradient(circle,
      rgba(226, 255, 208, .95) 0%,
      rgba(158, 232, 136, .55) 45%,
      rgba(120, 210, 110, 0) 72%);
  box-shadow: 0 0 10px 3px rgba(170, 240, 150, .28);
  opacity: .2;
  animation: firefly-float var(--dur) ease-in-out infinite;
  animation-delay: var(--delay);
}

@keyframes firefly-float {
  0%, 100% {
    transform: translate3d(0, 0, 0) scale(.8);
    opacity: .12;
  }
  35% {
    transform: translate3d(calc(var(--drift) * .6), calc(var(--drift) * -1.4), 0) scale(1);
    opacity: .9;
  }
  70% {
    transform: translate3d(var(--drift), calc(var(--drift) * -.4), 0) scale(.9);
    opacity: .3;
  }
}

/* ===== 文案列 + 播放器列 ===== */
.content {
  position: relative;
  z-index: 4;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 48px;
  max-width: 1320px;
  margin: 0 auto;
  padding: 76px var(--page-padding) 104px;
  transition: padding-top 0.8s cubic-bezier(0.25, 0.8, 0.25, 1);
}

/* 全屏态 Navbar 隐藏，文案不需要让位 */
.banner[data-state='full'] .content {
  padding-top: 0;
}

.copy {
  min-width: 0;
  max-width: 620px;
}

.kicker {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 18px;
  color: rgba(226, 246, 222, .78);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: .24em;
  text-shadow: 0 1px 8px rgba(0, 0, 0, .4);
}

.kicker-icon {
  flex: 0 0 auto;
  font-size: 14px;
  color: rgba(190, 235, 170, .92);
}

.kicker-rule {
  flex: 0 0 64px;
  height: 1px;
  background: linear-gradient(90deg, rgba(226, 246, 222, .45), transparent);
}

.site-title {
  margin: 0;
  color: rgba(255, 253, 246, .97);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: clamp(40px, 4.6vw, 64px);
  font-style: italic;
  font-weight: 600;
  line-height: 1.12;
  letter-spacing: .01em;
  text-shadow: 0 6px 28px rgba(0, 0, 0, .38);
  transition: font-size 0.8s cubic-bezier(0.25, 0.8, 0.25, 1);
}

/* 2/3 折叠态字号收小（原 HomeHero.collapsed 的档位） */
.banner[data-state='two-thirds'] .site-title {
  font-size: clamp(32px, 3.4vw, 46px);
}

.subtitle {
  height: 1.35em;
  margin: 10px 0 0;
  display: flex;
  align-items: center;
  color: rgba(255, 250, 240, .95);
  font-family: 'LXGW WenKai', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: clamp(18px, 2.4vw, 34px);
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: .04em;
  text-shadow: 0 4px 18px rgba(0, 0, 0, .42);
  transition: font-size 0.8s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.banner[data-state='two-thirds'] .subtitle {
  font-size: clamp(16px, 1.8vw, 26px);
}

.cursor {
  display: inline-block;
  width: 2px;
  height: .9em;
  margin-left: 8px;
  background-color: rgba(255, 250, 240, .9);
  box-shadow: 0 0 8px rgba(255, 250, 240, .5);
  animation: blink 1s step-end infinite;
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

.rule {
  display: block;
  width: 100%;
  max-width: 320px;
  height: 1px;
  margin: 20px 0 14px;
  background: linear-gradient(90deg, rgba(255, 255, 255, .32), rgba(255, 255, 255, 0));
}

.tagline {
  margin: 0;
  color: rgba(255, 255, 255, .64);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 13px;
  letter-spacing: .08em;
  text-shadow: 0 2px 10px rgba(0, 0, 0, .4);
}

/* ===== 波浪（四层位移与配色保持原样，只把层叠顺序写清楚） ===== */
.waves {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 140px;
  z-index: 3;
  pointer-events: none;
  transition: opacity 0.5s ease 0.2s;
}

/* 全屏态隐藏波浪（原 HomeHero 展开态的行为），折叠/其他态淡入 */
.banner[data-state='full'] .waves {
  opacity: 0;
}

.wave {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 200%;
  height: 100%;
  animation: waveMove linear infinite;
}

.wave path {
  fill: var(--wave-color);
}

.wave-1 {
  --wave-color: var(--wave-1-color);
  bottom: -20px;
  height: 140px;
  opacity: 0.35;
  animation-duration: 14s;
}

.wave-2 {
  --wave-color: var(--wave-2-color);
  bottom: -10px;
  height: 120px;
  opacity: 0.45;
  animation-duration: 11s;
  animation-delay: -3s;
}

.wave-3 {
  --wave-color: var(--wave-3-color);
  bottom: 0;
  height: 100px;
  opacity: 0.55;
  animation-duration: 8s;
  animation-delay: -2s;
}

.wave-4 {
  --wave-color: var(--wave-4-color);
  bottom: 0;
  height: 80px;
  opacity: 1;
  animation-duration: 6s;
  animation-delay: -1s;
}

@keyframes waveMove {
  0% { transform: translateX(0); }
  100% { transform: translateX(-50%); }
}

/* ===== 全屏态滚动提示（原 HomeHero 的 SCROLL TO EXPLORE） ===== */
.scroll-hint {
  position: absolute;
  bottom: 34px;
  left: 50%;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(1320px, 100%);
  padding-left: var(--page-padding);
  transform: translateX(-50%);
  color: rgba(255, 255, 255, .62);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 10px;
  letter-spacing: .28em;
  opacity: 0;
  pointer-events: none;
  cursor: pointer;
  transition: opacity .5s ease, color .2s ease;
}

.banner[data-state='full'] .scroll-hint {
  opacity: 1;
  pointer-events: auto;
}

.scroll-hint:hover {
  color: rgba(255, 255, 255, .9);
}

.hint-arrow {
  width: 8px;
  height: 8px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
  animation: bounce 1.6s ease-in-out infinite;
}

@keyframes bounce {
  0%, 100% { transform: rotate(45deg) translate(0, 0); }
  50% { transform: rotate(45deg) translate(3px, 3px); }
}

/* ===== 老访客首帧：html[data-hero-collapsed] 把 full 直接镜像成 2/3 =====
   只作用于 data-state='full'（首页首帧）；水合后状态翻到 two-thirds 时数值相同，
   不会补播 0.8s 折叠动画。整个选择器包 :global()，避免 Vue scoped 混用塌缩 */
:global(html[data-hero-collapsed] .banner[data-state='full']) {
  height: max(calc(100svh / 3 * 2), 360px);
  transition: none;
}

:global(html[data-hero-collapsed] .banner[data-state='full'] .content) {
  padding-top: 76px;
  transition: none;
}

:global(html[data-hero-collapsed] .banner[data-state='full'] .site-title) {
  font-size: clamp(32px, 3.4vw, 46px);
  transition: none;
}

:global(html[data-hero-collapsed] .banner[data-state='full'] .subtitle) {
  font-size: clamp(16px, 1.8vw, 26px);
  transition: none;
}

:global(html[data-hero-collapsed] .banner[data-state='full'] .waves) {
  opacity: 1;
  transition: none;
}

:global(html[data-hero-collapsed] .banner[data-state='full'] .scroll-hint) {
  opacity: 0;
  pointer-events: none;
  transition: none;
}

/* ===== 响应式 ===== */
/* 面板与刊头同生共死：≤768 刊头整体隐藏（PageFrame），769 起 HeroPlayer 仍在。
   ≤1024 只收紧间距；copy 的 max-width 100% 仍由 flex 与 340px 面板分宽度。 */
@media (max-width: 1024px) {
  .content {
    gap: 32px;
  }

  .copy {
    max-width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fireflies,
  .hint-arrow {
    display: none;
  }

  .banner,
  .content,
  .site-title,
  .subtitle,
  .waves,
  .scroll-hint {
    transition: none;
  }
}
</style>
