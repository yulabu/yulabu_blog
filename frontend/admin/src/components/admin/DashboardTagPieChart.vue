<template>
  <div class="tag-pie-card">
    <h3 class="chart-title">
      <AppIcon icon="material-symbols:donut-large" class="title-icon" />
      标签文章占比
    </h3>
    <div ref="chartRef" class="chart-body" />
    <div v-if="empty" class="empty-tip">暂无标签数据</div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, computed } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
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

// canvas 不解析 CSS 变量，这里必须写死与 main.css 主题同源的色值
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
  if (!chartRef.value) return
  chartInstance = echarts.init(chartRef.value)
  window.addEventListener('resize', handleResize)
}

function handleResize() {
  chartInstance?.resize()
}

function updateOption() {
  if (!chartInstance) return
  const data = props.data.tagsDistribution.length ? props.data.tagsDistribution : [{ name: '无数据', value: 1 }]

  chartInstance.setOption({
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} 篇 ({d}%)'
    },
    legend: {
      type: 'scroll',
      orient: 'horizontal',
      bottom: 0,
      textStyle: { color: 'rgb(120, 140, 125)' }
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
          borderColor: '#fff',
          borderWidth: 2
        },
        label: {
          show: true,
          formatter: '{b}\n{d}%',
          color: 'rgb(45, 90, 65)',
          fontSize: 12
        },
        labelLine: {
          show: true,
          length: 12,
          length2: 8
        },
        emphasis: {
          disabled: true
        },
        data
      }
    ]
  }, true)
}

watch(() => props.data, updateOption, { deep: true })

onMounted(() => {
  echarts.use([PieChart, TooltipComponent, LegendComponent, TitleComponent, CanvasRenderer])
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
.tag-pie-card {
  position: relative;
  padding: 24px;
  border-radius: 16px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  border-top: 1px solid white;
  border-left: 1px solid white;
  background: linear-gradient(to right bottom,
      rgba(255, 255, 255, .6),
      rgba(255, 255, 255, .3),
      rgba(255, 255, 255, .2));
  backdrop-filter: blur(16px);
  height: 100%;
  box-sizing: border-box;
}

.chart-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 18px;
  font-weight: 600;
  color: rgb(45, 90, 65);
  margin: 0 0 16px;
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
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: var(--color-muted);
  font-size: 14px;
}

@media (max-width: 480px) {
  .chart-body {
    height: 240px;
  }
}
</style>
