<template>
  <div class="visit-log-page">
    <!-- 顶部联动栏 -->
    <div class="control-bar">
      <div class="range-tabs" role="tablist" aria-label="时间范围">
        <button
          v-for="tab in rangeTabs"
          :key="tab.value"
          type="button"
          role="tab"
          :aria-selected="dateRange === tab.value"
          class="range-tab"
          :class="{ active: dateRange === tab.value }"
          @click="onDateRangeChange(tab.value)"
        >
          {{ tab.label }}
        </button>
      </div>

      <div class="control-actions">
        <button
          type="button"
          class="toggle-pill"
          :class="{ active: excludeBot }"
          :aria-pressed="excludeBot"
          @click="onToggleExcludeBot"
        >
          <AppIcon icon="material-symbols:smart-toy-outline" class="pill-icon" />
          排除爬虫
        </button>

        <AdminButton
          variant="secondary"
          :disabled="isRefreshing"
          @click="onRefreshAll"
        >
          <AppIcon icon="material-symbols:refresh" class="btn-icon" />
          刷新
        </AdminButton>

        <AdminButton
          v-if="canClearVisits"
          variant="danger"
          :loading="clearing"
          @click="onClearAll"
        >
          <AppIcon v-if="!clearing" icon="material-symbols:delete-sweep-outline" class="btn-icon" />
          清空明细
        </AdminButton>
      </div>
    </div>

    <!-- KPI 概览行 -->
    <div class="kpi-row">
      <div class="kpi-card">
        <div class="kpi-icon">
          <AppIcon icon="material-symbols:visibility-outline" />
        </div>
        <div class="kpi-body">
          <div class="kpi-label">时段浏览量</div>
          <div class="kpi-value">{{ formatKpi(overview?.periodPV) }}</div>
          <div class="kpi-sub">{{ rangeLabel }}{{ excludeBot ? ' · 已排除爬虫' : '' }}</div>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-icon">
          <AppIcon icon="material-symbols:person-outline" />
        </div>
        <div class="kpi-body">
          <div class="kpi-label">时段独立访客</div>
          <div class="kpi-value">{{ formatKpi(overview?.periodUV) }}</div>
          <div class="kpi-sub">{{ rangeLabel }}{{ excludeBot ? ' · 已排除爬虫' : '' }}</div>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-icon">
          <AppIcon icon="material-symbols:today-outline" />
        </div>
        <div class="kpi-body">
          <div class="kpi-label">今日实时</div>
          <div class="kpi-value">{{ formatKpi(overview?.todayPV) }}</div>
          <div class="kpi-sub">独立访客 {{ formatKpi(overview?.todayUV) }}</div>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-icon">
          <AppIcon icon="material-symbols:bar-chart-outline" />
        </div>
        <div class="kpi-body">
          <div class="kpi-label">
            <span>历史累计</span>
            <AdminTooltip content="各自然日去重 UV 之和，含今日实时数据">
              <span class="kpi-help" tabindex="0" aria-label="统计口径说明">
                <AppIcon icon="material-symbols:help-outline" />
              </span>
            </AdminTooltip>
          </div>
          <div class="kpi-value">{{ formatKpi(overview?.totalPV) }}</div>
          <div class="kpi-sub">独立访客 {{ formatKpi(overview?.totalUV) }}</div>
        </div>
      </div>
    </div>

    <!-- 趋势折线图 -->
    <VisitTrendChart
      :data="overview?.trend ?? []"
      :trend-days="trendDaysOverride ?? overview?.trendDays ?? fallbackTrendDays"
      :loading="overviewLoading"
      :error="overviewError"
      :exclude-bot="excludeBot"
      @retry="fetchOverview"
      @update:trend-days="onTrendDaysChange"
    />

    <!-- 三维洞察网格 -->
    <div class="insights-grid">
      <VisitBreakdownCard
        title="热门文章 Top 8"
        :subtitle="retentionHint"
        :items="topPostItems"
        :loading="overviewLoading"
        :error="overviewError"
        empty-text="暂无文章访问记录"
        @select="onSelectTopPost"
        @retry="fetchOverview"
      />

      <VisitBreakdownCard
        title="来源域名 Top 8"
        :subtitle="retentionHint"
        :items="topReferrerItems"
        :loading="overviewLoading"
        :error="overviewError"
        empty-text="暂无来源记录"
        @select="onSelectTopReferrer"
        @retry="fetchOverview"
      />

      <!-- 设备与浏览器分布 -->
      <section class="device-card">
        <div class="device-card-header">
          <h3 class="device-card-title">设备与浏览器分布</h3>
          <span v-if="retentionHint" class="device-card-subtitle">{{ retentionHint }}</span>
        </div>

        <div v-if="overviewLoading" class="device-state" role="status">
          <span class="device-spinner" aria-hidden="true"></span>
          <span>加载中...</span>
        </div>

        <div v-else-if="overviewError" class="device-state" role="alert">
          <p class="device-error-text">{{ overviewError }}</p>
          <AdminButton variant="primary" @click="fetchOverview">重试</AdminButton>
        </div>

        <div v-else-if="totalDeviceCount === 0 && topBrowsers.length === 0" class="device-state">
          暂无设备与浏览器数据
        </div>

        <div v-else class="device-content">
          <ul class="device-bars">
            <li v-for="entry in deviceRows" :key="entry.key" class="device-row">
              <div class="device-row-top">
                <span class="device-label">
                  <AppIcon :icon="entry.icon" class="device-icon" />
                  {{ entry.label }}
                </span>
                <span class="device-metrics">
                  <span class="device-pct">{{ entry.percent }}</span>
                  <span class="device-count">{{ entry.count.toLocaleString() }}</span>
                </span>
              </div>
              <div class="device-track" aria-hidden="true">
                <div class="device-fill" :style="{ width: entry.percent }" />
              </div>
            </li>
          </ul>

          <div v-if="topBrowsers.length > 0" class="browser-section">
            <div class="browser-section-title">Top 浏览器</div>
            <ul class="browser-list">
              <li v-for="item in topBrowsers" :key="`${item.device}-${item.name}`" class="browser-item">
                <span class="browser-item-name" :title="item.name">
                  <AppIcon :icon="deviceIcon(item.device)" class="device-icon" />
                  {{ item.name }}
                </span>
                <span class="browser-item-count">{{ item.pv.toLocaleString() }}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>

    <!-- 激活筛选芯片条 -->
    <div v-if="activeChips.length > 0" class="active-filters" aria-label="已启用筛选条件">
      <span class="active-filters-label">筛选：</span>
      <span v-for="chip in activeChips" :key="chip.key" class="filter-chip">
        <span class="filter-chip-text" :title="chip.label">{{ chip.label }}</span>
        <button
          type="button"
          class="filter-chip-close"
          :aria-label="`移除筛选：${chip.label}`"
          @click="chip.remove()"
        >
          <AppIcon icon="material-symbols:close" />
        </button>
      </span>
      <button type="button" class="clear-filters-btn" @click="clearAllFilters">
        清除全部
      </button>
    </div>

    <!-- 访问明细表格卡片 -->
    <AdminPageCard
      title="访问明细"
      :loading="loading"
      :error="error"
      :empty="!loading && !error && visits.length === 0"
      :empty-text="tableEmptyText"
      @retry="refresh"
    >
      <template #title-extra>
        <span v-if="!loading && !error" class="total-badge">
          共 {{ total.toLocaleString() }} 条记录
        </span>
      </template>

      <template #search>
        <AdminSearchBar
          v-model="searchInput"
          placeholder="搜索 IP、路径或来源..."
          @search="onSearch"
        />
      </template>

      <template #actions>
        <button
          type="button"
          class="toggle-pill"
          :class="{ active: onlyPost }"
          :aria-pressed="onlyPost"
          @click="onToggleOnlyPost"
        >
          仅文章页
        </button>
      </template>

      <AdminDataTable :columns="columns" :data="visits">
        <template #cell-createdAt="{ row }">
          <AdminDataTableCellText :title="formatDateTimeFull(row.createdAt)">
            {{ formatShortDateTime(row.createdAt) }}
          </AdminDataTableCellText>
        </template>

        <template #cell-postTitle="{ row }">
          <div v-if="row.postId" class="post-cell">
            <router-link
              :to="`/admin/posts/${row.postId}/edit`"
              class="post-edit-link"
              :title="`编辑文章：${postDisplayTitle(row.postId, row.postTitle)}`"
            >
              {{ postDisplayTitle(row.postId, row.postTitle) }}
            </router-link>
            <button
              type="button"
              class="inline-filter-btn"
              :title="`按文章「${postDisplayTitle(row.postId, row.postTitle)}」筛选`"
              @click="onFilterByPost(row.postId, row.postTitle || '')"
            >
              筛选
            </button>
          </div>
          <span v-else class="muted-text">—</span>
        </template>

        <template #cell-path="{ row }">
          <AdminDataTableCellText :title="row.path || '无路径'" class="path-cell">
            <code v-if="row.path" class="path-code">{{ row.path }}</code>
            <span v-else class="muted-text">—</span>
          </AdminDataTableCellText>
        </template>

        <template #cell-ip="{ row }">
          <button
            type="button"
            class="ip-filter-btn"
            :title="`按 IP ${row.ip} 筛选`"
            @click="onFilterByIp(row.ip)"
          >
            {{ row.ip }}
          </button>
        </template>

        <template #cell-referrer="{ row }">
          <div class="source-cell">
            <template v-if="!row.isInternalReferrer && row.referrer">
              <a
                :href="row.referrer"
                target="_blank"
                rel="noopener noreferrer"
                class="source-link"
                :title="row.referrer"
                @click.stop
              >
                {{ row.referrerLabel }}
              </a>
              <button
                type="button"
                class="inline-filter-btn"
                :title="`按来源 ${row.referrerLabel} 筛选`"
                @click="onFilterByReferrer(row.referrerKey)"
              >
                筛选
              </button>
            </template>
            <button
              v-else
              type="button"
              class="direct-filter-btn"
              :title="row.referrer || row.referrerLabel"
              @click="onFilterByReferrer(row.referrerKey || DIRECT_REFERRER_KEY)"
            >
              {{ row.referrerLabel || '直接访问 / 站内' }}
            </button>
          </div>
        </template>

        <template #cell-browser="{ row }">
          <AdminTooltip :content="row.userAgent || '无 User-Agent'">
            <span class="browser-cell" tabindex="0">
              <AppIcon :icon="deviceIcon(row.device)" class="device-icon" />
              <span class="browser-name">{{ row.browser || '未知' }}</span>
            </span>
          </AdminTooltip>
        </template>
      </AdminDataTable>

      <Pagination v-if="!loading && totalPages > 1" v-model:page="page" :total-pages="totalPages" />
    </AdminPageCard>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import AppIcon from '@/components/common/AppIcon.vue'
