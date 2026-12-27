<template>
  <div class="cell-actions">
    <slot />
  </div>
</template>

<style scoped>
.cell-actions {
  display: flex;
  gap: var(--space-2);
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
}
</style>
