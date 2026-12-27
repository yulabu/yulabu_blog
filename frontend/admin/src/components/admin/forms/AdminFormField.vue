<template>
  <div class="admin-form-field">
    <label v-if="label" class="admin-form-field__label">
      {{ label }}
      <span v-if="required" class="admin-form-field__required" aria-hidden="true">*</span>
    </label>
    <div class="admin-form-field__control">
      <slot />
    </div>
    <p v-if="error" class="admin-form-field__error" role="alert">{{ error }}</p>
    <p v-if="hint" class="admin-form-field__hint">{{ hint }}</p>
  </div>
</template>

<script setup>
defineProps({
  label: {
    type: String,
    default: ''
  },
  required: {
    type: Boolean,
    default: false
  },
  hint: {
    type: String,
    default: ''
  },
  error: {
    type: String,
    default: ''
  }
})
</script>

<style scoped>
.admin-form-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.admin-form-field__label {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-heading);
}

.admin-form-field__required {
  margin-left: 2px;
  color: var(--color-danger);
}

.admin-form-field__hint {
  margin: 0;
  font-size: var(--font-size-xs);
  line-height: 1.5;
  color: var(--color-muted);
}

.admin-form-field__error {
  margin: 0;
  font-size: var(--font-size-xs);
  line-height: 1.5;
  color: var(--color-danger-text);
}
</style>
