<template>
  <div class="image-manager-page">
    <div class="import-panel">
      <ImageImportQueue @uploaded="onImagesUploaded" />
    </div>

    <AdminPageCard
      title="图片管理"
      :loading="loading"
      :error="error"
      :empty="!loading && images.length === 0"
      :empty-text="emptyText"
      @retry="onRetry"
    >
      <template #search>
        <AdminSearchBar placeholder="按原文件名搜索..." @search="onSearch" />
      </template>
      <template #actions>
        <div class="filter-tabs" role="tablist" aria-label="按引用类型筛选">
          <button
            v-for="tab in IMAGE_FILTER_TABS"
            :key="tab.value || 'all'"
            type="button"
            role="tab"
            class="tab-btn"
            :class="{ active: activeType === tab.value }"
            :aria-selected="activeType === tab.value"
            @click="onFilterChange(tab.value)"
          >
            {{ tab.label }}
          </button>
        </div>
      </template>

      <div class="selection-bar">
        <label class="select-all" :class="{ disabled: selectableIds.length === 0 }">
          <input
            type="checkbox"
            :checked="allSelected"
            :indeterminate="someSelected"
            :disabled="selectableIds.length === 0"
            @change="toggleSelectAll"
          />
          <span>全选本页未引用{{ selectableIds.length ? `（${selectableIds.length}）` : '' }}</span>
        </label>
        <span v-if="selectedIds.size > 0" class="selection-count">已选 {{ selectedIds.size }} 张</span>
        <AdminButton
          class="batch-delete"
          variant="danger"
          :disabled="selectedIds.size === 0 || deletingId !== null"
          :loading="batchDeleting"
          @click="onBatchDelete"
        >
          批量删除
        </AdminButton>
      </div>

      <div class="image-grid">
        <article
          v-for="item in imageCards"
          :key="item.image.id"
          class="image-card"
          :class="{ 'is-selected': selectedIds.has(item.image.id) }"
        >
          <div class="card-thumb">
            <button
              type="button"
              class="thumb-btn"
              :aria-label="`查看大图：${item.name}`"
              @click="openPreview(item.image)"
            >
              <img
                v-if="thumbnailSource(item.image)"
                :src="thumbnailSource(item.image)"
                :alt="item.name"
                loading="lazy"
                @error="onThumbnailError(item.image)"
              />
              <span v-else class="thumb-fallback">图片加载失败</span>
            </button>
            <label v-if="item.selectable" class="card-check" :title="`选择 ${item.name}`">
              <input
                type="checkbox"
                :checked="selectedIds.has(item.image.id)"
                :aria-label="`选择 ${item.name}`"
                @change="onToggleSelect(item.image.id, $event)"
              />
            </label>
          </div>

          <div class="card-body">
            <div class="card-name" :title="item.name">{{ item.name }}</div>
            <div class="card-meta">
              <span>{{ formatFileSize(item.image.file_size) }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ formatImageDimensions(item.image.width, item.image.height) }}</span>
            </div>
            <div class="card-date">{{ formatBeijingDateTime(item.image.created_at) }}</div>

            <div class="card-ref">
              <span class="ref-badge" :class="`ref-badge--${item.reference.tone}`">
                {{ item.reference.label }}
              </span>
              <span v-if="item.reference.title" class="ref-title" :title="item.reference.title">
                {{ item.reference.title }}
              </span>
            </div>

            <div class="card-actions">
              <AdminButton variant="text" @click="onCopyUrl(item.image)">复制链接</AdminButton>
              <AdminButton variant="text" @click="onCopyMarkdown(item.image)">复制 Markdown</AdminButton>
              <AdminButton
                v-if="item.reference.link"
                variant="text"
                @click="goReference(item.image)"
              >
                {{ item.reference.linkLabel }}
              </AdminButton>
              <AdminButton
                variant="danger"
                :disabled="!item.selectable || batchDeleting || (deletingId !== null && deletingId !== item.image.id)"
                :loading="deletingId === item.image.id"
                :title="item.selectable ? undefined : '被引用的图片无法删除'"
                @click="onDeleteOne(item.image)"
              >
                删除
              </AdminButton>
            </div>
          </div>
        </article>
      </div>

      <Pagination v-if="!loading && totalPages > 1" v-model:page="page" :totalPages="totalPages" />
    </AdminPageCard>

    <AdminModal
      v-model:visible="previewVisible"
      title="图片预览"
      width="min(920px, 92vw)"
      @confirm="previewVisible = false"
    >
      <div v-if="previewImage" class="preview">
        <img
          v-if="!previewFailed"
          :src="previewImage.url"
          :alt="imageDisplayName(previewImage)"
          class="preview-image"
          @error="previewFailed = true"
        />
        <p v-else class="preview-error">图片加载失败</p>
        <div class="preview-info">
          <span class="preview-name">{{ imageDisplayName(previewImage) }}</span>
          <span>
            {{ formatFileSize(previewImage.file_size) }} ·
            {{ formatImageDimensions(previewImage.width, previewImage.height) }} ·
            {{ formatBeijingDateTime(previewImage.created_at) }}
          </span>
        </div>
      </div>
      <template #footer>
        <AdminButton variant="secondary" @click="previewVisible = false">关闭</AdminButton>
      </template>
    </AdminModal>
  </div>
