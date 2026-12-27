<template>
  <Teleport to="body">
    <BaseModal
      v-if="state.visible"
      class="message-box-modal"
      :visible="state.visible"
      :title="state.title"
      @cancel="onCancel"
    >
      <p class="modal-message">{{ state.message }}</p>

      <template #footer>
        <button
          v-if="state.type === 'confirm'"
          type="button"
          class="message-box-btn message-box-btn--cancel"
          @click="onCancel"
        >
          取消
        </button>
        <button
          type="button"
          class="message-box-btn message-box-btn--confirm"
          @click="onConfirm"
        >
          {{ state.type === 'confirm' ? '确定' : '知道了' }}
        </button>
      </template>
    </BaseModal>

    <!-- 轻提示队列：与上面的确认框状态相互独立 -->
    <TransitionGroup name="toast" tag="div" class="toast-container">
      <div
        v-for="item in toasts"
        :key="item.id"
        class="toast"
        :class="`toast--${item.type}`"
        role="status"
      >
        <span class="toast__text">{{ item.message }}</span>
      </div>
    </TransitionGroup>
  </Teleport>
</template>

<script setup lang="ts">
import { useMessageBox } from '@/composables/useMessageBox'
import BaseModal from '@/components/common/BaseModal.vue'

const { state, toasts, close } = useMessageBox()

function onConfirm() {
  close(true)
}

function onCancel() {
  close(false)
}
</script>

<style scoped>
.message-box-modal :deep(.base-modal__overlay) {
  background: var(--overlay-bg);
}

.message-box-modal :deep(.base-modal__dialog) {
  min-width: 320px;
  max-width: 420px;
  padding: var(--space-6);
  border-radius: var(--radius-modal);
  box-shadow: var(--shadow-modal);
  border: 1px solid var(--color-border);
  background: var(--bg-card);
}

.message-box-modal :deep(.base-modal__title) {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: 600;
  color: var(--color-heading);
}

.modal-message {
  margin: 0;
  font-size: var(--font-size-base);
  line-height: var(--line-height-base);
  color: var(--color-text);
}

.message-box-btn {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-button);
  border: 1px solid transparent;
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.message-box-btn--confirm {
  background: var(--color-primary);
  color: var(--color-on-primary);
  border-color: var(--color-primary);
}

.message-box-btn--confirm:hover {
  background: var(--color-primary-hover);
  border-color: var(--color-primary-hover);
}

.message-box-btn--cancel {
  background: var(--bg-card);
  color: var(--color-text);
  border-color: var(--color-border);
}

.message-box-btn--cancel:hover {
  background: var(--color-primary-soft);
  border-color: var(--color-border-strong);
  color: var(--color-primary);
}

.toast-container {
  position: fixed;
  top: var(--space-6);
  right: var(--space-6);
  z-index: 10000;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-2);
  pointer-events: none;
}

.toast {
  max-width: min(360px, calc(100vw - 32px));
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
  border-left-width: 3px;
  background: var(--bg-card);
  color: var(--color-text);
  box-shadow: var(--shadow-overlay);
  font-size: var(--font-size-base);
  line-height: var(--line-height-base);
  word-break: break-word;
  pointer-events: auto;
}

.toast--success {
  background: var(--color-success-bg);
  color: var(--color-success-text);
  border-color: var(--color-success);
}

.toast--error {
  background: var(--color-danger-bg);
  color: var(--color-danger-text);
  border-color: var(--color-danger);
}

.toast--warning {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
  border-color: var(--color-warning);
}

.toast--info {
  background: var(--color-info-bg);
  color: var(--color-info-text);
  border-color: var(--color-info);
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(20px);
}

.toast-move {
  transition: transform 0.25s ease;
}

@media (max-width: 640px) {
  .toast-container {
    top: var(--space-4);
    right: var(--space-4);
    left: var(--space-4);
    align-items: stretch;
  }

  .toast {
    max-width: none;
  }
}
</style>
