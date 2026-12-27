<template>
  <label class="admin-form-checkbox" :class="{ 'is-disabled': disabled }">
    <input
      :checked="modelValue"
      type="checkbox"
      class="admin-form-checkbox__input"
      :disabled="disabled"
      @change="onChange"
    />
    <span class="admin-form-checkbox__label">{{ label }}</span>
  </label>
</template>

<script setup>
const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  label: {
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
  emit('update:modelValue', e.target.checked)
}
</script>

<style scoped>
.admin-form-checkbox {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) 0;
  color: var(--color-text);
  font-size: var(--font-size-base);
  cursor: pointer;
}

.admin-form-checkbox.is-disabled {
  color: var(--color-muted);
  cursor: not-allowed;
}

.admin-form-checkbox__input {
  width: 16px;
  height: 16px;
  accent-color: var(--color-primary);
  cursor: pointer;
}

.admin-form-checkbox__input:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.admin-form-checkbox__label {
  user-select: none;
}
</style>
