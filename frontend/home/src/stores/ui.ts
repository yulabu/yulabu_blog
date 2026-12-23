import { ref, reactive } from 'vue'
import { THEME_KEY, timeThemeAt, type Theme } from '@/utils/theme'

// Astro SSR 渲染岛组件时无 window/localStorage，读取需降级
const hasWindow = typeof window !== 'undefined'

// 与首帧内联脚本同一规则：手动选择优先，否则按本地时间 06:00–18:00 自动定
function readInitialTheme(): Theme {
  if (!hasWindow) return 'light'
  try {
    const raw = localStorage.getItem(THEME_KEY)
    if (raw === 'light' || raw === 'dark') return raw
  } catch {
    /* 无 localStorage 时按时间 */
  }
  return timeThemeAt()
}

/**
 * 跨岛共享状态：模块级 ref 是同一份 ESM 模块图的单例，同页所有岛共享。
 *   stores/      跨岛共享的**状态**
 *   composables/ 组件/脚本级的**行为**
 *   utils/       纯函数
 * 三条纪律：只在客户端写、模块顶层不碰 window/localStorage、SSR 首帧不读。
 */

/** 主题按钮挂在 Navbar / 侧边快捷栏，消费方在别的岛（文章页 md-editor 暗色） */
const theme = ref<Theme>(readInitialTheme())

/** 右侧音乐面板开关：快捷栏音乐按钮写，MusicPlayer 岛读 */
const musicPanelOpen = ref(false)

function setTheme(value: Theme) {
  theme.value = value
  if (!hasWindow) return
  localStorage.setItem(THEME_KEY, value)
  document.documentElement.setAttribute('data-theme', value)
}

let themeTransitioning = false
let shimmerRaf = 0

/**
 * 仅驱动背景图的 SVG 热浪/微风扭曲滤镜（scale: 0 → 16 → 0），
 * 静止时保持 scale=0 且不挂 filter，零常驻性能开销。
 */
function runSceneShimmer(duration: number, onMidpoint: () => void) {
  const disp = document.getElementById('scene-shimmer-disp')
  const turb = document.getElementById('scene-shimmer-turb')
  const root = document.documentElement
  if (shimmerRaf) cancelAnimationFrame(shimmerRaf)

  if (!disp || !turb) {
    onMidpoint()
    root.classList.remove('theme-transitioning')
    themeTransitioning = false
    return
  }

  let flipped = false
  const start = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / duration)
    // 正弦包络：起落轻柔，中段像微风拂过时的极轻热浪折射
    const wave = Math.sin(t * Math.PI)
    const scale = (wave * wave * 8).toFixed(2)
    const freqX = (0.01 + t * 0.005).toFixed(4)
    const freqY = (0.038 + wave * 0.012).toFixed(4)
    disp.setAttribute('scale', scale)
    turb.setAttribute('baseFrequency', `${freqX} ${freqY}`)

    // 在折射最柔的波峰处切换昼夜，背景像从热浪里缓缓晕开变换
    if (!flipped && t >= 0.44) {
      flipped = true
      onMidpoint()
    }

    if (t < 1) {
      shimmerRaf = requestAnimationFrame(tick)
    } else {
      disp.setAttribute('scale', '0')
      turb.setAttribute('baseFrequency', '0.011 0.042')
      root.classList.remove('theme-transitioning')
      themeTransitioning = false
      shimmerRaf = 0
    }
  }
  shimmerRaf = requestAnimationFrame(tick)
}

function toggleTheme(_event?: MouseEvent) {
  const next: Theme = theme.value === 'light' ? 'dark' : 'light'
  if (!hasWindow) {
    setTheme(next)
    return
  }

  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (prefersReduced || themeTransitioning) {
    setTheme(next)
    return
  }

  themeTransitioning = true
  document.documentElement.classList.add('theme-transitioning')
  runSceneShimmer(820, () => {
    setTheme(next)
  })
}

/** 按时间自动切主题：只同步内存状态与页面属性，不写 localStorage（不算手动选择） */
function applyAutoTheme(value: Theme) {
  theme.value = value
  if (!hasWindow) return
  document.documentElement.setAttribute('data-theme', value)
}

function toggleMusicPanel() {
  musicPanelOpen.value = !musicPanelOpen.value
}

function closeMusicPanel() {
  musicPanelOpen.value = false
}

// reactive 包装：模板里写 uiStore.theme 不需要 .value（与改前 pinia 的用法一致）
const uiStore = reactive({
  theme,
  musicPanelOpen,
  setTheme,
  toggleTheme,
  applyAutoTheme,
  toggleMusicPanel,
  closeMusicPanel
})

export function useUiStore() {
  return uiStore
}