import AdminTooltip from '@/components/common/AdminTooltip.vue'
import AdminPageCard from '@/components/admin/AdminPageCard.vue'
import AdminSearchBar from '@/components/admin/AdminSearchBar.vue'
import AdminDataTable from '@/components/admin/AdminDataTable.vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import AdminDataTableCellText from '@/components/admin/data-table/AdminDataTableCellText.vue'
import Pagination from '@/components/common/Pagination.vue'
import VisitTrendChart from '@/components/admin/VisitTrendChart.vue'
import VisitBreakdownCard, { type BreakdownItem } from '@/components/admin/VisitBreakdownCard.vue'
import { useAuthStore } from '@/stores/auth'
import { useMessageBox } from '@/composables/useMessageBox'
import { useAdminList } from '@/composables/useAdminList'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { getAdminVisits, getVisitOverview, clearAllVisits } from '@/api/visit'
import { formatShortDateTime, formatDateTimeFull } from '@/utils/date'
import { readErrorMessage } from '@/utils/errorMessage'
import type {
  PaginatedVisitLogs,
  VisitDateRange,
  VisitDeviceType,
  VisitLog,
  VisitOverview
} from '@/types/api'

const DIRECT_REFERRER_KEY = '__direct__'
const DEFAULT_RANGE: VisitDateRange = '7days'
const VALID_RANGES = new Set<VisitDateRange>(['today', '7days', '30days', 'all'])

