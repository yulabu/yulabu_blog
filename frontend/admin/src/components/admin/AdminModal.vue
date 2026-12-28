<template>
  <BaseModal
    class="admin-modal"
    v-bind="props"
    @update:visible="emit('update:visible', $event)"
    @confirm="emit('confirm')"
    @cancel="emit('cancel')"
  >
    <template #default>
      <slot />
    </template>

    <template #title>
      <slot name="title" />
    </template>

    <template #footer>
      <slot name="footer">
        <AdminButton
          variant="secondary"
          :disabled="confirmLoading"
          @click="onCancel"
        >
          {{ cancelText }}
        </AdminButton>
        <AdminButton
          variant="primary"
          :loading="confirmLoading"
          :disabled="confirmDisabled"
          @click="onConfirm"
        >
          {{ confirmLoading ? '处理中...' : confirmText }}
        </AdminButton>
      </slot>
    </template>
  </BaseModal>
</template>

<script setup>
import BaseModal from '@/components/common/BaseModal.vue'
import AdminButton from '@/components/admin/AdminButton.vue'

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

function onCancel() {
  emit('update:visible', false)
  emit('cancel')
}

function onConfirm() {
  if (props.confirmDisabled || props.confirmLoading) return
  emit('confirm')
}
</script>
