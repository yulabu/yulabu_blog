<template>
  <button
    class="admin-button"
    :class="[
      `admin-button--${variant}`,
      { 'admin-button--loading': loading }
    ]"
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
  >
    <span v-if="loading" class="admin-button__spinner" aria-hidden="true"></span>
    <slot />
  </button>
</template>

<script setup>
defineProps({
  variant: {
    type: String,
    default: 'text',
    validator: (value) => ['primary', 'secondary', 'text', 'danger'].includes(value)
  },
  loading: {
    type: Boolean,
    default: false
  },
  disabled: {
    type: Boolean,
    default: false
  },
  type: {
    type: String,
    default: 'button'
  }
})
</script>

<style scoped>
.admin-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-button);
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  vertical-align: middle;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.admin-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.admin-button--loading {
  cursor: progress;
  opacity: 0.75;
}

.admin-button__spinner {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: var(--radius-pill);
  animation: admin-button-spin 0.7s linear infinite;
}

@keyframes admin-button-spin {
  to {
    transform: rotate(360deg);
  }
}

.admin-button--primary,
.admin-button--secondary {
  padding: var(--space-2) var(--space-4);
  font-size: var(--font-size-base);
}

.admin-button--primary {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-primary);
}

.admin-button--primary:hover:not(:disabled) {
  background: var(--color-primary-hover);
  border-color: var(--color-primary-hover);
}

.admin-button--secondary {
  background: var(--bg-card);
  border-color: var(--color-border-strong);
  color: var(--color-text);
}

.admin-button--secondary:hover:not(:disabled) {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-heading);
}

.admin-button--text,
.admin-button--danger {
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-control);
  font-size: var(--font-size-sm);
}

.admin-button--text {
  color: var(--color-primary);
}

.admin-button--text:hover:not(:disabled) {
  background: var(--color-primary-soft);
  color: var(--color-primary-hover);
}

.admin-button--danger {
  color: var(--color-danger-text);
}

.admin-button--danger:hover:not(:disabled) {
  background: var(--color-danger-bg);
  color: var(--color-danger-hover);
}
</style>