const rangeTabs: { label: string; value: VisitDateRange }[] = [
  { label: '今天', value: 'today' },
  { label: '近7天', value: '7days' },
  { label: '近30天', value: '30days' },
  { label: '全部', value: 'all' }
]

const columns = [
  { key: 'createdAt', label: '时间', class: 'col-time' },
  { key: 'postTitle', label: '文章', class: 'col-post' },
  { key: 'path', label: '路径', class: 'col-path' },
  { key: 'ip', label: 'IP', class: 'col-ip' },
  { key: 'referrer', label: '来源', class: 'col-source' },
  { key: 'browser', label: '浏览器', class: 'col-browser' }
]

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { confirm } = useMessageBox()

// 与后端 DELETE /api/admin/visits 的 requireSuper 中间件保持一致
const canClearVisits = computed(() => authStore.isSuper)

function parseDateRange(raw: unknown): VisitDateRange {
  const val = typeof raw === 'string' ? raw : ''
  return VALID_RANGES.has(val as VisitDateRange) ? (val as VisitDateRange) : DEFAULT_RANGE
}

function parsePositiveInt(raw: unknown): number | undefined {
  if (typeof raw !== 'string') return undefined
  const num = Number(raw)
  return Number.isInteger(num) && num > 0 ? num : undefined
}

