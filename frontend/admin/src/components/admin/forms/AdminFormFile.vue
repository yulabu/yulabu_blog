<template>
  <div class="admin-form-file">
    <input
      ref="inputRef"
      type="file"
      class="admin-form-file__input"
      :accept="accept"
      :webkitdirectory="directory"
      :disabled="disabled"
      @change="onChange"
    />
    <p v-if="hint" class="admin-form-file__hint">{{ hint }}</p>
    <p v-if="selectedName" class="admin-form-file__selected">{{ selectedName }}</p>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  modelValue: {
    type: [Object, Array],
    default: null
  },
  accept: {
    type: String,
    default: ''
  },
  directory: {
    type: Boolean,
    default: false
  },
  hint: {
    type: String,
    default: ''
  },
  disabled: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue', 'change'])

const inputRef = ref(null)

const selectedName = computed(() => {
  const files = props.modelValue
  if (!files || files.length === 0) return ''
  const first = files[0]
  return first.webkitRelativePath
    ? first.webkitRelativePath.split('/')[0]
    : first.name
})

function onChange(e) {
  if (props.disabled) return
  const files = e.target.files
  emit('update:modelValue', files)
  emit('change', files)
}

watch(() => props.modelValue, (val) => {
  if (!val && inputRef.value) {
    inputRef.value.value = ''
  }
})

function reset() {
  if (inputRef.value) {
    inputRef.value.value = ''
  }
}

defineExpose({ reset })
</script>

<style scoped>
.admin-form-file {
  width: 100%;
}

.admin-form-file__input {
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--bg-card);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  outline: none;
  cursor: pointer;
  box-sizing: border-box;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.admin-form-file__input::file-selector-button {
  margin-right: var(--space-3);
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--bg-page);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.admin-form-file__input::file-selector-button:hover {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
}

.admin-form-file__input:focus {
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring);
}

.admin-form-file__input:disabled {
  background: var(--bg-page);
  border-color: var(--color-border);
  color: var(--color-muted);
  cursor: not-allowed;
  opacity: 0.75;
}

.admin-form-file__input:disabled::file-selector-button {
  cursor: not-allowed;
}

.admin-form-file__hint {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.admin-form-file__selected {
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-heading);
  word-break: break-all;
}
</style>
