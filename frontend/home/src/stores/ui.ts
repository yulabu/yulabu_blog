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

function toggleTheme() {
  setTheme(theme.value === 'light' ? 'dark' : 'light')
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
