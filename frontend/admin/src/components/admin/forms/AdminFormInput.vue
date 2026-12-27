<template>
  <input
    v-if="type !== 'textarea'"
    ref="inputRef"
    :type="type"
    :value="modelValue"
    :placeholder="placeholder"
    :disabled="disabled"
    :readonly="readonly"
    :maxlength="maxlength ?? undefined"
    :autofocus="autofocus"
    class="admin-form-input"
    :class="{ 'is-disabled': disabled, 'is-readonly': readonly && !disabled }"
    @input="onInput"
    @blur="emit('blur', $event)"
    @keyup.enter="emit('keyup.enter', $event)"
  />
  <textarea
    v-else
    ref="inputRef"
    :value="modelValue"
    :placeholder="placeholder"
    :disabled="disabled"
    :readonly="readonly"
    :maxlength="maxlength ?? undefined"
    :autofocus="autofocus"
    :rows="rows"
    class="admin-form-input admin-form-input--textarea"
    :class="{ 'is-disabled': disabled, 'is-readonly': readonly && !disabled }"
    @input="onInput"
    @blur="emit('blur', $event)"
    @keyup.enter="emit('keyup.enter', $event)"
  ></textarea>
</template>

<script setup>
import { ref } from 'vue'

defineProps({
  modelValue: {
    type: String,
    default: ''
  },
  type: {
    type: String,
    default: 'text'
  },
  placeholder: {
    type: String,
    default: ''
  },
  disabled: {
    type: Boolean,
    default: false
  },
  readonly: {
    type: Boolean,
    default: false
  },
  maxlength: {
    type: Number,
    default: null
  },
  autofocus: {
    type: Boolean,
    default: false
  },
  rows: {
    type: Number,
    default: 8
  }
})

const emit = defineEmits(['update:modelValue', 'blur', 'keyup.enter'])

const inputRef = ref(null)

function onInput(e) {
  emit('update:modelValue', e.target.value)
}

function focus() {
  inputRef.value?.focus()
}

defineExpose({ focus, inputRef })
</script>

<style scoped>
.admin-form-input {
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--bg-card);
  color: var(--color-text);
  font-size: var(--font-size-base);
  line-height: 1.5;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
}

.admin-form-input:focus {
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring);
}

.admin-form-input::placeholder {
  color: var(--color-muted);
}

.admin-form-input.is-readonly {
  background: var(--bg-page);
  color: var(--color-text);
  cursor: default;
}

.admin-form-input.is-disabled {
  background: var(--bg-page);
  border-color: var(--color-border);
  color: var(--color-muted);
  cursor: not-allowed;
  opacity: 0.75;
}

.admin-form-input--textarea {
  min-height: 160px;
  resize: vertical;
  line-height: 1.6;
}
</style>
