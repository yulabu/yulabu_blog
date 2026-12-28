<template>
  <div class="admin-page-card">
    <div
      class="admin-page-card__header"
      :class="{ 'admin-page-card__header--with-search': Boolean($slots.search) }"
    >
      <div class="admin-page-card__heading">
        <div class="admin-page-card__title-wrap">
          <h2 class="admin-page-card__title">{{ title }}</h2>
          <slot name="title-extra" />
        </div>
        <p v-if="subtitle" class="admin-page-card__subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.search" class="admin-page-card__search">
        <slot name="search" />
      </div>
      <div v-if="$slots.actions" class="admin-page-card__actions">
        <slot name="actions" />
      </div>
    </div>

    <div v-if="loading" class="admin-page-card__state admin-page-card__loading" role="status">
      <slot name="loading">
        <span class="admin-page-card__spinner" aria-hidden="true"></span>
        <span>加载中...</span>
      </slot>
    </div>

    <div v-else-if="error" class="admin-page-card__state admin-page-card__error" role="alert">
      <slot name="error" :error="error" :retry="onRetry">
        <p class="admin-page-card__error-text">{{ error }}</p>
        <AdminButton variant="primary" @click="onRetry">重试</AdminButton>
      </slot>
    </div>

    <div v-else-if="empty" class="admin-page-card__state admin-page-card__empty">
      <slot name="empty">{{ emptyText }}</slot>
    </div>

    <slot v-else />
  </div>
</template>

<script setup>
import AdminButton from '@/components/admin/AdminButton.vue'

defineProps({
  title: {
    type: String,
    required: true
  },
  subtitle: {
    type: String,
    default: ''
  },
  loading: {
    type: Boolean,
    default: false
  },
  empty: {
    type: Boolean,
    default: false
  },
  emptyText: {
    type: String,
    default: '暂无数据'
  },
  error: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['retry'])

function onRetry() {
  emit('retry')
}
</script>

<style scoped>
.admin-page-card {
  padding: var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.admin-page-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

.admin-page-card__heading {
  min-width: 0;
}

.admin-page-card__title {
  margin: 0;
  font-size: var(--font-size-title);
  font-weight: 600;
  line-height: 1.4;
  color: var(--color-heading);
}

.admin-page-card__title-wrap {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.admin-page-card__subtitle {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-muted);
}

.admin-page-card__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.admin-page-card__search {
  flex: 1;
  min-width: 160px;
  max-width: 280px;
  margin: 0 var(--space-4);
}

.admin-page-card__header--with-search {
  display: grid;
  grid-template-columns: minmax(200px, 280px) minmax(0, 1fr);
  grid-template-areas:
    'heading heading'
    'search actions';
  align-items: center;
  gap: var(--space-3) var(--space-4);
}

.admin-page-card__header--with-search .admin-page-card__heading {
  grid-area: heading;
}

.admin-page-card__header--with-search .admin-page-card__search {
  grid-area: search;
  flex: none;
  width: 100%;
  min-width: 0;
  max-width: none;
  margin: 0;
}

.admin-page-card__header--with-search .admin-page-card__actions {
  grid-area: actions;
  justify-content: flex-end;
  min-width: 0;
}

@media (max-width: 768px) {
  .admin-page-card__header--with-search {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'heading'
      'search'
      'actions';
  }

  .admin-page-card__header--with-search .admin-page-card__actions {
    justify-content: flex-start;
  }
}

.admin-page-card__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  padding: 40px 0;
  text-align: center;
  font-size: var(--font-size-base);
  color: var(--color-muted);
}

.admin-page-card__spinner {
  width: 20px;
  height: 20px;
  border: 2px solid var(--color-primary-soft-strong);
  border-top-color: var(--color-primary);
  border-radius: var(--radius-pill);
  animation: admin-page-card-spin 0.8s linear infinite;
}

@keyframes admin-page-card-spin {
  to {
    transform: rotate(360deg);
  }
}

.admin-page-card__error-text {
  margin: 0;
  font-size: var(--font-size-base);
  color: var(--color-danger-text);
}
</style>
