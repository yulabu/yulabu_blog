<template>
  <div class="admin-search-bar">
    <AppIcon icon="material-symbols:search" class="search-icon" />
    <input
      v-model="query"
      type="text"
      :placeholder="placeholder"
      class="search-input"
      @keyup.enter="emitSearch"
    />
    <button v-if="query" type="button" class="clear-btn" aria-label="清空搜索" @click="onClear">
      <AppIcon icon="material-symbols:close" />
    </button>
  </div>
</template>

<script setup>
import { ref, watch, onUnmounted } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'

const props = defineProps({
  modelValue: {
    type: String,
    default: undefined
  },
  placeholder: {
    type: String,
    default: '搜索...'
  },
  debounce: {
    type: Number,
    default: 300
  }
})

const emit = defineEmits(['search', 'update:modelValue'])

const query = ref(props.modelValue ?? '')
let timer = null
let suppressNextQueryWatch = false

function emitSearch() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  emit('search', query.value.trim())
}

function onClear() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (query.value !== '') {
    suppressNextQueryWatch = true
    query.value = ''
  }
  emit('update:modelValue', '')
  emit('search', '')
}

watch(
  () => props.modelValue,
  (val) => {
    if (val === undefined) return
    if (val === query.value) return
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    suppressNextQueryWatch = true
    query.value = val
  }
)

watch(query, (val) => {
  if (suppressNextQueryWatch) {
    suppressNextQueryWatch = false
    return
  }
  emit('update:modelValue', val)
  if (timer) clearTimeout(timer)
  timer = setTimeout(emitSearch, props.debounce)
})

onUnmounted(() => {
  if (timer) clearTimeout(timer)
})
</script>

<style scoped>
.admin-search-bar {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--bg-card);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.admin-search-bar:focus-within {
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring);
}

.search-icon {
  font-size: 16px;
  color: var(--color-muted);
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: var(--font-size-base);
  color: var(--color-text);
}

.search-input::placeholder {
  color: var(--color-muted);
}

.clear-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--bg-page);
  color: var(--color-muted);
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.clear-btn:hover {
  background: var(--color-border);
  color: var(--color-heading);
}
</style>
