<template>
  <div class="tag-multi-select" :class="{ 'is-disabled': disabled }">
    <span v-if="!options.length" class="tag-multi-select__empty">还没有标签</span>
    <button
      v-for="tag in options"
      :key="tag.id"
      type="button"
      class="tag-multi-select__chip"
      :class="{ 'is-active': isSelected(tag.id) }"
      :aria-pressed="isSelected(tag.id)"
      :disabled="disabled || (!isSelected(tag.id) && modelValue.length >= max)"
      @click="toggle(tag.id)"
    >
      {{ tag.name }}
    </button>
  </div>
</template>

<script setup>
const props = defineProps({
  modelValue: {
    type: Array,
    default: () => []
  },
  options: {
    type: Array,
    default: () => []
  },
  disabled: {
    type: Boolean,
    default: false
  },
  max: {
    type: Number,
    default: 8
  }
})

const emit = defineEmits(['update:modelValue'])

function isSelected(id) {
  return props.modelValue.includes(id)
}

function toggle(id) {
  if (props.disabled) return
  if (isSelected(id)) {
    emit('update:modelValue', props.modelValue.filter((item) => item !== id))
    return
  }
  if (props.modelValue.length >= props.max) return
  emit('update:modelValue', [...props.modelValue, id])
}
</script>

<style scoped>
.tag-multi-select {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  min-height: 42px;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--bg-card);
  box-sizing: border-box;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.tag-multi-select:focus-within {
  border-color: var(--color-primary);
}

.tag-multi-select.is-disabled {
  background: var(--bg-page);
  border-color: var(--color-border);
  opacity: 0.75;
}

.tag-multi-select__empty {
  font-size: var(--font-size-sm);
  color: var(--color-muted);
}

.tag-multi-select__chip {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border-strong);
  background: var(--bg-card);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  line-height: 1.4;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.tag-multi-select__chip:hover:not(:disabled) {
  border-color: var(--color-primary);
  color: var(--color-heading);
}

.tag-multi-select__chip.is-active {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-heading);
  font-weight: 600;
}

.tag-multi-select__chip:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
</style>
