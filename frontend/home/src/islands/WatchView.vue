<template>
  <main class="watch-view">
    <GlassPanel class="watch-toolbar" data-stage-role="core">
      <div class="watch-tabs" role="tablist" aria-label="追番状态筛选">
        <button
          v-for="tab in tabs"
          :key="tab.value"
          type="button"
          role="tab"
          :aria-selected="activeStatus === tab.value"
          class="watch-tab"
          :class="{ 'is-active': activeStatus === tab.value }"
          @click="selectStatus(tab.value)"
        >
          <span>{{ tab.label }}</span>
          <span class="watch-tab__count">{{ stats[tab.value] }}</span>
        </button>
      </div>

      <span class="watch-summary">
        <template v-if="!enabled">尚未配置 B 站 UID</template>
        <template v-else>共 {{ stats[activeStatus] }} 部</template>
      </span>
    </GlassPanel>

    <div v-if="loading" class="watch-grid">
      <div v-for="n in 10" :key="n" class="watch-skeleton">
        <Skeleton variant="card" :count="1" :height="270" />
      </div>
    </div>

    <GlassPanel v-else-if="error" class="watch-state">
      <ContentState
        kind="error"
        size="page"
        icon="material-symbols:cloud-off-rounded"
        retry-text="重新加载"
        @retry="fetchList(page, activeStatus)"
      >
        {{ error }}
      </ContentState>
    </GlassPanel>

    <GlassPanel v-else-if="!enabled" class="watch-state">
      <ContentState
        size="page"
        icon="material-symbols:tv"
      >
        还没有配置 B 站 UID，在服务端 <code>.env</code> 中填入 <code>BILI_UID</code> 后即可自动展示追番列表。
      </ContentState>
    </GlassPanel>

    <GlassPanel v-else-if="!items.length" class="watch-state">
      <ContentState
        size="page"
        icon="material-symbols:tv"
        :retry-text="activeStatus !== 'all' ? '查看全部' : ''"
        @retry="selectStatus('all')"
      >
        {{ emptyText }}
      </ContentState>
    </GlassPanel>

    <template v-else>
      <div class="watch-grid">
        <WatchCard
          v-for="item in items"
          :key="item.id"
          :item="item"
          @select="selected = $event"
        />
      </div>

      <Pagination
        v-if="totalPages > 1"
        :page="page"
        :total-pages="totalPages"
        @update:page="changePage"
      />
    </template>

    <WatchDetailDialog
      v-if="selected"
      :item="selected"
      @close="selected = null"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  getWatches,
  WATCH_PAGE_SIZE,
  type WatchItem,
  type WatchListResponse,
  type WatchStats,
  type WatchStatus
} from '@/api/watch'
import ContentState from '@/components/ui/ContentState.vue'
import GlassPanel from '@/components/ui/GlassPanel.vue'
import Pagination from '@/components/ui/Pagination.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import WatchCard from '@/components/watch/WatchCard.vue'
import WatchDetailDialog from '@/components/watch/WatchDetailDialog.vue'

const props = defineProps<{
  initialData?: WatchListResponse | null
}>()

const tabs: { value: WatchStatus; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'doing', label: '在看' },
  { value: 'done', label: '看过' },
  { value: 'wish', label: '想看' }
]

const emptyStats = (): WatchStats => ({ all: 0, doing: 0, done: 0, wish: 0 })

const hasInitial = Boolean(props.initialData)
const enabled = ref(props.initialData?.enabled ?? true)
const items = ref<WatchItem[]>(props.initialData?.items ?? [])
const total = ref(props.initialData?.total ?? 0)
const page = ref(props.initialData?.page ?? 1)
const pageSize = ref(props.initialData?.pageSize ?? WATCH_PAGE_SIZE)
const stats = ref<WatchStats>(props.initialData?.stats ?? emptyStats())
const activeStatus = ref<WatchStatus>('all')
const loading = ref(!hasInitial)
const error = ref('')
const selected = ref<WatchItem | null>(null)

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))

const emptyText = computed(() => {
  if (activeStatus.value === 'doing') return '目前没有正在追的番。'
  if (activeStatus.value === 'done') return '还没有标记为「看过」的番。'
  if (activeStatus.value === 'wish') return '想看清单还是空的。'
  return '暂未获取到追番记录，请确认 B 站「公开我的追番/追剧」已开启。'
})

let requestSeq = 0

async function fetchList(nextPage: number, status: WatchStatus) {
  const seq = ++requestSeq
  loading.value = true
  error.value = ''
  try {
    const res = await getWatches(nextPage, status, WATCH_PAGE_SIZE)
    if (seq !== requestSeq) return
    enabled.value = res.enabled
    items.value = res.items
    total.value = res.total
    page.value = res.page
    pageSize.value = res.pageSize
    stats.value = res.stats
  } catch (err) {
    if (seq !== requestSeq) return
    error.value = err instanceof Error && err.message ? err.message : '追番列表加载失败，请稍后重试'
  } finally {
    if (seq === requestSeq) {
      loading.value = false
    }
  }
}

function selectStatus(status: WatchStatus) {
  if (status === activeStatus.value) return
  activeStatus.value = status
  fetchList(1, status)
}

function changePage(nextPage: number) {
  if (nextPage === page.value) return
  fetchList(nextPage, activeStatus.value)
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

onMounted(() => {
  // SSR 首屏失败（initialData 为空）时退化为客户端拉取
  if (!hasInitial) {
    fetchList(1, 'all')
  }
})
</script>

<style scoped>
.watch-view {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.watch-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 16px;
  padding: 12px 16px;
}

.watch-tabs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.watch-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--color-text);
  font-family: var(--font-ui);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
}

.watch-tab:hover:not(.is-active) {
  background: rgba(var(--color-primary-rgb), 0.08);
  color: var(--color-heading);
}

.watch-tab.is-active {
  background: var(--color-primary);
  color: #fff;
  font-weight: 600;
  box-shadow: 0 4px 12px -4px rgba(var(--color-primary-rgb), 0.5);
}

[data-theme='dark'] .watch-tab.is-active {
  color: var(--bg-page);
}

.watch-tab__count {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}

.watch-summary {
  font-family: var(--font-ui);
  font-size: 12.5px;
  color: var(--color-muted);
  white-space: nowrap;
}

.watch-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 18px;
}

.watch-skeleton {
  border-radius: var(--radius-card);
  overflow: hidden;
}

.watch-state {
  padding: 12px;
}

@media (max-width: 1024px) {
  .watch-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
  }
}

@media (max-width: 768px) {
  .watch-toolbar {
    padding: 11px 12px;
  }

  .watch-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  .watch-summary {
    width: 100%;
    padding-left: 4px;
  }
}

@media (max-width: 480px) {
  .watch-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .watch-tab {
    height: 32px;
    padding: 0 11px;
    font-size: 13px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .watch-tab {
    transition: none;
  }
}
</style>