function parseFlag(raw: unknown): boolean {
  return raw === '1' || raw === 'true'
}

// 从 URL query 初始化筛选状态，保证刷新与返回时状态不丢失
const dateRange = ref<VisitDateRange>(parseDateRange(route.query.dateRange))
const searchInput = ref(typeof route.query.q === 'string' ? route.query.q : '')
const activeQuery = ref(searchInput.value.trim())
const ipFilter = ref(typeof route.query.ip === 'string' ? route.query.ip.trim() : '')
const postIdFilter = ref<number | undefined>(parsePositiveInt(route.query.post_id))
const referrerFilter = ref(typeof route.query.referrer === 'string' ? route.query.referrer.trim() : '')
const onlyPost = ref(parseFlag(route.query.onlyPost))
const excludeBot = ref(parseFlag(route.query.excludeBot))

// 缓存文章标题用于筛选芯片展示
const postTitleCache = ref<Record<number, string>>({})

// 概览数据状态（独立加载与错误重试）
const trendDaysOverride = ref<7 | 30 | 90 | null>(null)
const overview = ref<VisitOverview | null>(null)
const overviewLoading = ref(false)
const overviewError = ref('')
let overviewSeq = 0

// 列表数据（独立加载与错误重试）
const total = ref(0)
const {
  items: visits,
  loading,
  page,
  totalPages,
  error,
  fetch: fetchVisits,
  refresh
} = useAdminList<VisitLog>(
  (pageNum, pageSize) =>
    getAdminVisits({
      page: pageNum,
      limit: pageSize,
      dateRange: dateRange.value,
      q: activeQuery.value || undefined,
      ip: ipFilter.value || undefined,
      postId: postIdFilter.value,
      referrer: referrerFilter.value || undefined,
      onlyPost: onlyPost.value || undefined,
      excludeBot: excludeBot.value || undefined
    }),
  {
    pageSize: 20,
    extractList: (data: PaginatedVisitLogs) => {
      total.value = data.total ?? 0
      const list = data.visits ?? []
      cachePostTitlesFromRows(list)
      return list
    },
    extractTotalPages: (data: PaginatedVisitLogs) => data.totalPages || 1,
    errorMessage: '获取访问明细失败'
  }
)

function cachePostTitlesFromRows(rows: VisitLog[]) {
  const next = { ...postTitleCache.value }
  let changed = false
  for (const row of rows) {
    if (row.postId && row.postTitle && next[row.postId] !== row.postTitle) {
      next[row.postId] = row.postTitle
      changed = true
    }
  }
  if (changed) postTitleCache.value = next
}

function postDisplayTitle(postId: number, title: string | null | undefined): string {
  return title || `文章 #${postId}`
}

async function fetchOverview() {
  const seq = ++overviewSeq
  overviewLoading.value = true
  overviewError.value = ''
  try {
    const data = await getVisitOverview(
      dateRange.value,
      excludeBot.value,
      trendDaysOverride.value ?? undefined
    )
    if (seq !== overviewSeq) return
    overview.value = data
    if (data.topPosts.length > 0) {
      const next = { ...postTitleCache.value }
      for (const p of data.topPosts) {
        next[p.postId] = p.title || `文章 #${p.postId}`
      }
      postTitleCache.value = next
    }
  } catch (e) {
    if (seq !== overviewSeq) return
    overview.value = null
    overviewError.value = readErrorMessage(e, '获取访问统计概览失败')
  } finally {
    if (seq === overviewSeq) overviewLoading.value = false
  }
}

