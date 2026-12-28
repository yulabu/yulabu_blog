<template>
  <div class="image-import-queue">
    <div class="import-body">
      <div
        class="dropzone"
        :class="{ 'is-dragging': dragging && !busy, 'is-disabled': busy }"
        @dragenter.prevent="onDragEnter"
        @dragover.prevent="onDragOver"
        @dragleave.prevent="onDragLeave"
        @drop.prevent="onDrop"
      >
        <p class="dropzone-hint">{{ dropzoneHint }}</p>
        <div class="import-actions">
          <AdminButton variant="secondary" :disabled="busy" @click="pickImages">选择图片</AdminButton>
          <AdminButton variant="secondary" :disabled="busy" @click="pickFolder">添加文件夹</AdminButton>
          <AdminButton
            variant="primary"
            :disabled="busy || queue.length === 0"
            :loading="uploading"
            @click="startUpload"
          >
            {{ uploadButtonText }}
          </AdminButton>
        </div>
        <input
          ref="imageInputRef"
          type="file"
          class="hidden-input"
          multiple
          :accept="IMAGE_ACCEPT"
          :disabled="busy"
          @change="onFilesInputChange"
        />
        <input
          ref="folderInputRef"
          type="file"
          class="hidden-input"
          :webkitdirectory="true"
          multiple
          :disabled="busy"
          @change="onFilesInputChange"
        />
      </div>

      <p v-if="noticeText" class="import-notice" role="status">{{ noticeText }}</p>
      <p v-if="uploadError" class="import-error" role="alert">{{ uploadError }}</p>

      <div v-if="queue.length > 0" class="queue">
        <div class="queue-header">
          <span class="queue-title">待上传队列（{{ queue.length }} 张）</span>
          <div class="queue-meta">
            <span class="queue-total">共 {{ formatFileSize(totalBytes) }}</span>
            <AdminButton variant="text" :disabled="busy" @click="reset">清空队列</AdminButton>
          </div>
        </div>
        <ul class="queue-list">
          <li v-for="item in queue" :key="item.id" class="queue-item">
            <span class="queue-path" :title="item.relativePath">{{ item.relativePath }}</span>
            <span class="queue-size">{{ formatFileSize(item.size) }}</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 图片导入队列（用于文章编辑页弹窗）：选择图片、连续添加文件夹、拖拽文件/文件夹递归展开，
// 过滤非图片并分片上传。
import { computed, ref, watch } from 'vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import { getAdminImages, uploadImages } from '@/api/image'
import { useMessageBox } from '@/composables/useMessageBox'
import { formatFileSize } from '@/utils/imageMeta'
import { IMAGE_ACCEPT, describeSkippedImageFiles } from '@/utils/imageFiles'
import { readErrorMessage } from '@/utils/errorMessage'
import {
  appendToImageQueue,
  buildImportNoticeText,
  collectDropCandidates,
  createCandidateFromFile,
  reconcileLandedQueueItems,
  removeUploadedItems,
  type ImportCandidate,
  type ImageQueueItem,
  type ImportQueueStats
} from '@/utils/imageImportQueue'

const emit = defineEmits<{
  (event: 'uploaded', payload: { uploadedCount: number; partial: boolean }): void
  (event: 'busy-change', busy: boolean): void
  (event: 'cleared'): void
}>()

const { toast } = useMessageBox()

const imageInputRef = ref<HTMLInputElement | null>(null)
const folderInputRef = ref<HTMLInputElement | null>(null)

const queue = ref<ImageQueueItem[]>([])
const stats = ref<ImportQueueStats>({ added: 0, duplicates: 0, rejected: [] })
const totalBytes = computed(() => queue.value.reduce((sum, item) => sum + item.size, 0))
const noticeText = computed(() => buildImportNoticeText(stats.value))

const uploading = ref(false)
const collecting = ref(false)
const busy = computed(() => uploading.value || collecting.value)
const progress = ref<{ uploaded: number; total: number } | null>(null)
const uploadError = ref('')