</template>

<script setup lang="ts">
// 图片管理页：多文件夹/拖拽导入队列与缩略图网格浏览（筛选、搜索、分页、预览、复制、删除与引用跳转）。
// 上传结束（成功或中断）后回到第一页并刷新列表，让已落库图片立即可见。
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAdminList } from '@/composables/useAdminList'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useMessageBox } from '@/composables/useMessageBox'
import {
  getAdminImages,
  deleteAdminImage,
  deleteAdminImagesBatch
} from '@/api/image'
import type { AdminImage, AdminImageFilterType } from '@/types/api'
import {
  IMAGE_FILTER_TABS,
  buildImageMarkdown,
  formatFileSize,
  formatImageDimensions,
  imageDisplayName,
  imageReferenceDisplay,
  isImageUnreferenced
} from '@/utils/imageMeta'
import { formatBeijingDateTime } from '@/utils/date'
import { copyText } from '@/utils/clipboard'
import AdminPageCard from '@/components/admin/AdminPageCard.vue'
import AdminSearchBar from '@/components/admin/AdminSearchBar.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import ImageImportQueue from '@/components/admin/ImageImportQueue.vue'
import Pagination from '@/components/common/Pagination.vue'

const PAGE_SIZE = 12

const router = useRouter()
const { toast, confirm } = useMessageBox()

const activeType = ref<'' | AdminImageFilterType>('')
const searchQuery = ref('')

const {
  items: images,
  loading,
  page,
  totalPages,
  error,
  fetch: fetchImages,
  refresh
} = useAdminList<AdminImage>(
  (pageNum, pageSize) => getAdminImages(pageNum, pageSize, activeType.value, searchQuery.value),
  {
    pageSize: PAGE_SIZE,
    errorMessage: '获取图片列表失败',
    extractList: (data) => data.images ?? [],
    extractTotalPages: (data) => data.totalPages || 1
  }
)

const imageCards = computed(() =>
  images.value.map((image) => ({
    image,
    name: imageDisplayName(image),
    reference: imageReferenceDisplay(image),
    selectable: isImageUnreferenced(image)
  }))
)

const emptyText = computed(() => {
  if (searchQuery.value) return '没有找到匹配的图片'
  if (activeType.value) return '当前筛选下暂无图片'
  return '暂无图片'
})

// ========== 筛选与搜索 ==========

function onFilterChange(value: '' | AdminImageFilterType) {
  if (value === activeType.value) return
  activeType.value = value
  page.value = 1
  clearSelection()
  fetchImages()
}

function onSearch(query: string) {
  const next = query.trim()
  if (next === searchQuery.value) return
  searchQuery.value = next
  page.value = 1
  clearSelection()
  fetchImages()
}

function onRetry() {
  clearSelection()
  refresh()
}

