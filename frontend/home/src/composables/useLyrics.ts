import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getTrackLyric } from '@/api/music'
import { useMusicStore } from '@/stores/music'
import { findLyricIndex, parseLrc, type LyricLine } from '@/utils/lyric'

export type LyricState = 'idle' | 'loading' | 'ready' | 'empty' | 'error'

/**
 * 电台页歌词：跟随 store 的当前曲目/当前台懒取歌词，解析成时间轴并算出当前行。
 *
 * 只在客户端请求（挂载后才 load）：SSR 首帧与预渲染 HTML 都是 idle 占位，
 * 避免服务端取数与水合不一致。切歌/切台用 token 丢弃过期响应；
 * 歌词是装饰，失败只进 error 态，不影响播放。
 */
export function useLyrics() {
  const musicStore = useMusicStore()

  const lines = ref<LyricLine[]>([])
  const state = ref<LyricState>('idle')
  const mounted = ref(false)
  let token = 0

  async function load(
    trackId: number | undefined,
    stationId: number | undefined,
    playlistState: typeof musicStore.playlistState,
  ) {
    const current = ++token

    if (!trackId) {
      lines.value = []
      state.value = playlistState === 'error' ? 'empty' : 'idle'
      return
    }

    state.value = 'loading'
    lines.value = []

    try {
      const data = await getTrackLyric(trackId, stationId)
      if (current !== token) return

      const parsed = parseLrc(data.lrc)
      lines.value = parsed
      state.value = parsed.length ? 'ready' : 'empty'
    } catch {
      if (current !== token) return
      lines.value = []
      state.value = 'error'
    }
  }

  onMounted(() => {
    mounted.value = true
    void load(
      musicStore.currentTrack.remoteId,
      musicStore.currentStation?.id,
      musicStore.playlistState,
    )
  })

  watch(
    [
      () => musicStore.currentTrack.remoteId,
      () => musicStore.currentStation?.id,
      () => musicStore.playlistState,
    ],
    ([trackId, stationId, playlistState]) => {
      if (!mounted.value) return
      void load(trackId, stationId, playlistState)
    }
  )

  const currentIndex = computed(() => findLyricIndex(lines.value, musicStore.currentTime))

  onBeforeUnmount(() => {
    token += 1
  })

  return { lines, state, currentIndex }
}
