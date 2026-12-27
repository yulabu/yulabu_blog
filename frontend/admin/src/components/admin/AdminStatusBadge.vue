<template>
  <span class="admin-status-badge" :class="badgeClass">
    {{ badgeText }}
  </span>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  type: {
    type: String,
    required: true
  }
})

const MAP = {
  published: { text: '已发布', class: 'published' },
  trash: { text: '回收站', class: 'trash' },
  draft: { text: '草稿', class: 'draft' },
  show: { text: '显示', class: 'show' },
  hide: { text: '隐藏', class: 'hide' },
  pinned: { text: '置顶', class: 'pinned' },
  normal: { text: '普通', class: 'normal' }
}

const badge = computed(() => MAP[props.type] || { text: props.type, class: '' })
const badgeText = computed(() => badge.value.text)
const badgeClass = computed(() => badge.value.class)
</script>

<style scoped>
.admin-status-badge {
  display: inline-block;
  padding: 2px var(--space-2);
  border-radius: var(--radius-tag);
  font-size: var(--font-size-xs);
  font-weight: 500;
  line-height: 1.5;
  white-space: nowrap;
}

.admin-status-badge.published,
.admin-status-badge.show {
  background: var(--color-success-bg);
  color: var(--color-success-text);
}

.admin-status-badge.trash,
.admin-status-badge.hide,
.admin-status-badge.normal {
  background: var(--bg-page);
  color: var(--color-muted);
}

.admin-status-badge.pinned {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
}

.admin-status-badge.draft {
  background: var(--color-info-bg);
  color: var(--color-info-text);
}
</style>