// 上传成功或中断后都刷新：新图片按时间倒序，回到第一页更直观
function onImagesUploaded() {
  clearSelection()
  page.value = 1
  refresh()
}

// ========== 缩略图加载失败回退 ==========

const failedSources = ref<Set<string>>(new Set())

function thumbnailSource(image: AdminImage): string {
  if (image.thumb_url && !failedSources.value.has(`thumb:${image.id}`)) return image.thumb_url
  if (!failedSources.value.has(`full:${image.id}`)) return image.url
  return ''
}

function onThumbnailError(image: AdminImage) {
  const next = new Set(failedSources.value)
  const thumbKey = `thumb:${image.id}`
  const fullKey = `full:${image.id}`
  if (image.thumb_url && !failedSources.value.has(thumbKey)) {
    next.add(thumbKey)
    if (image.thumb_url === image.url) next.add(fullKey)
  } else {
    next.add(fullKey)
  }
  failedSources.value = next
}

// ========== 勾选与删除 ==========

const selectedIds = ref<Set<number>>(new Set())

const selectableIds = computed(() =>
  images.value.filter(isImageUnreferenced).map((image) => image.id)
)
const allSelected = computed(
  () => selectableIds.value.length > 0 && selectableIds.value.every((id) => selectedIds.value.has(id))
)
const someSelected = computed(
  () => !allSelected.value && selectableIds.value.some((id) => selectedIds.value.has(id))
)

function clearSelection() {
  if (selectedIds.value.size > 0) selectedIds.value = new Set()
}

function onToggleSelect(id: number, event: Event) {
  const checked = (event.target as HTMLInputElement).checked
  const next = new Set(selectedIds.value)
  if (checked) next.add(id)
  else next.delete(id)
  selectedIds.value = next
}

function toggleSelectAll() {
  const next = new Set(selectedIds.value)
  if (allSelected.value) {
    for (const id of selectableIds.value) next.delete(id)
  } else {
    for (const id of selectableIds.value) next.add(id)
  }
  selectedIds.value = next
}

watch(page, clearSelection)
watch(images, (list) => {
  const allowed = new Set(list.filter(isImageUnreferenced).map((image) => image.id))
  if ([...selectedIds.value].some((id) => !allowed.has(id))) {
    selectedIds.value = new Set([...selectedIds.value].filter((id) => allowed.has(id)))
  }
})

function errorText(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) return message
  }
  return fallback
}

// 删除后刷新；若当前页删空且不是第一页，回到上一页
async function reloadAfterDelete() {
  await refresh()
  if (page.value > 1 && images.value.length === 0) {
    page.value -= 1
  }
}

const deletingId = ref<number | null>(null)

async function onDeleteOne(image: AdminImage) {
  if (!isImageUnreferenced(image)) return
  if (deletingId.value !== null || batchDeleting.value) return

  const ok = await confirm('删除图片', `确定要删除图片「${imageDisplayName(image)}」吗？删除后无法恢复。`)
  if (!ok) return

  deletingId.value = image.id
  try {
    await deleteAdminImage(image.id)
    toast('已删除')
    clearSelection()
    await reloadAfterDelete()
  } catch (e) {
    toast(errorText(e, '删除失败'), 'error')
  } finally {
    deletingId.value = null
  }
}

const { run: runBatchDelete, loading: batchDeleting } = useAsyncAction(
  (ids: number[]) => deleteAdminImagesBatch(ids),
  {
    successMessage: (result) => result.message || '删除成功',
    onSuccess: async () => {
      clearSelection()
      await reloadAfterDelete()
    }
  }
)

async function onBatchDelete() {
  const ids = [...selectedIds.value]
  if (ids.length === 0 || batchDeleting.value || deletingId.value !== null) return

  const ok = await confirm('批量删除', `确定要删除选中的 ${ids.length} 张图片吗？删除后无法恢复。`)
  if (!ok) return

  await runBatchDelete(ids)
}

// ========== 预览与复制 ==========

const previewVisible = ref(false)
const previewImage = ref<AdminImage | null>(null)
const previewFailed = ref(false)

