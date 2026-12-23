<template>
  <div class="ui-skeleton" :class="`ui-skeleton--${variant}`" aria-hidden="true">
    <span
      v-for="n in count"
      :key="n"
      class="ui-skeleton__bar"
      :style="{ height: `${height}px`, width: count > 1 ? `${100 - (n - 1) * 10}%` : '100%' }"
    ></span>
  </div>
</template>

<script setup>
/**
 * 骨架屏：全站统一的弱网占位加载动画。
 * 采用柔和的绿金纸感斜向扫光（shimmer），圆角对齐全站令牌；
 * prefers-reduced-motion 下退化为静态色块。
 */
defineProps({
  /** line 文本行 / card 卡片块 / row 列表行 */
  variant: { type: String, default: 'line' },
  count: { type: Number, default: 3 },
  height: { type: Number, default: 14 }
})
</script>

<style scoped>
.ui-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.ui-skeleton__bar {
  position: relative;
  display: block;
  overflow: hidden;
  border-radius: var(--radius-control);
  background: rgba(var(--color-primary-rgb), 0.1);
}

.ui-skeleton__bar::after {
  content: '';
  position: absolute;
  inset: 0;
  transform: translateX(-100%);
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(255, 253, 245, 0.36) 38%,
    rgba(var(--color-gold-rgb), 0.2) 56%,
    transparent 100%
  );
  animation: ui-skeleton-shimmer 1.75s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

.ui-skeleton--card .ui-skeleton__bar {
  height: 120px;
  border-radius: var(--radius-media);
}

.ui-skeleton--row .ui-skeleton__bar {
  height: 64px;
  border-radius: var(--radius-media);
}

:global(html[data-theme='dark'] .ui-skeleton__bar::after) {
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(235, 245, 232, 0.1) 42%,
    rgba(var(--color-gold-rgb), 0.14) 58%,
    transparent 100%
  );
}

@keyframes ui-skeleton-shimmer {
  100% {
    transform: translateX(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-skeleton__bar::after {
    animation: none;
    display: none;
  }
}
</style>