const isRefreshing = computed(() => loading.value || overviewLoading.value)

const retentionDays = computed(() => overview.value?.retentionDays ?? 90)

const rangeLabel = computed(() => {
  if (dateRange.value === 'all') return `近 ${retentionDays.value} 天明细`
  return rangeTabs.find((tab) => tab.value === dateRange.value)?.label ?? '近7天'
})

const fallbackTrendDays = computed(() => {
  if (dateRange.value === 'today') return 7
  if (dateRange.value === '7days') return 7
  if (dateRange.value === '30days') return 30
  return 90
})

const retentionHint = computed(() => {
  if (dateRange.value !== 'all') return ''
  return `仅保留近 ${retentionDays.value} 天明细`
})

const topPostItems = computed<BreakdownItem[]>(() =>
  (overview.value?.topPosts ?? []).map((post) => ({
    key: String(post.postId),
    label: post.title || `文章 #${post.postId}`,
    value: post.pv,
    meta: `UV ${post.uv}`,
    active: postIdFilter.value === post.postId,
    link: `/admin/posts/${post.postId}/edit`
  }))
)

const topReferrerItems = computed<BreakdownItem[]>(() =>
  (overview.value?.topReferrers ?? []).map((refItem) => ({
    key: refItem.key,
    label: refItem.label,
    value: refItem.pv,
    active: referrerFilter.value === refItem.key
  }))
)

const deviceCounts = computed(() => overview.value?.devices ?? {
  desktop: 0,
  mobile: 0,
  bot: 0,
  unknown: 0
})

const totalDeviceCount = computed(() => {
  const d = deviceCounts.value
  return d.desktop + d.mobile + d.bot + d.unknown
})

function deviceIcon(device: VisitDeviceType): string {
  switch (device) {
    case 'desktop':
      return 'material-symbols:computer-outline'
    case 'mobile':
      return 'material-symbols:smartphone-outline'
    case 'bot':
      return 'material-symbols:smart-toy-outline'
    default:
      return 'material-symbols:help-outline'
  }
}

const deviceRows = computed(() => {
  const d = deviceCounts.value
  const sum = totalDeviceCount.value
  const toPct = (count: number) => (sum > 0 ? `${((count / sum) * 100).toFixed(1)}%` : '0%')

  const rows = [
    { key: 'desktop', label: '桌面端', icon: deviceIcon('desktop'), count: d.desktop, percent: toPct(d.desktop) },
    { key: 'mobile', label: '移动端', icon: deviceIcon('mobile'), count: d.mobile, percent: toPct(d.mobile) },
    { key: 'bot', label: '爬虫', icon: deviceIcon('bot'), count: d.bot, percent: toPct(d.bot) }
  ]
  if (d.unknown > 0) {
    rows.push({
      key: 'unknown',
      label: '未知',
      icon: deviceIcon('unknown'),
      count: d.unknown,
      percent: toPct(d.unknown)
    })
  }
  return rows
})

const topBrowsers = computed(() => overview.value?.topBrowsers ?? [])

interface FilterChip {
  key: string
  label: string
  remove: () => void
}

const activeChips = computed<FilterChip[]>(() => {
  const chips: FilterChip[] = []
  if (activeQuery.value) {
    chips.push({
      key: 'q',
      label: `关键词：${activeQuery.value}`,
      remove: () => {
        searchInput.value = ''
        activeQuery.value = ''
        applyTableFilterChange()
      }
    })
  }
  if (postIdFilter.value !== undefined) {
    const title = postTitleCache.value[postIdFilter.value]
    chips.push({
      key: 'post_id',
      label: title ? `文章：${title}` : `文章 #${postIdFilter.value}`,
      remove: () => {
        postIdFilter.value = undefined
        applyTableFilterChange()
      }
    })
  }
  if (ipFilter.value) {
    chips.push({
      key: 'ip',
      label: `IP：${ipFilter.value}`,
      remove: () => {
        ipFilter.value = ''
        applyTableFilterChange()
      }
    })
  }
  if (referrerFilter.value) {
    const label = referrerFilter.value === DIRECT_REFERRER_KEY
      ? '直接访问 / 站内'
      : referrerFilter.value
    chips.push({
      key: 'referrer',
      label: `来源：${label}`,
      remove: () => {
        referrerFilter.value = ''
        applyTableFilterChange()
      }
    })
  }
  if (onlyPost.value) {
    chips.push({
      key: 'onlyPost',
      label: '仅文章页',
      remove: () => {
        onlyPost.value = false
        applyTableFilterChange()
      }
    })
  }
  if (excludeBot.value) {
    chips.push({
      key: 'excludeBot',
      label: '已排除爬虫',
      remove: () => {
        excludeBot.value = false
        applyOverviewFilterChange()
      }
    })
  }
  return chips
})

