<template>
  <main class="cd-page">
    <Skeleton v-if="loading" variant="card" :count="3" />

    <ContentState
      v-else-if="error"
      kind="error"
      size="page"
      retry-text="重新加载"
      @retry="loadFirstPaint"
    >
      {{ error }}
    </ContentState>

    <ContentState v-else-if="columns.length === 0" kind="empty" size="page">
      暂无专栏
    </ContentState>

    <!-- CD 收藏架：桌面最多 4 列、不足 4 张时按实际张数居中成一整条架；
         窄屏 2 列。行尾 ghost 补位格把架板拼成整条，按断点决定显隐 -->
    <div v-else class="cd-shelf" :style="{ '--shelf-cols': deskCols }">
      <!-- 槽位类挂在包裹 div 上：CdCase 根是 v-if + <component :is> 链，
           透传 class 在 SSR 与客户端不一致会引发水合失配 -->
      <div v-for="(slot, i) in slots" :key="slot.key" class="cd-slot" :class="slotClass(i)">
        <CdCase :column="slot.column" :ghost="!slot.column" />
      </div>
    </div>
  </main>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { getColumns } from '@/api/column'
import { createSilentSync } from '@/utils/liveData'
import ContentState from '@/components/ui/ContentState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import CdCase from '@/components/columns/CdCase.vue'

const props = defineProps({
  // 构建期烘焙的专栏列表（columns/index.astro 注入），页面必定传入（取数失败传空数组）。
  // 不写 default：Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
  initialColumns: { type: Array }
})

// 有烘焙数据就直接渲染 → 预渲染 HTML 里就有整面收藏架，首屏不闪「加载中」
const columns = ref(props.initialColumns || [])
const loading = ref(!columns.value.length)
const error = ref('')

// post_count 随发文变化，指纹必须带上，否则新文章不会反映到铭牌数量上
function fingerprintOf(list) {
  return (list ?? []).map((c) => `${c.id}:${c.post_count}`).join(',')
}

const silentSync = createSilentSync({
  baked: fingerprintOf(props.initialColumns),
  load: () => getColumns(),
  key: fingerprintOf,
  apply: (list) => {
    columns.value = list
  }
})

const MOBILE_COLS = 2

// 桌面列数：不足 4 张就按实际张数排，整条架居中，不再留出一截空板
const deskCols = computed(() => Math.max(1, Math.min(4, columns.value.length)))

// 两个断点各自需要的补位格数（把最后一层架补满）
const deskGhosts = computed(() => {
  const n = columns.value.length
  return (deskCols.value - (n % deskCols.value)) % deskCols.value
})
const mobileGhosts = computed(() => columns.value.length % MOBILE_COLS)

const slots = computed(() => {
  const ghosts = Math.max(deskGhosts.value, mobileGhosts.value)
  return [
    ...columns.value.map((column) => ({ key: column.id, column })),
    ...Array.from({ length: ghosts }, (_, i) => ({ key: `ghost-${i}`, column: null }))
  ]
})

// 每层架的首尾格给圆角收边；某断点用不到的补位格在该断点隐藏
function slotClass(i) {
  const n = columns.value.length
  const d = deskCols.value
  return {
    'slot--hide-d': i >= n + deskGhosts.value,
    'slot--hide-m': i >= n + mobileGhosts.value,
    'slot--start-d': i % d === 0,
    'slot--end-d': i % d === d - 1,
    'slot--start-m': i % MOBILE_COLS === 0,
    'slot--end-m': i % MOBILE_COLS === MOBILE_COLS - 1
  }
}

// 客户端兜底取数（烘焙数据缺席时）：失败落在页面上的失败态里，可重试
async function loadFirstPaint() {
  loading.value = true
  error.value = ''
  try {
    columns.value = await getColumns()
  } catch (e) {
    error.value = '专栏加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (props.initialColumns.length) silentSync()
  else loadFirstPaint()
})
</script>

<style scoped>
.cd-page {
  width: 100%;
  padding: 6px 0 28px;
}

/* ---- 收藏架：格子间不留缝，铭牌板条靠相邻格子拼接成整条；
     row-gap 是上下两层架之间的墙面呼吸空隙。单格宽沿用 4 列满架时的 280px ---- */
.cd-shelf {
  display: grid;
  grid-template-columns: repeat(var(--shelf-cols, 4), minmax(0, 1fr));
  row-gap: 46px;
  width: 100%;
  max-width: calc(var(--shelf-cols, 4) * 280px);
  margin-inline: auto;
}

.cd-slot {
  min-width: 0;
}

@media (min-width: 769px) {
  .slot--hide-d {
    display: none;
  }

  .slot--start-d :deep(.cd-label) {
    border-top-left-radius: 6px;
    border-bottom-left-radius: 6px;
  }

  .slot--end-d :deep(.cd-label) {
    border-top-right-radius: 6px;
    border-bottom-right-radius: 6px;
  }
}

@media (max-width: 768px) {
  .cd-shelf {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 36px;
    max-width: none;
  }

  .slot--hide-m {
    display: none;
  }

  .slot--start-m :deep(.cd-label) {
    border-top-left-radius: 6px;
    border-bottom-left-radius: 6px;
  }

  .slot--end-m :deep(.cd-label) {
    border-top-right-radius: 6px;
    border-bottom-right-radius: 6px;
  }
}
</style>
