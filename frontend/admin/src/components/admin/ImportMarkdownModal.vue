<template>
  <AdminModal
    :visible="visible"
    title="导入本地 Markdown"
    confirm-text="导入"
    width="480px"
    :confirm-loading="loading"
    :confirm-disabled="!canConfirm"
    @update:visible="onCancel"
    @confirm="onConfirm"
    @cancel="onCancel"
  >
    <div class="import-markdown-body">
      <AdminFormField
        label="Markdown 正文"
        hint="支持标准 Markdown、![[...]] 双链和 HTML <img> 三种图片引用"
      >
        <AdminFormInput
          v-model="markdown"
          type="textarea"
          placeholder="把 Markdown 全文粘贴到这里"
          :rows="8"
        />
      </AdminFormField>

      <AdminFormField
        label="选择图片文件夹"
        hint="请选择笔记所在的文件夹，asset / assets 子目录会递归包含（Chrome / Edge 支持文件夹选择）"
      >
        <AdminFormFile
          ref="fileInputRef"
          v-model="files"
          directory
        />
      </AdminFormField>
    </div>
  </AdminModal>
</template>

<script setup>
import { ref, computed } from 'vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminFormField from '@/components/admin/forms/AdminFormField.vue'
import AdminFormInput from '@/components/admin/forms/AdminFormInput.vue'
import AdminFormFile from '@/components/admin/forms/AdminFormFile.vue'

defineProps({
  visible: { type: Boolean, default: false },
  loading: { type: Boolean, default: false }
})

const emit = defineEmits(['confirm', 'cancel'])

const markdown = ref('')
const files = ref(null)
const fileInputRef = ref(null)

const canConfirm = computed(() => {
  return markdown.value.trim().length > 0 && files.value && files.value.length > 0
})

function onConfirm() {
  if (!canConfirm.value) return
  emit('confirm', { markdown: markdown.value, files: files.value })
}

function onCancel() {
  markdown.value = ''
  files.value = null
  fileInputRef.value?.reset()
  emit('cancel')
}

function reset() {
  markdown.value = ''
  files.value = null
  fileInputRef.value?.reset()
}

defineExpose({ reset })
</script>

<style scoped>
.import-markdown-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
</style>
