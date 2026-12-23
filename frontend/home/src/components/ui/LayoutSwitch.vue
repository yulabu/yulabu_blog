<template>
  <!-- 列表 / 网格视图切换：滑块胶囊缓动，全站（博客页 / 专栏页）复用 -->
  <div
    class="layout-switch"
    :class="{ 'is-grid': modelValue === 'grid' }"
    role="group"
    :aria-label="label"
  >
    <span class="layout-switch__thumb" aria-hidden="true"></span>
    <button
      type="button"
      class="layout-switch__btn"
      :class="{ 'is-active': modelValue === 'list' }"
      :aria-pressed="modelValue === 'list'"
      :aria-label="listLabel"
      :title="listLabel"
      @click="select('list')"
    >
      <AppIcon icon="material-symbols:format-list-bulleted" />
    </button>
    <button
      type="button"
      class="layout-switch__btn"
      :class="{ 'is-active': modelValue === 'grid' }"
      :aria-pressed="modelValue === 'grid'"
      :aria-label="gridLabel"
      :title="gridLabel"
      @click="select('grid')"
    >
      <AppIcon icon="material-symbols:grid-view" />
    </button>
  </div>
</template>

<script setup>
import AppIcon from '@/components/ui/AppIcon.vue'

const props = defineProps({
  modelValue: {
    type: String,
    default: 'list'
  },
  label: {
    type: String,
    default: '视图切换'
  },
  listLabel: {
    type: String,
    default: '列表视图'
  },
  gridLabel: {
    type: String,
    default: '网格视图'
  }
})

const emit = defineEmits(['update:modelValue'])

function select(mode) {
  if (props.modelValue === mode) return
  emit('update:modelValue', mode)
}
</script>

<style scoped>
.layout-switch {
  position: relative;
  display: inline-grid;
  grid-template-columns: repeat(2, 28px);
  flex: 0 0 auto;
  padding: 2px;
  border: 1px solid var(--border-divider);
  border-radius: 999px;
  background: var(--bg-card);
}

/* 滑动胶囊底托：物理缓动 */
.layout-switch__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 28px;
  height: calc(100% - 4px);
  border-radius: 999px;
  background: var(--color-primary);
  box-shadow: 0 2px 8px -2px rgba(var(--color-primary-rgb), 0.55);
  transform: translateX(0);
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.layout-switch.is-grid .layout-switch__thumb {
  transform: translateX(100%);
}

.layout-switch__btn {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--color-muted);
  font-size: 15px;
  cursor: pointer;
  transition: color 0.22s ease;
}

.layout-switch__btn:hover:not(.is-active) {
  color: var(--color-heading);
}

.layout-switch__btn.is-active {
  color: #fff;
}

.layout-switch__btn:focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .layout-switch__thumb,
  .layout-switch__btn {
    transition: none;
  }
}
</style>
