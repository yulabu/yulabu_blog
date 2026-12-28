<template>
  <div class="admin-image-upload">
    <div
      class="upload-area"
      :class="{ dragging: dragging && !locked, uploading, 'is-disabled': locked }"
      :aria-disabled="locked || undefined"
      @click="pickFile"
      @dragover.prevent="onDragOver"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <template v-if="uploading">
        <span class="area-text">上传中...</span>
      </template>

      <template v-else-if="modelValue">
        <img :src="modelValue" class="area-preview" alt="预览图" />
        <button
          v-if="!locked"
          type="button"
          class="area-remove"
          title="移除图片"
          aria-label="移除图片"
          @click.stop="onRemove"
        >
          <AppIcon icon="material-symbols:close" />
        </button>
      </template>

      <template v-else>
        <span class="area-plus">+</span>
        <span class="area-text">{{ locked ? '暂无封面' : '请上传封面' }}</span>
      </template>
    </div>

    <input
      ref="inputRef"
      type="file"
      class="hidden-input"
      :accept="accept"
      :disabled="locked"
      @change="onFileChange"
    />

    <p v-if="tip" class="upload-tip">{{ tip }}</p>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
import { MAX_IMAGE_SIZE } from '@/api/image'
import { useMessageBox } from '@/composables/useMessageBox'
import { IMAGE_ACCEPT, describeSkippedImageFiles, isAllowedImageFile } from '@/utils/imageFiles'

const props = defineProps({
  modelValue: { type: String, default: null },
  upload: { type: Function, required: true },
  accept: { type: String, default: IMAGE_ACCEPT },
  tip: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue'])
const { toast } = useMessageBox()

const inputRef = ref(null)
const dragging = ref(false)
const uploading = ref(false)
// disabled 与 readonly 对外语义不同，对上传区行为与样式一致：都阻止点击、拖拽、上传与移除
const locked = computed(() => props.disabled || props.readonly)

function pickFile() {
  if (locked.value || uploading.value) return
  inputRef.value?.click()
}

function onDragOver() {
  if (locked.value || uploading.value) return
  dragging.value = true
}

function onDrop(e) {
  dragging.value = false
  if (locked.value || uploading.value) return
  const file = e.dataTransfer?.files?.[0]
  if (file) handleFile(file)
}

function onRemove() {
  if (locked.value) return
  emit('update:modelValue', '')
}

function onFileChange() {
  if (locked.value) return
  const file = inputRef.value?.files?.[0]
  if (file) handleFile(file)
  inputRef.value.value = ''
}

async function handleFile(file) {
  if (locked.value) return
  if (!isAllowedImageFile(file)) {
    toast(describeSkippedImageFiles([file]), 'error')
    return
  }
  if (file.size > MAX_IMAGE_SIZE) {
    toast(`图片不能超过 ${MAX_IMAGE_SIZE / (1024 * 1024)}MB`, 'error')
    return
  }

  uploading.value = true
  try {
    const url = await props.upload(file)
    emit('update:modelValue', url)
  } catch (e) {
    toast(e.message || '上传失败', 'error')
  } finally {
    uploading.value = false
  }
}
</script>

<style scoped>
.admin-image-upload {
  display: block;
  max-width: 400px;
}

.upload-area {
  position: relative;
  width: 100%;
  height: 150px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  overflow: hidden;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.upload-area:hover:not(.is-disabled) {
  border-color: var(--color-primary);
}

.upload-area.dragging {
  border-color: var(--color-primary);
  background: var(--color-primary-soft);
}

.upload-area.uploading {
  cursor: default;
  border-color: var(--color-primary);
}

.upload-area.is-disabled {
  cursor: not-allowed;
  border-color: var(--color-border);
  background: var(--bg-page);
}

.upload-area.is-disabled .area-preview {
  opacity: 0.7;
}

.area-plus {
  font-size: 28px;
  font-weight: 300;
  line-height: 1;
  color: var(--color-muted);
}

.area-text {
  font-size: var(--font-size-sm);
  color: var(--color-muted);
}

.area-preview {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.area-remove {
  position: absolute;
  top: var(--space-2);
  right: var(--space-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--overlay-bg);
  color: var(--color-on-primary);
  font-size: var(--font-size-sm);
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.upload-area:hover .area-remove,
.area-remove:focus-visible {
  opacity: 1;
}

@media (hover: none), (max-width: 768px) {
  .area-remove {
    width: 28px;
    height: 28px;
    opacity: 1;
  }
}

.hidden-input {
  display: none;
}

.upload-tip {
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}
</style>
