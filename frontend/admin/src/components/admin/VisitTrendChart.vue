<template>
  <section class="visit-trend-card">
    <div class="chart-header">
      <div class="chart-title-group">
        <h3 class="chart-title">
          <AppIcon icon="material-symbols:trending-up" class="title-icon" />
          访问趋势
        </h3>
        <p class="chart-note">
          含今日实时<template v-if="excludeBot"> · 趋势图含全部流量</template>
        </p>
      </div>
      <div class="range-tabs" role="tablist" aria-label="趋势时间范围">
        <button
          v-for="tab in trendDayTabs"
          :key="tab.value"
          type="button"
          role="tab"
          :aria-selected="trendDays === tab.value"
          class="range-tab"
          :class="{ active: trendDays === tab.value }"
          @click="setTrendDays(tab.value)"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <div v-if="loading" class="chart-state" role="status">
      <span class="chart-spinner" aria-hidden="true"></span>
      <span>加载中...</span>
    </div>

    <div v-else-if="error" class="chart-state chart-state--error" role="alert">
      <p class="chart-error-text">{{ error }}</p>
      <AdminButton variant="primary" @click="emit('retry')">重试</AdminButton>
    </div>

    <div v-else-if="isEmpty" class="chart-state">暂无趋势数据</div>

    <div
      v-show="!loading && !error && !isEmpty"
      ref="chartRef"
      class="chart-body"
    />
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  LegendComponent
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import AppIcon from '@/components/common/AppIcon.vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import { readCssToken } from '@/utils/cssToken'
import type { VisitTrendPoint } from '@/types/api'

interface Props {
  data: VisitTrendPoint[]
  trendDays: number
  loading?: boolean
  error?: string
  excludeBot?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  error: '',
  excludeBot: false
})

const emit = defineEmits<{
  (e: 'retry'): void
  (e: 'update:trendDays', value: 7 | 30 | 90): void
}>()

const trendDayTabs = [
  { label: '近7天', value: 7 as const },
  { label: '近30天', value: 30 as const },
  { label: '近90天', value: 90 as const }
]

const isEmpty = computed(
  () => props.data.length === 0 || props.data.every((point) => point.pv === 0 && point.uv === 0)
)

const chartRef = ref<HTMLDivElement>()
let chartInstance: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null

function setTrendDays(value: 7 | 30 | 90) {
  if (value === props.trendDays) return
  emit('update:trendDays', value)
}

function formatDateLabel(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  return `${parts[1]}-${parts[2]}`
}

function initChart() {
  if (!chartRef.value || chartInstance) return
  chartInstance = echarts.init(chartRef.value)
  window.addEventListener('resize', handleResize)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => handleResize())
    resizeObserver.observe(chartRef.value)
  }
}

function handleResize() {
  if (!props.loading && !props.error && !isEmpty.value) {
    chartInstance?.resize()
  }
}

async function updateOption() {
  if (props.loading || props.error || isEmpty.value) {
    chartInstance?.clear()
    return
  }

  await nextTick()
  if (!chartRef.value || props.loading || props.error || isEmpty.value) return
  if (!chartInstance) {
    initChart()
  }
  if (!chartInstance) return
  chartInstance.resize()

  const border = readCssToken('--color-border')
  const muted = readCssToken('--color-muted')
  const text = readCssToken('--color-text')
  const primary = readCssToken('--color-primary')
  const accent = readCssToken('--color-accent')
  const card = readCssToken('--bg-card')

  const xLabels = props.data.map((item) => formatDateLabel(item.date))
  const showSymbol = props.data.length <= 10

  chartInstance.setOption({
    tooltip: {
      trigger: 'axis',
      backgroundColor: card,
      borderColor: border,
      textStyle: { color: text }
    },
    legend: {
      data: ['浏览量', '独立访客'],
      bottom: 0,
      textStyle: { color: muted }
    },
    grid: {
      left: 12,
      right: 16,
      top: 20,
      bottom: 36,
      containLabel: true
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: xLabels,
      axisLine: { lineStyle: { color: border } },
      axisTick: { show: false },
      axisLabel: { color: muted }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: border } },
      axisLabel: { color: muted }
    },
    series: [
      {
        name: '浏览量',
        type: 'line',
        smooth: true,
        showSymbol,
        symbolSize: 5,
        itemStyle: { color: primary },
        lineStyle: { width: 2.5, color: primary },
        areaStyle: {
          color: primary,
          opacity: 0.12
        },
        data: props.data.map((item) => item.pv)
      },
      {
        name: '独立访客',
        type: 'line',
        smooth: true,
        showSymbol,
        symbolSize: 5,
        itemStyle: { color: accent },
        lineStyle: { width: 2.5, color: accent },
        data: props.data.map((item) => item.uv)
      }
    ]
  }, true)
}

watch(
  () => [props.data, props.loading, props.error],
  () => {
    updateOption()
  },
  { deep: true }
)

onMounted(() => {
  echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])
  updateOption()
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  resizeObserver?.disconnect()
  resizeObserver = null
  chartInstance?.dispose()
  chartInstance = null
})
</script>

<style scoped>
.visit-trend-card {
  padding: var(--space-5) var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.chart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
  flex-wrap: wrap;
}

.chart-title-group {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  flex-wrap: wrap;
  min-width: 0;
}

.chart-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--color-heading);
}

.title-icon {
  font-size: 20px;
  color: var(--color-primary);
}

.chart-note {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.range-tabs {
  display: flex;
  gap: var(--space-1);
  padding: var(--space-1);
  border-radius: var(--radius-control);
  background: var(--bg-page);
}

.range-tab {
  padding: var(--space-1) var(--space-3);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-muted);
  font-size: var(--font-size-sm);
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.range-tab:hover {
  color: var(--color-heading);
}

.range-tab.active {
  background: var(--bg-card);
  color: var(--color-heading);
  box-shadow: var(--shadow-xs);
}

.chart-body {
  width: 100%;
  height: 260px;
}

.chart-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  height: 260px;
  font-size: var(--font-size-base);
  color: var(--color-muted);
}

.chart-spinner {
  width: 20px;
  height: 20px;
  border: 2px solid var(--color-primary-soft-strong);
  border-top-color: var(--color-primary);
  border-radius: var(--radius-pill);
  animation: visit-trend-spin 0.8s linear infinite;
}

@keyframes visit-trend-spin {
  to {
    transform: rotate(360deg);
  }
}

.chart-error-text {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger-text);
}

@media (max-width: 480px) {
  .visit-trend-card {
    padding: var(--space-4);
  }

  .chart-body,
  .chart-state {
    height: 220px;
  }
}
</style>
