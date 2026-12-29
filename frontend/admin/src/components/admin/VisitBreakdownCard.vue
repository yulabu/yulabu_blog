<template>
  <section class="breakdown-card">
    <div class="breakdown-header">
      <h3 class="breakdown-title">{{ title }}</h3>
      <span v-if="subtitle" class="breakdown-subtitle">{{ subtitle }}</span>
    </div>

    <div v-if="loading" class="breakdown-state" role="status">
      <span class="breakdown-spinner" aria-hidden="true"></span>
      <span>加载中...</span>
    </div>

    <div v-else-if="error" class="breakdown-state" role="alert">
      <p class="breakdown-error-text">{{ error }}</p>
      <AdminButton variant="primary" @click="emit('retry')">重试</AdminButton>
    </div>

    <div v-else-if="items.length === 0" class="breakdown-state">
      {{ emptyText }}
    </div>

    <ul v-else class="breakdown-list">
      <li
        v-for="item in items"
        :key="item.key"
        class="breakdown-item"
        :class="{ 'is-active': item.active }"
      >
        <button
          type="button"
          class="breakdown-row-btn"
          :aria-pressed="Boolean(item.active)"
          :title="item.label"
          @click="emit('select', item)"
        >
          <div class="breakdown-row-top">
            <span class="breakdown-label">{{ item.label }}</span>
            <span class="breakdown-metrics">
              <span v-if="item.meta" class="breakdown-meta">{{ item.meta }}</span>
              <span class="breakdown-value">{{ item.value.toLocaleString() }}</span>
            </span>
          </div>
          <div class="breakdown-track" aria-hidden="true">
            <div class="breakdown-fill" :style="{ width: barWidth(item.value) }" />
          </div>
        </button>

        <router-link
          v-if="item.link"
          :to="item.link"
          class="breakdown-link"
          :title="`编辑「${item.label}」`"
          :aria-label="`编辑「${item.label}」`"
          @click.stop
        >
          <AppIcon icon="material-symbols:open-in-new" />
        </router-link>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
import AdminButton from '@/components/admin/AdminButton.vue'

export interface BreakdownItem {
  key: string
  label: string
  value: number
  meta?: string
  active?: boolean
  link?: string
}

interface Props {
  title: string
  subtitle?: string
  items: BreakdownItem[]
  emptyText?: string
  loading?: boolean
  error?: string
}

const props = withDefaults(defineProps<Props>(), {
  subtitle: '',
  emptyText: '暂无数据',
  loading: false,
  error: ''
})

const emit = defineEmits<{
  (e: 'select', item: BreakdownItem): void
  (e: 'retry'): void
}>()

const maxValue = computed(() =>
  props.items.reduce((max, item) => Math.max(max, item.value), 0)
)

function barWidth(value: number): string {
  if (value <= 0 || maxValue.value <= 0) return '0%'
  const pct = (value / maxValue.value) * 100
  return `${Math.max(2, Math.min(100, pct))}%`
}
</script>

<style scoped>
.breakdown-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.breakdown-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.breakdown-title {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--color-heading);
}

.breakdown-subtitle {
  flex-shrink: 0;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.breakdown-state {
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

.breakdown-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid var(--color-primary-soft-strong);
  border-top-color: var(--color-primary);
  border-radius: var(--radius-pill);
  animation: breakdown-spin 0.8s linear infinite;
}

@keyframes breakdown-spin {
  to {
    transform: rotate(360deg);
  }
}

.breakdown-error-text {
  margin: 0;
  color: var(--color-danger-text);
}

.breakdown-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  list-style: none;
  margin: 0;
  padding: 0;
}

.breakdown-item {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.breakdown-item:hover {
  background: var(--bg-page);
}

.breakdown-item.is-active {
  background: var(--color-primary-soft);
  border-color: var(--color-border-strong);
}

.breakdown-row-btn {
  flex: 1;
  min-width: 0;
  padding: var(--space-2);
  border: none;
  border-radius: var(--radius-control);
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.breakdown-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: 6px;
}

.breakdown-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--font-size-sm);
  color: var(--color-heading);
}

.breakdown-item.is-active .breakdown-label {
  color: var(--color-primary);
  font-weight: 500;
}

.breakdown-metrics {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2);
  flex-shrink: 0;
}

.breakdown-meta {
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.breakdown-value {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

.breakdown-track {
  width: 100%;
  height: 4px;
  border-radius: var(--radius-pill);
  background: var(--color-primary-soft);
  overflow: hidden;
}

.breakdown-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--color-primary);
  transition: width 0.25s ease;
}

.breakdown-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  margin-right: var(--space-1);
  border-radius: var(--radius-sm);
  color: var(--color-muted);
  font-size: 15px;
  text-decoration: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.breakdown-link:hover {
  background: var(--color-primary-soft-strong);
  color: var(--color-primary);
}
</style>
