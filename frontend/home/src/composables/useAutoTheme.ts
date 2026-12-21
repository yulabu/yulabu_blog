/**
 * 自动主题（浏览器行为）：未手动保存主题时，按本地时间在 06:00/18:00 边界自动切换；
 * 标签页重新可见时立即校准并重新排程。手动选择优先，自动切换不写 localStorage。
 */
import { useUiStore } from '@/stores/ui'
import { THEME_KEY, msUntilNextThemeBoundary, timeThemeAt } from '@/utils/theme'

function hasManualTheme(): boolean {
  try {
    const raw = localStorage.getItem(THEME_KEY)
    return raw === 'light' || raw === 'dark'
  } catch {
    return false
  }
}

export function useAutoTheme() {
  const uiStore = useUiStore()
  let timer: ReturnType<typeof setTimeout> | null = null
  let started = false

  function applyIfAuto() {
    if (hasManualTheme()) return
    uiStore.applyAutoTheme(timeThemeAt())
  }

  function schedule() {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      applyIfAuto()
      schedule()
    }, msUntilNextThemeBoundary())
  }

  function handleVisibility() {
    if (document.hidden) return
    applyIfAuto()
    schedule()
  }

  function start() {
    // 软导航后 Layout 会重复调用：只校准一次当前主题，不重开定时器
    if (started) {
      applyIfAuto()
      return
    }
    started = true
    applyIfAuto()
    schedule()
    document.addEventListener('visibilitychange', handleVisibility)
  }

  function stop() {
    if (!started) return
    started = false
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    document.removeEventListener('visibilitychange', handleVisibility)
  }

  return { start, stop }
}