// 同步发出忙碌状态变化，保证父组件在 uploaded 事件到达前已拿到复位后的 busy 状态
watch(busy, (value) => emit('busy-change', value), { flush: 'sync' })

function clearQueue() {
  queue.value = []
  stats.value = { added: 0, duplicates: 0, rejected: [] }
  uploadError.value = ''
  progress.value = null
}

function reset() {
  if (busy.value) return
  clearQueue()
  emit('cleared')
}

// ========== 入口：选择图片 / 添加文件夹 / 拖拽 ==========

function pickImages() {
  if (busy.value) return
  imageInputRef.value?.click()
}

function pickFolder() {
  if (busy.value) return
  folderInputRef.value?.click()
}

// 选择后清空 input.value，允许连续多次选择同一文件 / 同一文件夹
function onFilesInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  input.value = ''
  if (busy.value || files.length === 0) return
  addCandidates(files.map(createCandidateFromFile))
}

const dragging = ref(false)
let dragDepth = 0

function onDragEnter() {
  if (busy.value) return
  dragDepth += 1
  dragging.value = true
}

function onDragOver(event: DragEvent) {
  if (busy.value && event.dataTransfer) {
    event.dataTransfer.dropEffect = 'none'
  }
}

function onDragLeave() {
  if (dragDepth > 0) dragDepth -= 1
  if (dragDepth === 0) dragging.value = false
}

async function onDrop(event: DragEvent) {
  dragDepth = 0
  dragging.value = false
  if (busy.value) return
  const dataTransfer = event.dataTransfer
  if (!dataTransfer) return
  collecting.value = true
  try {
    const candidates = await collectDropCandidates({
      items: dataTransfer.items,
      files: dataTransfer.files
    })
    if (!uploading.value) addCandidates(candidates)
  } finally {
    collecting.value = false
  }
}

const dropzoneHint = computed(() => {
  if (collecting.value) return '正在读取文件...'
  if (uploading.value) return '上传中，暂不能添加文件'
  return '把图片或文件夹拖到这里，文件夹会自动展开子目录'
})

// ========== 队列维护 ==========

function addCandidates(candidates: ImportCandidate[]) {
  if (candidates.length === 0) return
  const result = appendToImageQueue(queue.value, candidates)
  queue.value = result.queue
  uploadError.value = ''
  stats.value = {
    added: stats.value.added + result.added.length,
    duplicates: stats.value.duplicates + result.duplicates,
    rejected: [
      ...stats.value.rejected,
      ...result.rejected.map((file) => ({ name: file.name, type: file.type }))
    ]
  }

  if (result.rejected.length > 0) {
    const skippedText = describeSkippedImageFiles(result.rejected)
    toast(skippedText, result.added.length === 0 ? 'error' : 'warning')
  } else if (result.added.length === 0 && result.duplicates > 0) {
    toast('所选图片均已在队列中', 'warning')
  }
}

// ========== 上传 ==========

const uploadButtonText = computed(() => {
  if (!uploading.value) {
    return queue.value.length > 0 ? `开始上传（${queue.value.length} 张）` : '开始上传'
  }
  if (progress.value) return `上传中 ${progress.value.uploaded}/${progress.value.total}`
  return '上传中...'
})

