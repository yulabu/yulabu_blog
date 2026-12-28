<template>
  <Transition name="base-modal-fade">
    <div
      v-if="shouldRender"
      v-show="visible"
      class="base-modal__overlay"
      @click="onOverlayClick"
    >
      <div
        ref="dialogRef"
        class="base-modal__dialog"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        :style="dialogStyle"
        @click.stop
      >
        <div v-if="$slots.title || title" class="base-modal__header">
          <slot name="title">
            <h3 class="base-modal__title">{{ title }}</h3>
          </slot>
        </div>

        <div ref="bodyRef" class="base-modal__body">
          <slot />
        </div>

        <div v-if="showFooter" class="base-modal__footer">
          <slot name="footer">
            <button
              type="button"
              class="base-modal__btn base-modal__btn--cancel"
              :disabled="confirmLoading"
              @click="onCancel"
            >
              {{ cancelText }}
            </button>
            <button
              type="button"
              class="base-modal__btn base-modal__btn--confirm"
              :disabled="confirmDisabled || confirmLoading"
              @click="onConfirm"
            >
              <span v-if="confirmLoading" class="base-modal__spinner" aria-hidden="true"></span>
              {{ confirmLoading ? '处理中...' : confirmText }}
            </button>
          </slot>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script>
// 跨实例共享：打开栈与滚动锁计数（嵌套/多弹窗时只有最上层响应 Esc，关闭最后一个才解锁页面）
const openStack = []
let bodyLockCount = 0
let savedBodyOverflow = ''

function lockBodyScroll() {
  if (typeof document === 'undefined') return
  if (bodyLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  bodyLockCount += 1
}

function unlockBodyScroll() {
  if (typeof document === 'undefined') return
  if (bodyLockCount <= 0) return
  bodyLockCount -= 1
  if (bodyLockCount === 0) {
    document.body.style.overflow = savedBodyOverflow || ''
    savedBodyOverflow = ''
  }
}
</script>

<script setup>
import { computed, watch, onMounted, onUnmounted, nextTick, ref } from 'vue'

const props = defineProps({
  visible: { type: Boolean, required: true },
  title: { type: String, default: '' },
  width: { type: String, default: '360px' },
  maxWidth: { type: String, default: '90vw' },
  maxHeight: { type: String, default: '90vh' },
  closeOnOverlay: { type: Boolean, default: true },
  closeOnEsc: { type: Boolean, default: true },
  showFooter: { type: Boolean, default: true },
  confirmText: { type: String, default: '确定' },
  cancelText: { type: String, default: '取消' },
  confirmLoading: { type: Boolean, default: false },
  confirmDisabled: { type: Boolean, default: false },
  keepMounted: { type: Boolean, default: false }
})

const emit = defineEmits(['update:visible', 'confirm', 'cancel'])

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',')

const dialogRef = ref(null)
const bodyRef = ref(null)
const hasOpened = ref(props.visible)
const shouldRender = computed(() => (props.keepMounted ? hasOpened.value : props.visible))
const instanceId = Symbol('base-modal')
let previousFocus = null
let isOpen = false

const dialogStyle = computed(() => ({
  width: props.width,
  maxWidth: props.maxWidth,
  maxHeight: props.maxHeight
}))

function collectFocusable(root) {
  if (!root) return []
  return Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false
    return el.getClientRects().length > 0
  })
}

function focusInside() {
  const bodyFocusables = collectFocusable(bodyRef.value)
  const target = bodyFocusables[0] || dialogRef.value
  target?.focus?.({ preventScroll: true })
}

function handleOpen() {
  if (isOpen) return
  isOpen = true
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  openStack.push(instanceId)
  lockBodyScroll()
  nextTick(() => {
    if (isOpen) focusInside()
  })
}

function handleClose() {
  if (!isOpen) return
  isOpen = false
  const index = openStack.lastIndexOf(instanceId)
  if (index !== -1) openStack.splice(index, 1)
  unlockBodyScroll()
  const target = previousFocus
  previousFocus = null
  if (target && target.isConnected && typeof target.focus === 'function') {
    nextTick(() => {
      if (target.isConnected) target.focus({ preventScroll: true })
    })
  }
}

function close() {
  emit('update:visible', false)
}

function onOverlayClick() {
  if (!props.visible) return
  if (!props.closeOnOverlay) return
  close()
  emit('cancel')
}

function onCancel() {
  close()
  emit('cancel')
}

function onConfirm() {
  if (props.confirmDisabled || props.confirmLoading) return
  emit('confirm')
}

function onKeydown(e) {
  if (!props.visible) return
  if (openStack[openStack.length - 1] !== instanceId) return

  if (e.key === 'Escape') {
    if (!props.closeOnEsc) return
    e.preventDefault()
    e.stopPropagation()
    onCancel()
    return
  }

  if (e.key === 'Tab') {
    const focusables = collectFocusable(dialogRef.value)
    if (!focusables.length) {
      e.preventDefault()
      dialogRef.value?.focus({ preventScroll: true })
      return
    }
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    const active = document.activeElement
    if (!dialogRef.value?.contains(active) || active === dialogRef.value) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
      return
    }
    if (e.shiftKey && active === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }
}

watch(
  () => props.visible,
  (val) => {
    if (val) {
      hasOpened.value = true
      handleOpen()
    } else {
      handleClose()
    }
  },
  { immediate: true }
)

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  handleClose()
})
</script>

<style scoped>
.base-modal__overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background: var(--overlay-bg);
}

.base-modal__dialog {
  display: flex;
  flex-direction: column;
  max-width: 100%;
  padding: var(--space-6);
  overflow: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-modal);
  background: var(--bg-card);
  box-shadow: var(--shadow-modal);
  color: var(--color-text);
}

.base-modal__dialog:focus {
  outline: none;
}

.base-modal__header {
  margin-bottom: var(--space-4);
}

.base-modal__title {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: 600;
  line-height: 1.4;
  color: var(--color-heading);
}

.base-modal__body {
  flex: 1;
  min-height: 0;
}

.base-modal__footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-top: var(--space-6);
}

.base-modal__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  border: 1px solid transparent;
  border-radius: var(--radius-button);
  font-size: var(--font-size-base);
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.base-modal__btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.base-modal__spinner {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: var(--radius-pill);
  animation: base-modal-spin 0.7s linear infinite;
}

@keyframes base-modal-spin {
  to {
    transform: rotate(360deg);
  }
}

.base-modal__btn--confirm {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-primary);
}

.base-modal__btn--confirm:hover:not(:disabled) {
  background: var(--color-primary-hover);
  border-color: var(--color-primary-hover);
}

.base-modal__btn--cancel {
  background: var(--bg-card);
  border-color: var(--color-border-strong);
  color: var(--color-text);
}

.base-modal__btn--cancel:hover:not(:disabled) {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-heading);
}

.base-modal-fade-enter-active,
.base-modal-fade-leave-active {
  transition: opacity 0.2s ease;
}

.base-modal-fade-enter-from,
.base-modal-fade-leave-to {
  opacity: 0;
}
</style>
