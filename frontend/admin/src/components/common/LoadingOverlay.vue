<template>
  <Transition name="fade">
    <div v-if="visible" class="loading-overlay" role="status" aria-live="polite">
      <div class="spinner" aria-hidden="true"></div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
defineProps<{ visible: boolean }>()
</script>

<style scoped>
.loading-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--overlay-bg);
}

.spinner {
  width: 40px;
  height: 40px;
  border: 4px solid var(--color-primary-soft-strong);
  border-top-color: var(--color-primary);
  border-radius: var(--radius-pill);
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
