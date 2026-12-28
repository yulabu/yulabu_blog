<template>
  <div class="admin-markdown-field" :class="{ 'is-disabled': locked }" :style="{ minHeight }">
    <MdEditor
      v-model="value"
      theme="light"
      previewTheme="github"
      codeTheme="github"
      :showCodeRowNumber="true"
      :toolbars="toolbars"
      :disabled="locked"
      class="admin-markdown-field__editor"
      @onUploadImg="handleUpload"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
// 必须先于 MdEditor 实例化：全局关闭原始 HTML 与 mermaid 渲染（见 utils/mdEditorSetup.ts）
import '@/utils/mdEditorSetup'
import { MdEditor } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import { useMessageBox } from '@/composables/useMessageBox'
import { describeSkippedImageFiles, partitionImageFiles } from '@/utils/imageFiles'

const props = defineProps({
  modelValue: {
    type: String,
    default: ''
  },
  uploadImages: {
    type: Function,
    default: null
  },
  minHeight: {
    type: String,
    default: '500px'
  },
  disabled: {
    type: Boolean,
    default: false
  },
  readonly: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue'])

// disabled 与 readonly 对外语义不同，对编辑器行为一致：都真正阻止输入与图片上传
const locked = computed(() => props.disabled || props.readonly)

const value = computed({
  get: () => props.modelValue,
  set: (v) => {
    if (locked.value) return
    emit('update:modelValue', v)
  }
})

const { toast } = useMessageBox()

const toolbars = [
  'bold',
  'italic',
  '-',
  'title',
  'strikeThrough',
  'quote',
  'unorderedList',
  'orderedList',
  'task',
  '-',
  'codeRow',
  'code',
  'link',
  'image',
  'table',
  'katex',
  '-',
  'revoke',
  'next',
  'preview',
  'previewOnly',
  'catalog',
  'github'
]

async function handleUpload(files, callback) {
  if (locked.value || !props.uploadImages) return
  const { accepted, rejected } = partitionImageFiles(Array.from(files))
  if (rejected.length > 0) {
    toast(describeSkippedImageFiles(rejected), accepted.length === 0 ? 'error' : 'warning')
  }
  if (accepted.length === 0) return
  try {
    const urls = await props.uploadImages(accepted)
    callback(urls)
  } catch (e) {
    // 透出后端文案（超限时是"单次最多上传 50 张图片"这类具体原因），兜底才是通用提示
    toast(e?.message || '图片上传失败', 'error')
  }
}
</script>

<style scoped>
.admin-markdown-field {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--bg-card);
}

.admin-markdown-field__editor {
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.admin-markdown-field.is-disabled {
  cursor: not-allowed;
  opacity: 0.85;
}
</style>
