<template>
  <div class="content-state" :class="[`content-state--${kind}`, `content-state--${size}`]">
    <span v-if="icon" class="content-state__badge" aria-hidden="true">
      <AppIcon :icon="icon" class="content-state__icon" />
    </span>
    <span class="content-state__text"><slot /></span>
    <button v-if="retryText" type="button" class="content-state__retry" @click="$emit('retry')">
      {{ retryText }}
    </button>
  </div>
</template>

<script setup>
/**
 * 空 / 加载 / 失败三种状态块（全站唯一实现）。
 * 柔和圆形图标底托 + 圆角胶囊重试按钮，弱网或无内容时保持温润体面。
 */
import AppIcon from '@/components/ui/AppIcon.vue'

defineProps({
  /** 有文案才渲染重试按钮（如「重新加载」）；点击 emit('retry') */
  retryText: {
    type: String,
    default: ''
  },
  kind: {
    type: String,
    default: 'empty'
  },
  size: {
    type: String,
    default: 'default'
  },
  icon: {
    type: String,
    default: ''
  }
})

defineEmits(['retry'])
</script>

<style scoped>
.content-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 40px 16px;
  font-family: var(--font-ui);
  color: var(--color-muted);
  font-size: 14px;
  line-height: 1.6;
  text-align: center;
}

.content-state--page {
  padding: 64px 20px;
}

.content-state--panel {
  padding: 42px 16px;
}

.content-state--compact {
  gap: 8px;
  padding: 22px 12px;
  font-size: 13px;
}

.content-state__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
}

.content-state--compact .content-state__badge {
  width: 42px;
  height: 42px;
}

.content-state__icon {
  font-size: 24px;
}

.content-state--compact .content-state__icon {
  font-size: 20px;
}

.content-state__text {
  max-width: 44ch;
}

/* 失败态：温和暖红底托 + 明确可重试出口 */
.content-state--error {
  color: var(--color-danger);
}

.content-state--error .content-state__badge {
  background: rgba(214, 92, 82, 0.12);
  color: var(--color-danger);
}

.content-state__retry {
  margin-top: 4px;
  height: 34px;
  padding: 0 18px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.28);
  border-radius: 999px;
  background: var(--bg-card-strong);
  color: var(--color-primary);
  font-family: var(--font-ui);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.content-state__retry:hover {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: #fff;
  transform: translateY(-1px);
}

.content-state__retry:active {
  transform: translateY(0);
}

@media (prefers-reduced-motion: reduce) {
  .content-state__retry {
    transition: none;
  }
}
</style>