async function startUpload() {
  if (busy.value || queue.value.length === 0) return
  const items = queue.value.slice()
  const files = items.map((item) => item.file)
  const originalPaths = items.map((item) => item.originalPath)

  uploading.value = true
  progress.value = null
  uploadError.value = ''
  let completed = 0
  let emitPayload: { uploadedCount: number; partial: boolean } | null = null

  try {
    const result = await uploadImages({
      files,
      originalPaths,
      onProgress: (uploaded) => {
        completed = uploaded
        progress.value = { uploaded, total: files.length }
      }
    })
    clearQueue()
    toast(`上传成功 ${result.images.length} 张`)
    emitPayload = { uploadedCount: result.images.length, partial: false }
  } catch (error) {
    const reason = readErrorMessage(error, '上传失败')
    if (completed > 0) {
      queue.value = removeUploadedItems(queue.value, items.slice(0, completed))
      stats.value = {
        ...stats.value,
        added: Math.max(0, stats.value.added - completed)
      }
    }

    // 失败分片里可能有图片已按顺序落库：拉最新列表把已入库项从队列移除，避免重复上传；
    // 对账请求本身失败时保留现有错误提示与队列，不静默吞掉
    let landedCount = 0
    try {
      const data = await getAdminImages(1, 50, '', '')
      const reconciled = reconcileLandedQueueItems(queue.value, data.images ?? [])
      if (reconciled.removed.length > 0) {
        queue.value = reconciled.queue
        stats.value = {
          ...stats.value,
          added: Math.max(0, stats.value.added - reconciled.removed.length)
        }
      }
      landedCount = reconciled.removed.length
    } catch {
      // 保留原错误提示与队列，继续走下方提示
    }

    const remaining = queue.value.length
    const totalLanded = completed + landedCount
    if (remaining === 0 && totalLanded > 0) {
      clearQueue()
      toast(`上传请求中断，但经对账全部 ${totalLanded} 张均已入库`, 'warning')
      emitPayload = { uploadedCount: totalLanded, partial: false }
    } else {
      if (completed > 0) {
        const landedText = landedCount > 0 ? `，另已发现 ${landedCount} 张已入库并从队列移除` : ''
        uploadError.value = `上传中断：${reason}。已完成的 ${completed} 张已上传并保留在图片库中${landedText}，队列保留剩余 ${remaining} 张，可重试剩余队列或点「先匹配已上传」。`
      } else if (landedCount > 0) {
        uploadError.value = `上传失败：${reason}。已发现 ${landedCount} 张已入库并从队列移除，队列保留剩余 ${remaining} 张，可重试剩余队列或点「先匹配已上传」。`
      } else {
        uploadError.value = `上传失败：${reason}。队列已保留，可稍后重试。`
      }
      toast(`上传失败：${reason}`, 'error')
      emitPayload = { uploadedCount: totalLanded, partial: true }
    }
  } finally {
    uploading.value = false
    progress.value = null
  }

  if (emitPayload) {
    emit('uploaded', emitPayload)
  }
}
</script>

<style scoped>
.image-import-queue {
  width: 100%;
}

.import-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
}

.dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
  background: var(--bg-page);
  text-align: center;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.dropzone.is-dragging {
  border-color: var(--color-primary);
  background: var(--color-primary-soft);
}

.dropzone.is-disabled {
  cursor: not-allowed;
  opacity: 0.75;
}

.dropzone-hint {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-muted);
  overflow-wrap: anywhere;
}

.import-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
  max-width: 100%;
}

.hidden-input {
  display: none;
}

.import-notice {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-info-bg);
  color: var(--color-info-text);
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}

.import-error {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-danger-bg);
  color: var(--color-danger-text);
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}

.queue {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.queue-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--bg-page);
  border-bottom: 1px solid var(--border-divider);
  font-size: var(--font-size-sm);
}

.queue-title {
  font-weight: 600;
  color: var(--color-heading);
}

.queue-meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
}

.queue-total {
  color: var(--color-muted);
}

.queue-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 260px;
  overflow-y: auto;
  overflow-x: hidden;
}

.queue-item {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-divider);
  min-width: 0;
}

.queue-item:last-child {
  border-bottom: none;
}

.queue-path {
  flex: 1;
  min-width: 0;
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  color: var(--color-text);
  line-height: 1.5;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.queue-size {
  flex-shrink: 0;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
  line-height: 1.5;
  white-space: nowrap;
}

@media (max-width: 480px) {
  .dropzone {
    padding: var(--space-3);
  }
}
</style>