const hasActiveTableFilters = computed(() => activeChips.value.length > 0)

const tableEmptyText = computed(() =>
  hasActiveTableFilters.value ? '没有找到符合条件的访问记录' : '暂无访问记录'
)

function buildQuery(): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  if (dateRange.value !== DEFAULT_RANGE) query.dateRange = dateRange.value
  if (activeQuery.value) query.q = activeQuery.value
  if (ipFilter.value) query.ip = ipFilter.value
  if (postIdFilter.value !== undefined) query.post_id = String(postIdFilter.value)
  if (referrerFilter.value) query.referrer = referrerFilter.value
  if (onlyPost.value) query.onlyPost = '1'
  if (excludeBot.value) query.excludeBot = '1'
  return query
}

function syncUrlQuery() {
  router.replace({ query: buildQuery() })
}

function applyTableFilterChange() {
  page.value = 1
  syncUrlQuery()
  fetchVisits()
}

function applyOverviewFilterChange() {
  page.value = 1
  syncUrlQuery()
  fetchOverview()
  fetchVisits()
}

function onDateRangeChange(value: VisitDateRange) {
  if (value === dateRange.value) return
  dateRange.value = value
  trendDaysOverride.value = null
  applyOverviewFilterChange()
}

function onTrendDaysChange(days: 7 | 30 | 90) {
  trendDaysOverride.value = days
  fetchOverview()
}

function onToggleExcludeBot() {
  excludeBot.value = !excludeBot.value
  applyOverviewFilterChange()
}

function onToggleOnlyPost() {
  onlyPost.value = !onlyPost.value
  applyTableFilterChange()
}

function onSearch(query: string) {
  const trimmed = query.trim()
  if (trimmed === activeQuery.value) return
  activeQuery.value = trimmed
  applyTableFilterChange()
}

function onSelectTopPost(item: BreakdownItem) {
  const id = Number(item.key)
  if (!Number.isInteger(id) || id <= 0) return
  if (postIdFilter.value === id) {
    postIdFilter.value = undefined
  } else {
    postIdFilter.value = id
    postTitleCache.value = { ...postTitleCache.value, [id]: item.label }
  }
  applyTableFilterChange()
}

function onSelectTopReferrer(item: BreakdownItem) {
  referrerFilter.value = referrerFilter.value === item.key ? '' : item.key
  applyTableFilterChange()
}

function onFilterByPost(postId: number, title: string) {
  postIdFilter.value = postId
  if (title) {
    postTitleCache.value = { ...postTitleCache.value, [postId]: title }
  }
  applyTableFilterChange()
}

function onFilterByIp(ip: string) {
  ipFilter.value = ip
  applyTableFilterChange()
}

function onFilterByReferrer(key: string) {
  referrerFilter.value = key
  applyTableFilterChange()
}

function clearAllFilters() {
  const botChanged = excludeBot.value
  searchInput.value = ''
  activeQuery.value = ''
  ipFilter.value = ''
  postIdFilter.value = undefined
  referrerFilter.value = ''
  onlyPost.value = false
  excludeBot.value = false
  if (botChanged) {
    applyOverviewFilterChange()
  } else {
    applyTableFilterChange()
  }
}

function onRefreshAll() {
  fetchOverview()
  refresh()
}

const { run: runClearAll, loading: clearing } = useAsyncAction(clearAllVisits, {
  successMessage: (result) => result.message || '清空成功',
  errorMessage: '清空失败',
  onSuccess: () => {
    fetchOverview()
    page.value = 1
    refresh()
  }
})

async function onClearAll() {
  if (clearing.value) return
  const ok = await confirm(
    '清空访问明细',
    `仅清空 ${retentionDays.value} 天内的原始访问明细，已归档的历史每日统计总量保持不变。`
  )
  if (!ok) return

  await runClearAll()
}

