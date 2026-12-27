<template>
  <div class="trend-chart-card">
    <div class="chart-header">
      <h3 class="chart-title">
        <AppIcon icon="material-symbols:trending-up" class="title-icon" />
        发文与访问趋势
      </h3>
      <div class="range-tabs">
        <button
          v-for="tab in rangeTabs"
          :key="tab.value"
          type="button"
          class="range-tab"
          :class="{ active: range === tab.value }"
          @click="setRange(tab.value)"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>
    <div ref="chartRef" class="chart-body" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { DashboardChartData } from '@/types/api'

interface Props {
  data: DashboardChartData
  range: '7days' | '30days'
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'update:range', value: '7days' | '30days'): void
}>()

const rangeTabs = [
  { label: '近7天', value: '7days' as const },
  { label: '近30天', value: '30days' as const }
]

const chartRef = ref<HTMLDivElement>()
let chartInstance: echarts.ECharts | null = null

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function formatDateLabel(dateStr: string) {
  const [, month, day] = dateStr.split('-')
  return `${month}-${day}`
}

function initChart() {
  if (!chartRef.value) return
  chartInstance = echarts.init(chartRef.value)
  window.addEventListener('resize', handleResize)
}

function handleResize() {
  chartInstance?.resize()
}

function updateOption() {
  if (!chartInstance) return
  const { postsByDate, visitsByDate } = props.data
  const xLabels = postsByDate.map(item => formatDateLabel(item.date))

  // 画布不解析 CSS 变量，运行时从设计令牌取解析后的色值
  const border = token('--color-border')
  const muted = token('--color-muted')
  const text = token('--color-text')
  const primary = token('--color-primary')
  const accent = token('--color-accent')
  const card = token('--bg-card')

  chartInstance.setOption({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: card,
      borderColor: border,
      textStyle: { color: text }
    },
    legend: {
      data: ['发文数', '浏览量', '独立访客'],
      bottom: 0,
      textStyle: { color: muted }
    },
    grid: {
      left: 16,
      right: 16,
      top: 24,
      bottom: 40,
      containLabel: true
    },
    xAxis: {
      type: 'category',
      data: xLabels,
      axisLine: { lineStyle: { color: border } },
      axisLabel: { color: muted }
    },
    yAxis: [
      {
        type: 'value',
        name: '发文数',
        minInterval: 1,
        nameTextStyle: { color: muted },
        splitLine: { lineStyle: { color: border } },
        axisLabel: { color: muted }
      },
      {
        type: 'value',
        name: '访问量',
        nameTextStyle: { color: muted },
        splitLine: { show: false },
        axisLabel: { color: muted }
      }
    ],
    series: [
      {
        name: '发文数',
        type: 'bar',
        barWidth: '40%',
        yAxisIndex: 0,
        itemStyle: {
          color: primary,
          opacity: 0.35,
          borderRadius: [4, 4, 0, 0]
        },
        emphasis: { disabled: true },
        data: postsByDate.map(item => item.count)
      },
      {
        name: '浏览量',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        showSymbol: false,
        itemStyle: { color: primary },
        lineStyle: { width: 3, color: primary },
        areaStyle: {
          color: primary,
          opacity: 0.15
        },
        data: visitsByDate.map(item => item.pv)
      },
      {
        name: '独立访客',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        showSymbol: false,
        itemStyle: { color: accent },
        lineStyle: { width: 3, color: accent },
        data: visitsByDate.map(item => item.uv)
      }
    ]
  }, true)
}

function setRange(value: '7days' | '30days') {
  if (value === props.range) return
  emit('update:range', value)
}

watch(() => props.data, updateOption, { deep: true })

onMounted(() => {
  echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, CanvasRenderer])
  initChart()
  updateOption()
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  chartInstance?.dispose()
  chartInstance = null
})
</script>

<style scoped>
.trend-chart-card {
  padding: var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.chart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  margin-bottom: var(--space-4);
  flex-wrap: wrap;
}

.chart-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: 600;
  color: var(--color-heading);
}

.title-icon {
  font-size: 22px;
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
  height: 320px;
}

@media (max-width: 480px) {
  .chart-body {
    height: 260px;
  }
}
</style>
