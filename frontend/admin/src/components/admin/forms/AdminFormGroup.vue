<template>
  <div class="admin-form-group">
    <slot />
  </div>
</template>

<style scoped>
.admin-form-group {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}
</style>