// 响应浏览器前进/后退或从文章编辑页返回时的 URL 变化
watch(
  () => route.query,
  (q) => {
    const nextRange = parseDateRange(q.dateRange)
    const nextSearch = typeof q.q === 'string' ? q.q.trim() : ''
    const nextIp = typeof q.ip === 'string' ? q.ip.trim() : ''
    const nextPostId = parsePositiveInt(q.post_id)
    const nextReferrer = typeof q.referrer === 'string' ? q.referrer.trim() : ''
    const nextOnlyPost = parseFlag(q.onlyPost)
    const nextExcludeBot = parseFlag(q.excludeBot)

    const overviewChanged = nextRange !== dateRange.value || nextExcludeBot !== excludeBot.value
    const tableChanged =
      overviewChanged ||
      nextSearch !== activeQuery.value ||
      nextIp !== ipFilter.value ||
      nextPostId !== postIdFilter.value ||
      nextReferrer !== referrerFilter.value ||
      nextOnlyPost !== onlyPost.value

    if (!tableChanged) return

    if (nextRange !== dateRange.value) {
      trendDaysOverride.value = null
    }
    dateRange.value = nextRange
    searchInput.value = nextSearch
    activeQuery.value = nextSearch
    ipFilter.value = nextIp
    postIdFilter.value = nextPostId
    referrerFilter.value = nextReferrer
    onlyPost.value = nextOnlyPost
    excludeBot.value = nextExcludeBot
    page.value = 1

    if (overviewChanged) fetchOverview()
    fetchVisits()
  }
)

function formatKpi(value: number | undefined): string {
  if (overviewError.value || value === undefined) return '—'
  if (value >= 10000) return `${(value / 10000).toFixed(1)}万`
  return value.toLocaleString()
}

onMounted(() => {
  fetchOverview()
})

onUnmounted(() => {
  overviewSeq += 1
})
</script>

<style scoped>
.visit-log-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  min-width: 0;
}

/* 顶部联动栏 */
.control-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.range-tabs {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--bg-card);
}

.range-tab {
  padding: 6px var(--space-3);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-muted);
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.range-tab:hover {
  color: var(--color-heading);
}

.range-tab.active {
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-weight: 600;
}

.control-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.toggle-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  background: var(--bg-card);
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text);
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.toggle-pill:hover {
  border-color: var(--color-primary);
  color: var(--color-heading);
}

.toggle-pill.active {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.pill-icon,
.btn-icon {
  font-size: 16px;
}

/* KPI 行 */
.kpi-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-4);
}

.kpi-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  padding: var(--space-4) var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.kpi-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-card);
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: 20px;
}

.kpi-body {
  min-width: 0;
}

.kpi-label {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-muted);
  margin-bottom: 2px;
}

.kpi-help {
  display: inline-flex;
  align-items: center;
  color: var(--color-muted);
  font-size: 14px;
  cursor: help;
}

.kpi-value {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-heading);
  font-variant-numeric: tabular-nums;
}

.kpi-sub {
  margin-top: 2px;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 三维洞察网格 */
.insights-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-4);
  align-items: stretch;
}

.device-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.device-card-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.device-card-title {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--color-heading);
}

.device-card-subtitle {
  flex-shrink: 0;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.device-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  flex: 1;
  min-height: 160px;
  font-size: var(--font-size-sm);
  color: var(--color-muted);
  text-align: center;
}

.device-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid var(--color-primary-soft-strong);
  border-top-color: var(--color-primary);
  border-radius: var(--radius-pill);
  animation: visit-log-spin 0.8s linear infinite;
}

@keyframes visit-log-spin {
  to {
    transform: rotate(360deg);
  }
}

.device-error-text {
  margin: 0;
  color: var(--color-danger-text);
}

.device-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.device-bars {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  list-style: none;
  margin: 0;
  padding: 0;
}

.device-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: 6px;
}

.device-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--font-size-sm);
  color: var(--color-heading);
}

.device-icon {
  font-size: 16px;
  color: var(--color-muted);
  flex-shrink: 0;
}

.device-metrics {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2);
  font-variant-numeric: tabular-nums;
}

.device-pct {
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.device-count {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text);
}

.device-track {
  width: 100%;
  height: 4px;
  border-radius: var(--radius-pill);
  background: var(--color-primary-soft);
  overflow: hidden;
}

