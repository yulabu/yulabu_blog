<template>
  <!--
    电台页的横向波形装饰（不是真实频谱）。

    参考图一/图二：一排高低不一的白色短线，右端用遮罩淡成细线；播放时每根线独立
    伸缩，暂停时冻结。高度由确定性公式生成（不用随机数），SSR 与客户端一致。

    位置由外层决定：
      · desktop  variant 绝对定位在页面左上（radio-page 内）
      · mobile   variant 放在移动端舞台的流里（卡片下方、dock 上方），短屏可随舞台滚动
  -->
  <div class="wave" :class="[`wave--${variant}`, { 'is-paused': paused }]" aria-hidden="true">
    <i v-for="(height, index) in bars" :key="index" :style="barStyle(height, index)"></i>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** desktop = 页面左上大波形；mobile = 舞台上的一条短波形 */
  variant: { type: String, default: 'desktop' },
  /** 播放器暂停时冻结（波形只跟随播放状态，不做真实频谱分析） */
  paused: { type: Boolean, default: false }
})

// 短线数量/最大高度：桌面 112 根铺满 560px，手机 60 根铺 240px
const SHAPES = {
  desktop: { count: 112, max: 64 },
  mobile: { count: 60, max: 34 }
}

// 确定性包络：前 42% 起伏最大，中段收一半，末段压成细线（与参考图的「大波浪 → 细线」同构）
function buildBars({ count, max }) {
  return Array.from({ length: count }, (_, index) => {
    const envelope = index < count * 0.42 ? 1 : index < count * 0.72 ? 0.55 : 0.16
    const shape = 0.12 + Math.abs(Math.sin(index * 0.61) * Math.cos(index * 0.23)) * 0.88
    return Math.max(2, Math.round(max * envelope * shape))
  })
}

const bars = computed(() => buildBars(SHAPES[props.variant] || SHAPES.desktop))

// 每根线一个不同的周期/负延迟，整体看起来才像在「跳」而不是整排同步伸缩
function barStyle(height, index) {
  return {
    '--h': `${height}px`,
    '--t': `${(1.3 + (index % 11) * 0.09).toFixed(2)}s`,
    '--d': `${(-(index % 13) * 0.11).toFixed(2)}s`
  }
}
</script>

<style scoped>
.wave {
  display: flex;
  align-items: center;
  gap: 3px;
  pointer-events: none;
  -webkit-mask-image: linear-gradient(90deg, #000 0, #000 42%, rgba(0, 0, 0, 0.3) 76%, transparent 100%);
  mask-image: linear-gradient(90deg, #000 0, #000 42%, rgba(0, 0, 0, 0.3) 76%, transparent 100%);
}

.wave i {
  display: block;
  flex: 0 0 2px;
  width: 2px;
  height: var(--h, 4px);
  border-radius: 1px;
  background: var(--radio-wave, rgba(248, 252, 245, 0.72));
  transform-origin: center;
  animation: wave-bar var(--t, 1.6s) ease-in-out var(--d, 0s) infinite alternate;
}

@keyframes wave-bar {
  0% { transform: scaleY(0.55); opacity: 0.6; }
  55% { transform: scaleY(1.12); opacity: 1; }
  100% { transform: scaleY(0.78); opacity: 0.75; }
}

.wave.is-paused i {
  animation-play-state: paused;
}

.wave--desktop {
  align-self: flex-start;
  flex: 0 0 auto;
  width: 560px;
  height: 78px;
  margin-left: 20px;
  margin-bottom: 44px;
}

.wave--mobile {
  width: 240px;
  height: 40px;
  gap: 2px;
  margin: 18px auto 8px;
}

@media (max-width: 768px) {
  .wave--desktop { display: none; }
}

@media (min-width: 769px) {
  .wave--mobile { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .wave i { animation: none; }
}
</style>