function openPreview(image: AdminImage) {
  previewImage.value = image
  previewFailed.value = false
  previewVisible.value = true
}

async function onCopyUrl(image: AdminImage) {
  const ok = await copyText(image.url)
  if (ok) toast('已复制图片地址')
  else toast('复制失败，请手动复制', 'error')
}

async function onCopyMarkdown(image: AdminImage) {
  const ok = await copyText(buildImageMarkdown(image))
  if (ok) toast('已复制 Markdown 图片语法')
  else toast('复制失败，请手动复制', 'error')
}

function goReference(image: AdminImage) {
  const { link } = imageReferenceDisplay(image)
  if (link) router.push(link)
}
</script>

<style scoped>
.image-manager-page {
  width: 100%;
}

.import-panel {
  margin-bottom: var(--space-5);
}

.filter-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-width: 100%;
  background: var(--bg-page);
  border-radius: var(--radius-control);
  padding: 4px;
}

.tab-btn {
  border: none;
  background: transparent;
  padding: 6px 14px;
  border-radius: var(--radius-control);
  font-size: var(--font-size-sm);
  color: var(--color-muted);
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.tab-btn:hover {
  color: var(--color-heading);
}

.tab-btn.active {
  background: var(--bg-card);
  color: var(--color-heading);
  box-shadow: var(--shadow-xs);
}

.selection-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
  padding: var(--space-2) 0 var(--space-3);
  margin-bottom: var(--space-3);
  border-bottom: 1px solid var(--border-divider);
}

.select-all {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text);
  cursor: pointer;
  user-select: none;
}

.select-all.disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.select-all input,
.card-check input {
  width: 16px;
  height: 16px;
  accent-color: var(--color-primary);
  cursor: pointer;
}

.select-all.disabled input {
  cursor: not-allowed;
}

.selection-count {
  font-size: var(--font-size-sm);
  color: var(--color-muted);
}

.batch-delete {
  margin-left: auto;
}

.image-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: var(--space-3);
  padding: var(--space-1) 0 var(--space-4);
}

.image-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  overflow: hidden;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.image-card:hover,
.image-card.is-selected {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-card);
}

.card-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  background: var(--bg-page);
  overflow: hidden;
}

.thumb-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--color-muted);
  font-size: var(--font-size-xs);
  cursor: zoom-in;
}

.thumb-btn img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb-fallback {
  padding: var(--space-2);
  text-align: center;
}

.card-check {
  position: absolute;
  top: var(--space-2);
  left: var(--space-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--bg-card);
  box-shadow: var(--shadow-xs);
  cursor: pointer;
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  padding: var(--space-3);
}

.card-name {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-heading);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.card-date {
  font-size: var(--font-size-xs);
  color: var(--color-muted);
}

.card-ref {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-1);
  min-width: 0;
}

.ref-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: var(--radius-tag);
  font-size: var(--font-size-xs);
  font-weight: 500;
  white-space: nowrap;
  background: var(--bg-page);
  color: var(--color-muted);
}

.ref-badge--content {
  background: var(--color-info-bg);
  color: var(--color-info-text);
}

.ref-badge--cover {
  background: var(--color-success-bg);
  color: var(--color-success-text);
}

.ref-badge--diary {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
}

.ref-badge--unbound {
  border: 1px dashed var(--color-border-strong);
}

.ref-title {
  flex: 1;
  min-width: 0;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
  margin-top: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--border-divider);
}

.preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}

.preview-image {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 60vh;
  object-fit: contain;
  border-radius: var(--radius-md);
  background: var(--bg-page);
}

.preview-error {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger-text);
}

.preview-info {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  width: 100%;
  min-width: 0;
  font-size: var(--font-size-xs);
  color: var(--color-muted);
  overflow-wrap: anywhere;
}

.preview-name {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-heading);
}

@media (max-width: 480px) {
  .selection-bar {
    gap: var(--space-2);
  }

  .batch-delete {
    margin-left: 0;
  }
}
</style>