.device-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--color-primary);
  transition: width 0.25s ease;
}

.browser-section {
  padding-top: var(--space-3);
  border-top: 1px solid var(--border-divider);
}

.browser-section-title {
  margin-bottom: var(--space-2);
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-muted);
}

.browser-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2) var(--space-3);
  list-style: none;
  margin: 0;
  padding: 0;
}

.browser-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-width: 0;
  font-size: var(--font-size-xs);
}

.browser-item-name {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-text);
}

.browser-item-count {
  flex-shrink: 0;
  font-weight: 600;
  color: var(--color-heading);
  font-variant-numeric: tabular-nums;
}

/* 激活筛选芯片条 */
.active-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
}

.active-filters-label {
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 240px;
  padding: 3px var(--space-2);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  background: var(--color-primary-soft);
  font-size: var(--font-size-xs);
  color: var(--color-heading);
}

.filter-chip-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.filter-chip-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  padding: 0;
  border: none;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-muted);
  font-size: 12px;
  cursor: pointer;
}

.filter-chip-close:hover {
  background: var(--color-primary-soft-strong);
  color: var(--color-heading);
}

.clear-filters-btn {
  padding: 2px var(--space-2);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: var(--font-size-xs);
  color: var(--color-primary);
  cursor: pointer;
}

.clear-filters-btn:hover {
  background: var(--color-primary-soft);
}

/* 明细表格 */
.total-badge {
  padding: 2px var(--space-2);
  border-radius: var(--radius-pill);
  background: var(--color-primary-soft);
  font-size: var(--font-size-xs);
  font-weight: 500;
  color: var(--color-heading);
  font-variant-numeric: tabular-nums;
}

.post-cell {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.post-edit-link {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-heading);
  font-weight: 500;
  text-decoration: none;
}

.post-edit-link:hover {
  color: var(--color-primary);
  text-decoration: underline;
}

.inline-filter-btn {
  flex-shrink: 0;
  padding: 1px 6px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.inline-filter-btn:hover {
  border-color: var(--color-primary);
  background: var(--color-primary-soft);
  color: var(--color-primary);
}

.muted-text {
  color: var(--color-muted);
}

.path-cell {
  font-size: var(--font-size-xs);
}

.path-code {
  font-family: var(--font-mono);
  padding: 2px 6px;
  border-radius: var(--radius-tag);
  background: var(--bg-page);
  color: var(--color-heading);
}

.ip-filter-btn {
  padding: 2px 6px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  color: var(--color-text);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.ip-filter-btn:hover {
  border-color: var(--color-border-strong);
  background: var(--color-primary-soft);
  color: var(--color-primary);
}

.source-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.source-link {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-primary);
  text-decoration: none;
}

.source-link:hover {
  text-decoration: underline;
}

.direct-filter-btn {
  padding: 0;
  border: none;
  background: transparent;
  font-size: var(--font-size-sm);
  color: var(--color-muted);
  cursor: pointer;
}

.direct-filter-btn:hover {
  color: var(--color-primary);
  text-decoration: underline;
}

.browser-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  font-size: var(--font-size-sm);
}

.browser-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.col-time) {
  width: 112px;
  min-width: 112px;
  white-space: nowrap;
}

:deep(.col-post) {
  min-width: 180px;
  max-width: 280px;
}

:deep(.col-path) {
  min-width: 130px;
  max-width: 200px;
}

:deep(.col-ip) {
  width: 136px;
  min-width: 136px;
}

:deep(.col-source) {
  min-width: 140px;
  max-width: 200px;
}

:deep(.col-browser) {
  width: 132px;
  min-width: 132px;
}

@media (max-width: 1024px) {
  .insights-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .kpi-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .kpi-card {
    padding: var(--space-4);
  }

  :deep(.col-path),
  :deep(.col-source) {
    display: none;
  }
}

@media (max-width: 480px) {
  .control-bar {
    flex-direction: column;
    align-items: stretch;
  }

  .range-tabs {
    width: 100%;
    justify-content: space-between;
  }

  .range-tab {
    flex: 1;
    padding: 6px var(--space-2);
    text-align: center;
  }

  .control-actions {
    justify-content: flex-start;
  }

  .kpi-row {
    grid-template-columns: 1fr;
  }

  .browser-list {
    grid-template-columns: 1fr;
  }
}
</style>
