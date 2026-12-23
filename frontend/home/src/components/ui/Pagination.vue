<template>
  <div class="pagination">
    <button
      class="page-btn arrow"
      type="button"
      aria-label="上一页"
      :disabled="page <= 1"
      @click="goTo(page - 1)"
    >
      <AppIcon icon="material-symbols:chevron-left" class="arrow-icon" />
    </button>

    <button
      v-for="p in pages"
      :key="p"
      class="page-btn"
      type="button"
      :aria-label="`第 ${p} 页`"
      :aria-current="p === page ? 'page' : undefined"
      :class="{ active: p === page }"
      @click="goTo(p)"
    >
      {{ p }}
    </button>

    <button
      class="page-btn arrow"
      type="button"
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
import AppIcon from '@/components/ui/AppIcon.vue'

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
  /* 页数多时在窄屏换行（36px × N 会撑破容器，而外层面板是 overflow 裁切，
     直接溢出会让后面的页码点不到） */
  flex-wrap: wrap;
  gap: 10px;
  padding: 16px 0;
}

.page-btn {
  width: 36px;
  height: 36px;
  border-radius: 4px;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
  color: var(--color-text);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  box-shadow: 0 10px 22px -18px var(--shadow-color);
  -webkit-backdrop-filter: blur(var(--glass-blur));
  backdrop-filter: blur(var(--glass-blur));
}

.page-btn:hover:not(:disabled) {
  border-color: rgba(var(--color-primary-rgb), 0.24);
  background: var(--glass-bg-strong);
  color: var(--color-heading);
}

.page-btn.active {
  background: var(--color-primary);
  color: white;
  box-shadow: 0 2px 8px rgba(var(--color-primary-rgb), 0.3);
}

/* 暗色下 --color-primary 是亮绿，白字只有 2.5:1，改用深色前景（与页面底色同色） */
[data-theme='dark'] .page-btn.active {
  color: var(--bg-page);
}

.page-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.arrow-icon {
  font-size: 20px;
}
</style>
