<template>
  <div class="pagination">
    <button
      type="button"
      class="page-btn arrow"
      aria-label="上一页"
      :disabled="page <= 1"
      @click="goTo(page - 1)"
    >
      <AppIcon icon="material-symbols:chevron-left" class="arrow-icon" />
    </button>

    <button
      v-for="p in pages"
      :key="p"
      type="button"
      class="page-btn"
      :class="{ active: p === page }"
      :aria-current="p === page ? 'page' : undefined"
      @click="goTo(p)"
    >
      {{ p }}
    </button>

    <button
      type="button"
      class="page-btn arrow"
      aria-label="下一页"
      :disabled="page >= totalPages"
      @click="goTo(page + 1)"
    >
      <AppIcon icon="material-symbols:chevron-right" class="arrow-icon" />
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'

const props = defineProps({
  page: { type: Number, default: 1 },
  totalPages: { type: Number, default: 1 }
})

const emit = defineEmits(['update:page'])

const pages = computed(() => {
  const list = []
  for (let i = 1; i <= props.totalPages; i++) {
    list.push(i)
  }
  return list
})

function goTo(p) {
  if (p < 1 || p > props.totalPages || p === props.page) return
  emit('update:page', p)
}
</script>

<style scoped>
.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: var(--space-4) 0;
}

.page-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--bg-card);
  color: var(--color-text);
  font-size: var(--font-size-base);
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.page-btn:hover:not(:disabled) {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-heading);
}

.page-btn.active {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-primary);
}

.page-btn.active:hover:not(:disabled) {
  background: var(--color-primary-hover);
  border-color: var(--color-primary-hover);
  color: var(--color-on-primary);
}

.page-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.arrow-icon {
  font-size: 20px;
}
</style>
