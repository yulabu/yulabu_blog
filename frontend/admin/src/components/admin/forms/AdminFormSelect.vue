<template>
  <div class="admin-form-select">
    <select
      :value="modelValue"
      class="admin-form-select__control"
      :class="{ 'is-disabled': disabled }"
      :disabled="disabled"
      @change="onChange"
    >
      <option v-if="placeholder" value="">{{ placeholder }}</option>
      <option
        v-for="option in options"
        :key="option.value"
        :value="option.value"
      >
        {{ option.label }}
      </option>
    </select>
    <slot name="append" />
  </div>
</template>

<script setup>
const props = defineProps({
  modelValue: {
    type: [String, Number],
    default: ''
  },
  options: {
    type: Array,
    default: () => []
  },
  placeholder: {
    type: String,
    default: ''
  },
  disabled: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue'])

function onChange(e) {
  if (props.disabled) return
  const value = e.target.value
  emit('update:modelValue', value === '' ? '' : isNumberLike(value) ? Number(value) : value)
}

function isNumberLike(value) {
  return /^\d+$/.test(value)
}
</script>

<style scoped>
.admin-form-select {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.admin-form-select__control {
  flex: 1;
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--bg-card);
  color: var(--color-text);
  font-size: var(--font-size-base);
  line-height: 1.5;
  outline: none;
  cursor: pointer;
  box-sizing: border-box;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
}

.admin-form-select__control:focus {
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring);
}

.admin-form-select__control.is-disabled,
.admin-form-select__control:disabled {
  background: var(--bg-page);
  border-color: var(--color-border);
  color: var(--color-muted);
  cursor: not-allowed;
  opacity: 0.75;
}
</style>
