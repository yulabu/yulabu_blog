<template>
  <div class="admin-form-row" :class="{ 'admin-form-row--inline': inline }">
    <slot />
  </div>
</template>

<script setup>
defineProps({
  inline: {
    type: Boolean,
    default: false
  }
})
</script>

<style scoped>
.admin-form-row {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.admin-form-row--inline {
  flex-direction: row;
  gap: var(--space-4);
}

@media (max-width: 768px) {
  .admin-form-row--inline {
    flex-direction: column;
    gap: var(--space-3);
  }
}
</style>
