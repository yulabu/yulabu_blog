<template>
  <!--
    分组下拉面板（桌面）。数据来自 utils/navigation.ts 的 NAV 树。
    视觉按参考图收干净：只有「图标 + 文字」两列，没有标题、描述、meta、分隔线。
    没有「全部」入口：trigger 只展开，孩子才是链接。
  -->
  <div
    :id="id"
    class="nav-group-panel"
    :class="`nav-group-panel--${align}`"
    role="group"
    :aria-label="group.label"
  >
    <template v-for="item in group.items" :key="item.key">
      <a
        v-if="item.status !== 'soon'"
        :href="item.href"
        class="nav-group-panel__row"
        :class="{ 'is-active': isHrefActive(item.href, pathname) }"
        :aria-current="isHrefActive(item.href, pathname) ? 'page' : null"
        @click="$emit('close')"
      >
        <AppIcon :icon="item.icon" class="nav-group-panel__icon" />
        <span class="nav-group-panel__label">{{ item.label }}</span>
      </a>

      <div v-else class="nav-group-panel__row is-soon" aria-disabled="true">
        <AppIcon :icon="item.icon" class="nav-group-panel__icon" />
        <span class="nav-group-panel__label">{{ item.label }}</span>
        <span class="nav-group-panel__soon">准备中</span>
      </div>
    </template>
  </div>
</template>

<script setup>
import AppIcon from '@/components/ui/AppIcon.vue'
import { isHrefActive } from '@/utils/navigation'

defineProps({
  id: { type: String, default: '' },
  group: { type: Object, required: true },
  pathname: { type: String, default: '/' },
  /** left | right | auto：靠右的分组右对齐，中间的 auto 在窄屏切右对齐，避免溢出 */
  align: { type: String, default: 'left' }
})

defineEmits(['close'])
</script>

<style scoped>
.nav-group-panel {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: auto;
  z-index: 40;
  width: 280px;
  max-width: calc(100vw - 32px);
  padding: 6px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg-strong);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(24px) saturate(1.06);
  backdrop-filter: blur(24px) saturate(1.06);
}

.nav-group-panel--right {
  left: auto;
  right: 0;
}

@media (max-width: 900px) {
  .nav-group-panel--auto {
    left: auto;
    right: 0;
  }
}

.nav-group-panel__row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 0 10px;
  border-radius: 3px;
  color: var(--color-heading);
  text-decoration: none;
  transition: background 0.16s ease, color 0.16s ease;
}

.nav-group-panel__row:hover {
  background: rgba(var(--color-primary-rgb), 0.08);
}

.nav-group-panel__row.is-active {
  background: rgba(var(--color-primary-rgb), 0.12);
  color: var(--color-primary);
}

.nav-group-panel__row.is-soon {
  opacity: 0.55;
}

.nav-group-panel__icon {
  flex: 0 0 auto;
  font-size: 20px;
  color: currentColor;
}

.nav-group-panel__label {
  font-family: var(--font-kai);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.02em;
}

.nav-group-panel__soon {
  margin-left: auto;
  font-family: var(--font-ui);
  font-size: 10px;
  color: var(--color-muted);
}

/* 面板进出：只做很轻的位移，避免在刊头波浪上显得吵 */
.nav-panel-enter-active,
.nav-panel-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.nav-panel-enter-from,
.nav-panel-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (prefers-reduced-motion: reduce) {
  .nav-panel-enter-active,
  .nav-panel-leave-active {
    transition: none;
  }
}
</style>
