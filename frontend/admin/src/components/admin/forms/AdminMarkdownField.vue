<template>
  <div class="admin-markdown-field" :style="{ minHeight }">
    <MdEditor
      v-model="value"
      theme="light"
      previewTheme="github"
      codeTheme="github"
      :showCodeRowNumber="true"
      :toolbars="toolbars"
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
  }
})

const emit = defineEmits(['update:modelValue'])

const value = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v)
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
  if (!props.uploadImages) return
  try {
    const urls = await props.uploadImages(files)
    callback(urls)
  } catch (e) {
    // 透出后端文案（超限时是"单次最多上传 50 张图片"这类具体原因），兜底才是通用提示
    toast(e?.message || '图片上传失败', 'error')
  }
}
</script>

<style scoped>
.admin-markdown-field {
  border-radius: 8px;
  overflow: hidden;
}

.admin-markdown-field__editor {
  border-radius: 8px;
  overflow: hidden;
}
</style>
