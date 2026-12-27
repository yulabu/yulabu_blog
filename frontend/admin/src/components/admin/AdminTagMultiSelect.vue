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
  gap: 8px;
  min-height: 42px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid rgba(80, 140, 134, 0.25);
  background: rgba(255, 255, 255, 0.5);
  box-sizing: border-box;
}

.tag-multi-select.is-disabled {
  opacity: 0.65;
}

.tag-multi-select__empty {
  font-size: 13px;
  color: var(--color-muted);
}

.tag-multi-select__chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(80, 140, 134, 0.25);
  background: transparent;
  color: var(--color-text);
  font-size: 13px;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.tag-multi-select__chip:hover:not(:disabled) {
  border-color: var(--color-primary);
  color: var(--color-heading);
}

.tag-multi-select__chip.is-active {
  background: rgba(var(--color-primary-rgb), 0.16);
  border-color: var(--color-primary);
  color: var(--color-heading);
  font-weight: 600;
}

.tag-multi-select__chip:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
