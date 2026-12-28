<template>
  <div class="tag-pie-card">
    <h3 class="chart-title">
      <AppIcon icon="material-symbols:donut-large" class="title-icon" />
      标签文章占比
    </h3>
    <div v-show="!empty" ref="chartRef" class="chart-body" />
    <div v-if="empty" class="empty-tip">暂无标签数据</div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, computed, nextTick } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
import { readCssToken } from '@/utils/cssToken'
import * as echarts from 'echarts/core'
import { PieChart } from 'echarts/charts'
import {
  TooltipComponent,
  LegendComponent,
  TitleComponent
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { DashboardChartData } from '@/types/api'

interface Props {
  data: DashboardChartData
}

const props = defineProps<Props>()

const empty = computed(() => props.data.tagsDistribution.length === 0)

const chartRef = ref<HTMLDivElement>()
let chartInstance: echarts.ECharts | null = null

// 图表分类语义色：画布不解析 CSS 变量，扩展色板无法从令牌派生，已在 scripts/ui-rules-baseline.json 登记
const palette = [
  '#639556', // 主绿 --color-primary
  '#508c86', // 青绿 --color-accent
  '#76c06a', // 草绿
  '#d9a441', // 暖金
  '#2d5a41', // 深林绿 --color-heading 同族
  '#c0754d', // 陶土
  '#7fa8a0', // 浅青灰
  '#a3b18a', // 鼠尾草绿
  '#b5c99a', // 浅豆绿
  '#8c6a4f' // 山棕
]

function initChart() {
  if (!chartRef.value || chartInstance) return
  chartInstance = echarts.init(chartRef.value)
  window.addEventListener('resize', handleResize)
}

function handleResize() {
  if (!empty.value) {
    chartInstance?.resize()
  }
}

async function updateOption() {
  if (empty.value) {
    chartInstance?.clear()
    return
  }

  await nextTick()
  if (!chartRef.value || empty.value) return
  if (!chartInstance) {
    initChart()
  }
  if (!chartInstance) return
  chartInstance.resize()

  const data = props.data.tagsDistribution

  // 画布不解析 CSS 变量，运行时从设计令牌取解析后的色值
  const muted = readCssToken('--color-muted')
  const heading = readCssToken('--color-heading')
  const text = readCssToken('--color-text')
  const card = readCssToken('--bg-card')
  const border = readCssToken('--color-border')
  const focusRing = readCssToken('--focus-ring-color')

  chartInstance.setOption({
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} 篇 ({d}%)',
      backgroundColor: card,
      borderColor: border,
      textStyle: { color: text }
    },
    legend: {
      type: 'scroll',
      orient: 'horizontal',
      bottom: 0,
      textStyle: { color: muted }
    },
    color: palette,
    series: [
      {
        name: '标签占比',
        type: 'pie',
        cursor: 'default',
        radius: ['35%', '55%'],
        center: ['50%', '45%'],
        avoidLabelOverlap: true,
        minShowLabelAngle: 5,
        itemStyle: {
          borderRadius: 6,
          borderColor: card,
          borderWidth: 2
        },
        label: {
          show: true,
          formatter: '{b}\n{d}%',
          color: heading,
          fontSize: 12
        },
        labelLine: {
          show: true,
          length: 12,
          length2: 8
        },
        emphasis: {
          disabled: false,
          scale: true,
          scaleSize: 4,
          itemStyle: {
            shadowBlur: 10,
            shadowColor: focusRing
          }
        },
        data
      }
    ]
  }, true)
}

watch(() => props.data, updateOption, { deep: true })

onMounted(() => {
  echarts.use([PieChart, TooltipComponent, LegendComponent, TitleComponent, CanvasRenderer])
  updateOption()
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  chartInstance?.dispose()
  chartInstance = null
})
</script>

<style scoped>
.tag-pie-card {
  position: relative;
  height: 100%;
  box-sizing: border-box;
  padding: var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.chart-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0 0 var(--space-4);
  font-size: var(--font-size-xl);
  font-weight: 600;
  color: var(--color-heading);
}

.title-icon {
  font-size: 22px;
}

.chart-body {
  width: 100%;
  height: 280px;
  cursor: default;
}

.empty-tip {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 280px;
  color: var(--color-muted);
  font-size: var(--font-size-base);
}

@media (max-width: 480px) {
  .chart-body,
  .empty-tip {
    height: 240px;
  }
}
</style>
