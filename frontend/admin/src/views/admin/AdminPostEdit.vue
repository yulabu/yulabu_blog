<template>
  <div class="post-edit-page">
    <AdminPageCard :title="isEdit ? '编辑文章' : '新建文章'">
      <template #title-extra>
        <AdminStatusBadge :type="currentStatus" />
      </template>
      <template #actions>
        <div class="post-edit-actions">
          <AdminButton variant="secondary" @click="goBack">返回</AdminButton>
          <span class="action-divider" aria-hidden="true"></span>
          <div class="action-group action-group--tools">
            <AdminButton variant="text" :disabled="isTrash || matching" @click="openImportModal">导入文章图片</AdminButton>
            <AdminButton variant="text" :loading="matching" :disabled="isTrash || matching" @click="onAutoMatchImages">自动匹配文中图片</AdminButton>
          </div>
          <span class="action-divider" aria-hidden="true"></span>
          <div class="action-group action-group--primary">
            <template v-if="isTrash">
              <AdminButton variant="primary" :loading="loading" @click="onRestoreEdit">恢复为草稿</AdminButton>
              <AdminButton variant="danger" :loading="loading" @click="onForceDeleteEdit">彻底删除</AdminButton>
            </template>
            <template v-else-if="currentStatus === 'published'">
              <AdminButton variant="primary" :loading="loading" @click="onSavePublished">保存</AdminButton>
              <AdminButton variant="danger" :loading="loading" @click="onMoveToTrash">移至回收站</AdminButton>
            </template>
            <template v-else>
              <AdminButton variant="secondary" :loading="loading" @click="onSaveDraft">保存草稿</AdminButton>
              <AdminButton variant="primary" :loading="loading" @click="onPublish">发布</AdminButton>
            </template>
          </div>
        </div>
      </template>

      <div
        v-if="matchResult"
        class="match-result"
        :class="`match-result--${matchResultTone}`"
        :role="matchResult.kind === 'error' ? 'alert' : 'status'"
        aria-live="polite"
      >
        <div class="match-result__body">
          <p v-if="matchResult.kind === 'empty'" class="match-result__line">
            正文中没有需要匹配的本地图片
          </p>
          <p v-else-if="matchResult.kind === 'error'" class="match-result__line">
            自动匹配失败：{{ matchResult.message }}
          </p>
          <template v-else>
            <p class="match-result__line">
              匹配完成：成功 {{ matchResult.matchedCount }} 处<template v-if="matchResult.unmatched.length">，未匹配 {{ matchResult.unmatched.length }} 处</template><template v-if="matchResult.conflicts.length">，同名冲突 {{ matchResult.conflicts.length }} 处</template>
            </p>
            <div v-if="matchResult.unmatched.length" class="match-result__group">
              <span class="match-result__label">未匹配：</span>
              <ul class="match-result__list">
                <li
                  v-for="(item, i) in matchResult.unmatched"
                  :key="`unmatched-${item.index}-${i}`"
                  class="match-result__item"
                  :title="item.path"
                >
                  {{ item.name }}
                </li>
              </ul>
            </div>
            <div v-if="matchResult.conflicts.length" class="match-result__group">
              <span class="match-result__label">同名冲突：</span>
              <ul class="match-result__list">
                <li
                  v-for="(item, i) in matchResult.conflicts"
                  :key="`conflict-${item.index}-${i}`"
                  class="match-result__item"
                  :title="item.path"
                >
                  {{ item.name }}（{{ item.candidateCount }} 张候选）
                </li>
              </ul>
            </div>
          </template>
        </div>
        <div class="match-result__actions">
          <AdminButton
            variant="secondary"
            :disabled="isTrash || matching"
            @click="openImportModal"
          >
            继续上传图片
          </AdminButton>
          <AdminButton
            variant="secondary"
            :loading="matching"
            :disabled="isTrash"
            @click="onAutoMatchImages"
          >
            重新匹配
          </AdminButton>
          <AdminButton variant="text" @click="goImageManager">去图片管理</AdminButton>
          <AdminButton variant="text" :disabled="matching" @click="closeMatchResult">关闭</AdminButton>
        </div>
      </div>

      <AdminForm>
        <AdminFormField label="标题">
          <AdminFormInput v-model="form.title" placeholder="请输入标题" :disabled="isTrash" />
        </AdminFormField>

        <AdminFormField label="封面">
          <AdminImageUpload
            v-model="form.cover"
            :upload="uploadCoverImage"
            tip="建议尺寸 16/9，支持 jpg/jpeg/png/webp 格式"
            :disabled="isTrash"
          />
        </AdminFormField>

        <AdminFormField label="摘要">
          <AdminFormInput v-model="form.summary" placeholder="请输入摘要" :maxlength="128" :disabled="isTrash" />
          <div class="char-count">{{ form.summary.length }}/128</div>
        </AdminFormField>

        <AdminFormRow inline>
          <AdminFormGroup>
            <AdminFormField label="标签" hint="可多选，最多 8 个">
              <div class="tag-field">
                <AdminTagMultiSelect
                  v-model="form.tagIds"
                  :options="tags"
                  :disabled="isTrash"
                />
                <button type="button" class="btn-add" @click="openTagModal" title="新建标签" :disabled="isTrash">+</button>
              </div>
            </AdminFormField>
          </AdminFormGroup>
          <AdminFormGroup>
            <AdminFormField label="作者">
              <AdminFormInput v-model="form.author" placeholder="作者" :disabled="isTrash" />
            </AdminFormField>
          </AdminFormGroup>
          <AdminFormGroup>
            <AdminFormField label="所属专栏" hint="随保存/发布生效">
              <AdminFormSelect
                v-model="form.columnId"
                placeholder="无专栏"
                :options="columnOptions"
                :disabled="isTrash"
              />
            </AdminFormField>
          </AdminFormGroup>
        </AdminFormRow>

        <AdminFormField label="正文">
          <AdminMarkdownField v-model="form.content" :upload-images="uploadImagesForEditor" :disabled="isTrash" />
        </AdminFormField>
      </AdminForm>
      <div v-if="isTrash" class="trash-tip">该文章在回收站中为只读，需恢复为草稿后方可编辑</div>
    </AdminPageCard>

    <!-- 新建标签弹窗 -->
    <AdminModal
      v-model:visible="tagModalVisible"
      title="新建标签"
      confirm-text="确定"
      :confirm-loading="tagSaving"
      @confirm="onCreateTag"
    >
      <AdminFormField label="标签名">
        <AdminFormInput
          ref="tagInputRef"
          v-model="newTagName"
          placeholder="请输入标签名"
          @keyup.enter="onCreateTag"
        />
      </AdminFormField>
    </AdminModal>

    <!-- 导入文章图片弹窗：保留队列状态，全部上传完成后自动触发文中图片匹配 -->
    <AdminModal
      :visible="importModalVisible"
      title="导入文章图片"
      width="560px"
      keep-mounted
      :close-on-overlay="!importBusy"
      :close-on-esc="!importBusy"
      @update:visible="onImportModalVisible"
    >
      <ImageImportQueue
        @uploaded="onImagesImported"
        @busy-change="importBusy = $event"
        @cleared="hasPendingUploaded = false"
      />
      <template #footer>
        <AdminButton
          v-if="hasPendingUploaded"
          variant="secondary"
          :disabled="importBusy"
          @click="matchPendingUploaded"
        >
          先匹配已上传
        </AdminButton>
        <AdminButton variant="secondary" :disabled="importBusy" @click="closeImportModal">关闭</AdminButton>
      </template>
    </AdminModal>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, computed, nextTick, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { useMessageBox } from '@/composables/useMessageBox'
import { getTags, createTag } from '@/api/tag'
import { getAdminPost, createPost, updatePost, unbindImages, deletePost, restorePost, forceDeletePost } from '@/api/post'
import { getAdminColumns, addColumnPost, removeColumnPost } from '@/api/column'
import { uploadImages, matchImages } from '@/api/image'
import { describeSkippedImageFiles, partitionImageFiles } from '@/utils/imageFiles'
import {
  extractLocalImageRefs,
  filterMatchableImageRefs,
  buildMarkdownWithImageUrls,
  buildMatchedReplacements,
  basenameOfImagePath
} from '@/utils/importMarkdown'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminImageUpload from '@/components/admin/AdminImageUpload.vue'
import AdminStatusBadge from '@/components/admin/AdminStatusBadge.vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import AdminPageCard from '@/components/admin/AdminPageCard.vue'
import ImageImportQueue from '@/components/admin/ImageImportQueue.vue'
import AdminForm from '@/components/admin/forms/AdminForm.vue'
import AdminFormRow from '@/components/admin/forms/AdminFormRow.vue'
import AdminFormGroup from '@/components/admin/forms/AdminFormGroup.vue'
import AdminFormField from '@/components/admin/forms/AdminFormField.vue'
import AdminFormInput from '@/components/admin/forms/AdminFormInput.vue'
import AdminFormSelect from '@/components/admin/forms/AdminFormSelect.vue'
import AdminTagMultiSelect from '@/components/admin/AdminTagMultiSelect.vue'
import AdminMarkdownField from '@/components/admin/forms/AdminMarkdownField.vue'

const route = useRoute()
const router = useRouter()
const { toast, confirm } = useMessageBox()

const isEdit = computed(() => !!route.params.id)

const form = ref({
  title: '',
  summary: '',
  tagIds: [],
  author: '匿名',
  content: '',
  columnId: '',
  lastColumnId: '',
  cover: ''
})

const tags = ref([])
const loading = ref(false)
const tagModalVisible = ref(false)
const newTagName = ref('')
const tagInputRef = ref(null)
const tagSaving = ref(false)
const matching = ref(false)
const matchResult = ref(null)
const importModalVisible = ref(false)
const importBusy = ref(false)
const hasPendingUploaded = ref(false)

// ===== 图片绑定：ensureDraft 延迟建草稿 + 双快照脏检查 =====
const draftId = ref(null)
let draftPromise = null

// 快照：上次保存/加载后的表单状态，用于脏检查
const originalData = ref(null)

function snapshotForm() {
  return {
    title: form.value.title,
    summary: form.value.summary,
    tagIds: [...form.value.tagIds],
    author: form.value.author,
    content: form.value.content,
    columnId: form.value.columnId,
    cover: form.value.cover
  }
}

function isDeepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

const hasUnsavedChanges = computed(() => {
  if (!originalData.value) return false
  return !isDeepEqual(originalData.value, snapshotForm())
})

// 确保草稿已创建并返回 post_id（Promise 去重，防止输入/上传并发重复建草稿）
async function ensureDraft() {
  if (isEdit.value) return Number(route.params.id)
  if (draftId.value) return draftId.value
  if (draftPromise) return draftPromise

  draftPromise = (async () => {
    try {
      const res = await createPost({
        title: form.value.title || '未命名草稿',
        content: form.value.content,
        summary: form.value.summary,
        author: form.value.author || '匿名',
        tagIds: [...form.value.tagIds],
        cover: form.value.cover?.trim() || null
      })
      draftId.value = res.id
      return res.id
    } finally {
      draftPromise = null
    }
  })()

  return draftPromise
}

// 首次输入触发建草稿（进入页面但什么都不做则不建，避免脏数据）
watch(
  () => [form.value.title, form.value.content, form.value.summary],
  () => {
    if (!isEdit.value && !draftId.value && !draftPromise) {
      ensureDraft().catch(() => {})
    }
  }
)

const columns = ref([])
const currentStatus = ref('draft')
const isTrash = computed(() => currentStatus.value === 'trash')

// 返回时保留来源 tab 与搜索词：fromStatus / fromQ（列表透传）优先
function pushPostListWithStatus(fallbackStatus) {
  const fromStatus = route.query.fromStatus ? String(route.query.fromStatus) : ''
  const fromQ = route.query.fromQ ? String(route.query.fromQ) : ''
  const status = fromStatus || fallbackStatus || ''
  const query = {}
  if (status && status !== 'trash') query.status = status
  if (fromQ) query.q = fromQ
  router.push({ path: '/admin/posts', query })
}

let pendingEditPath = ''

async function replaceWithEditRoute(postId) {
  const nextQuery = {}
  if (route.query.fromStatus) nextQuery.fromStatus = route.query.fromStatus
  if (route.query.fromQ) nextQuery.fromQ = route.query.fromQ
  const targetPath = `/admin/posts/${postId}/edit`
  pendingEditPath = targetPath
  try {
    await router.replace({
      path: targetPath,
      query: Object.keys(nextQuery).length ? nextQuery : undefined,
      state: { preserveScroll: true }
    })
  } finally {
    pendingEditPath = ''
  }
}

// 更新脏检查快照：使用提交时刻的表单快照，columnId 始终以服务端真实落库值 lastColumnId 为准
function syncOriginalSnapshot(submittedForm) {
  originalData.value = {
    ...submittedForm,
    tagIds: [...submittedForm.tagIds],
    columnId: form.value.lastColumnId
  }
}

const columnOptions = computed(() =>
  columns.value.map((c) => ({ value: c.id, label: c.name }))
)

async function fetchColumns() {
  try {
    columns.value = await getAdminColumns()
  } catch (e) {
    toast('获取专栏列表失败', 'error')
  }
}

// 专栏关联随保存/发布统一提交；后端 addColumnPost 单事务原子替换旧专栏，仅清空时调用 removeColumnPost
async function syncColumnRelation(postId, nextColumnId) {
  const prevColumnId = form.value.lastColumnId
  if (nextColumnId === prevColumnId) return true

  try {
    if (nextColumnId) {
      await addColumnPost(Number(nextColumnId), postId)
    } else if (prevColumnId) {
      await removeColumnPost(Number(prevColumnId), postId)
    }
    form.value.lastColumnId = nextColumnId
    return true
  } catch (e) {
    toast(`文章已保存，但所属专栏更新失败：${e?.message || '未知错误'}`, 'error')
    return false
  }
}

async function fetchTags() {
  try {
    tags.value = await getTags()
  } catch (e) {
    toast('获取标签失败', 'error')
  }
}

function openTagModal() {
  tagModalVisible.value = true
  newTagName.value = ''
  nextTick(() => {
    tagInputRef.value?.focus()
  })
}

function closeTagModal() {
  tagModalVisible.value = false
  newTagName.value = ''
}

const matchResultTone = computed(() => {
  const result = matchResult.value
  if (!result) return 'success'
  if (result.kind === 'error') return 'error'
  if (result.kind === 'empty') return 'info'
  return result.unmatched.length > 0 || result.conflicts.length > 0 ? 'warning' : 'success'
})

function closeMatchResult() {
  matchResult.value = null
}

function openImportModal() {
  if (isTrash.value || matching.value) return
  importModalVisible.value = true
}

function closeImportModal() {
  if (importBusy.value) return
  importModalVisible.value = false
}

function onImportModalVisible(visible) {
  if (visible) {
    importModalVisible.value = true
    return
  }
  closeImportModal()
}

async function matchPendingUploaded() {
  if (importBusy.value) return
  importModalVisible.value = false
  await onAutoMatchImages()
}

// 批量导入完成后联动：部分中断保留弹窗与队列并允许「先匹配已上传」；
// 全部成功则自动收起弹窗（队列已由组件清空），只要正文里已有待匹配的本地引用就自动触发一次匹配
async function onImagesImported(payload) {
  const partial = Boolean(payload?.partial)
  const uploadedCount = Number(payload?.uploadedCount || 0)
  if (partial) {
    if (uploadedCount > 0) hasPendingUploaded.value = true
    return
  }

  hasPendingUploaded.value = false
  importModalVisible.value = false

  if (uploadedCount <= 0) return
  await onAutoMatchImages({ silentIfEmpty: true })
}

// 图片管理仅作兜底排查（同名冲突 / 清理孤儿图），新标签页打开避免丢失本页未保存状态
function goImageManager() {
  const href = router.resolve('/admin/images').href
  window.open(href, '_blank', 'noopener,noreferrer')
}

// 自动匹配文中图片：只处理未被 /uploads/ 覆盖的本地引用，按原文件名匹配后把成功项改写为标准 Markdown
// 并更新正文（不自动保存）；未匹配与冲突保持原文，结果在页内结果条展示
async function onAutoMatchImages(options = {}) {
  if (isTrash.value || matching.value) return

  const silentIfEmpty = options?.silentIfEmpty === true
  const content = form.value.content
  const refs = filterMatchableImageRefs(extractLocalImageRefs(content))
  if (refs.length === 0) {
    if (!silentIfEmpty) matchResult.value = { kind: 'empty' }
    return
  }

  matching.value = true
  try {
    const result = await matchImages(refs.map((ref) => ref.rawPath))
    if (form.value.content !== content) {
      matchResult.value = { kind: 'error', message: '正文在匹配期间已修改，请重新匹配' }
      return
    }

    const matched = Array.isArray(result?.matched) ? result.matched : []
    const replacements = buildMatchedReplacements(refs, matched)
    if (replacements.length > 0) {
      form.value.content = buildMarkdownWithImageUrls(content, replacements)
    }

    const unmatched = (Array.isArray(result?.unmatched) ? result.unmatched : []).map((item) => ({
      index: item.index,
      path: item.path,
      name: basenameOfImagePath(item.path)
    }))
    const conflicts = (Array.isArray(result?.conflicts) ? result.conflicts : []).map((item) => ({
      index: item.index,
      path: item.path,
      name: basenameOfImagePath(item.path),
      candidateCount: Array.isArray(item.candidates) ? item.candidates.length : 0
    }))

    matchResult.value = {
      kind: 'done',
      matchedCount: replacements.length,
      unmatched,
      conflicts
    }
  } catch (e) {
    const message = e?.message || '未知错误'
    matchResult.value = { kind: 'error', message }
    toast(`自动匹配失败：${message}`, 'error')
  } finally {
    matching.value = false
  }
}

async function onCreateTag() {
  const name = newTagName.value.trim()
  if (!name) {
    toast('标签名不能为空', 'error')
    return
  }

  const exists = tags.value.some(tag => tag.name.toLowerCase() === name.toLowerCase())
  if (exists) {
    toast('该标签已存在', 'error')
    return
  }

  tagSaving.value = true
  try {
    const newTag = await createTag(name)
    toast('标签创建成功')
    closeTagModal()
    await fetchTags()
    if (form.value.tagIds.length < 8 && !form.value.tagIds.includes(newTag.id)) {
      form.value.tagIds = [...form.value.tagIds, newTag.id]
    }
  } catch (e) {
    toast(e.message || '创建失败', 'error')
  } finally {
    tagSaving.value = false
  }
}

async function handleUploadImages(inputFiles) {
  if (isTrash.value) {
    toast('回收站文章为只读，请先恢复为草稿', 'error')
    throw new Error('trash readonly')
  }
  const { accepted: files, rejected } = partitionImageFiles(Array.from(inputFiles))
  if (rejected.length > 0) {
    toast(describeSkippedImageFiles(rejected), files.length === 0 ? 'error' : 'warning')
  }
  if (files.length === 0) throw new Error('没有可上传的图片')
  // 先把草稿落库（图片要有可保存的归属对象），上传本身不需要 id
  await ensureDraft()
  return uploadImages({
    files,
    // 只在分了多片时触发（见 api/image.ts），逐片提示进度
    onProgress: (done, total) => {
      toast(`上传中 ${done}/${total}`)
    }
  })
}

// 封面上传：只需返回 URL（v-model 由 AdminImageUpload 写入 form.cover）。
// 不上传「类型」——图片的引用类型由引用它的业务对象决定（后端按 URL 派生 image_id）
async function uploadCoverImage(file) {
  if (isTrash.value) {
    toast('回收站文章为只读，请先恢复为草稿', 'error')
    throw new Error('trash readonly')
  }
  await ensureDraft()
  const result = await uploadImages({ files: [file] })
  return result.images[0].url
}

async function uploadImagesForEditor(files) {
  const result = await handleUploadImages(Array.from(files))
  return result.images.map((img) => img.url)
}

async function fetchPost() {
  if (!isEdit.value) return
  try {
    const post = await getAdminPost(Number(route.params.id))
    form.value = {
      title: post.title || '',
      summary: post.summary || '',
      tagIds: Array.isArray(post.tags) && post.tags.length
        ? post.tags.map((tag) => tag.id)
        : post.category ? [post.category.id] : [],
      author: post.author || '匿名',
      content: post.content || '',
      columnId: post.column?.id || '',
      lastColumnId: post.column?.id || '',
      cover: post.cover || ''
    }
    currentStatus.value = post.status || 'draft'
    originalData.value = snapshotForm()
  } catch (e) {
    toast('获取文章失败', 'error')
  }
}

// 保存草稿：仅 draft 状态使用，无强制校验；保存后留在当前页继续编辑
async function onSaveDraft() {
  if (loading.value || isTrash.value) return

  loading.value = true
  try {
    const submittedForm = snapshotForm()
    const postForm = {
      title: submittedForm.title.trim() || '未命名草稿',
      content: submittedForm.content,
      summary: submittedForm.summary.trim(),
      author: submittedForm.author.trim(),
      tagIds: [...submittedForm.tagIds],
      cover: submittedForm.cover?.trim() || null
    }

    const wasEdit = isEdit.value
    const postId = wasEdit ? Number(route.params.id) : await ensureDraft()
    await updatePost(postId, postForm, 'draft')
    const columnSynced = await syncColumnRelation(postId, submittedForm.columnId)
    syncOriginalSnapshot(submittedForm)
    if (!wasEdit) {
      draftId.value = postId
      await replaceWithEditRoute(postId)
    }
    if (columnSynced) {
      toast('草稿已保存')
    }
  } catch (e) {
    toast(e.message || '保存失败', 'error')
  } finally {
    loading.value = false
  }
}

// 保存：published 状态使用，校验标题/正文，保存后保持 published
async function onSavePublished(options) {
  if (loading.value || isTrash.value) return

  if (!form.value.title.trim()) {
    toast('标题不能为空', 'error')
    return
  }
  if (!form.value.content.trim()) {
    toast('正文不能为空', 'error')
    return
  }

  loading.value = true
  try {
    const submittedForm = snapshotForm()
    const postForm = {
      title: submittedForm.title.trim(),
      content: submittedForm.content,
      summary: submittedForm.summary.trim(),
      author: submittedForm.author.trim(),
      tagIds: [...submittedForm.tagIds],
      cover: submittedForm.cover?.trim() || null
    }
    const postId = isEdit.value ? Number(route.params.id) : await ensureDraft()
    await updatePost(postId, postForm, 'published')
    const columnSynced = await syncColumnRelation(postId, submittedForm.columnId)
    syncOriginalSnapshot(submittedForm)
    if (!columnSynced) return
    toast('保存成功')
    if (options?.stay === true) return
    pushPostListWithStatus('published')
  } catch (e) {
    toast(e.message || '保存失败', 'error')
  } finally {
    loading.value = false
  }
}

// 发布：校验标题/正文，将状态更新为 published
async function onPublish() {
  if (loading.value || isTrash.value) return

  if (!form.value.title.trim()) {
    toast('标题不能为空', 'error')
    return
  }
  if (!form.value.content.trim()) {
    toast('正文不能为空', 'error')
    return
  }

  loading.value = true
  try {
    const submittedForm = snapshotForm()
    const postForm = {
      title: submittedForm.title.trim(),
      content: submittedForm.content,
      summary: submittedForm.summary.trim(),
      author: submittedForm.author.trim(),
      tagIds: [...submittedForm.tagIds],
      cover: submittedForm.cover?.trim() || null
    }

    const wasEdit = isEdit.value
    const postId = wasEdit ? Number(route.params.id) : await ensureDraft()
    await updatePost(postId, postForm, 'published')
    currentStatus.value = 'published'
    const columnSynced = await syncColumnRelation(postId, submittedForm.columnId)
    syncOriginalSnapshot(submittedForm)
    if (!columnSynced) {
      if (!wasEdit) {
        draftId.value = postId
        await replaceWithEditRoute(postId)
      }
      return
    }
    toast('发布成功')
    pushPostListWithStatus('published')
  } catch (e) {
    toast(e.message || '发布失败', 'error')
  } finally {
    loading.value = false
  }
}

// 全局保存快捷键 Ctrl+S / Cmd+S（捕获阶段监听，确保在 Markdown 编辑器内也生效）
function handleSaveShortcut(event) {
  if (!(event.ctrlKey || event.metaKey)) return
  if (event.altKey || event.shiftKey || event.isComposing || event.repeat) return
  if (event.key.toLowerCase() !== 's') return
  event.preventDefault()
  if (
    isTrash.value ||
    loading.value ||
    tagModalVisible.value ||
    importModalVisible.value ||
    importBusy.value ||
    matching.value
  ) {
    return
  }
  if (currentStatus.value === 'published') {
    onSavePublished({ stay: true })
  } else {
    onSaveDraft()
  }
}

// 移至回收站
async function onMoveToTrash() {
  if (loading.value) return
  const ok = await confirm('移至回收站', '确定要将该文章移至回收站吗？')
  if (!ok) return
  loading.value = true
  try {
    await deletePost(Number(route.params.id))
    toast('已移至回收站')
    originalData.value = snapshotForm()
    pushPostListWithStatus('trash')
  } catch (e) {
    toast(e.message || '操作失败', 'error')
  } finally {
    loading.value = false
  }
}

// trash：恢复为草稿
async function onRestoreEdit() {
  if (loading.value) return
  loading.value = true
  try {
    await restorePost(Number(route.params.id))
    toast('已恢复至草稿')
    currentStatus.value = 'draft'
    originalData.value = snapshotForm()
  } catch (e) {
    toast(e.message || '恢复失败', 'error')
  } finally {
    loading.value = false
  }
}

// trash：彻底删除
async function onForceDeleteEdit() {
  if (loading.value) return
  const ok = await confirm('彻底删除确认', '彻底删除后无法恢复，确定要删除这篇文章吗？')
  if (!ok) return
  loading.value = true
  try {
    await forceDeletePost(Number(route.params.id))
    toast('已彻底删除')
    pushPostListWithStatus('trash')
  } catch (e) {
    toast(e.message || '删除失败', 'error')
  } finally {
    loading.value = false
  }
}

function goBack() {
  pushPostListWithStatus(currentStatus.value)
}

onBeforeRouteLeave(async (to) => {
  // 新建转编辑的 URL 无缝替换不视为离开页面，跳过脏检查与离页解绑
  if (pendingEditPath && to.path === pendingEditPath) return true

  // 1. 未保存修改：确认是否离开
  if (hasUnsavedChanges.value) {
    const ok = await confirm('提示', '当前内容尚未保存，确定要离开吗？未保存的内容将会丢失。')
    if (!ok) return false
  }

  // 2. 离开前差集解绑：正文不再引用的图片置为孤儿（后端幂等）
  const postId = isEdit.value ? Number(route.params.id) : draftId.value
  if (postId) {
    try {
      await unbindImages(postId)
    } catch { /* 静默忽略 */ }
  }
  return true
})

onMounted(() => {
  window.addEventListener('keydown', handleSaveShortcut, true)
  fetchTags()
  fetchColumns()
  if (isEdit.value) {
    fetchPost()
  } else {
    originalData.value = snapshotForm()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleSaveShortcut, true)
})
</script>

<style scoped>
.post-edit-page {
  width: 100%;
}

.post-edit-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.action-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.action-divider {
  width: 1px;
  height: 18px;
  background: var(--color-border);
  flex-shrink: 0;
}

@media (max-width: 768px) {
  .action-divider {
    display: none;
  }
}

/* 摘要字数提示（与 AdminDiaryEdit 的 .char-count 同款；后端超 128 会回 400，这里让用户不用撞墙） */
.char-count {
  font-size: 12px;
  color: var(--color-muted);
  text-align: right;
  margin-top: 4px;
}

.tag-field {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.tag-field :deep(.tag-multi-select) {
  flex: 1;
  min-width: 0;
}

.btn-add {
  width: 36px;
  height: 42px;
  border-radius: var(--radius-button);
  border: none;
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: 20px;
  cursor: pointer;
  transition: background 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.btn-add:hover {
  background: var(--color-primary-hover);
}

.match-result {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-info-bg);
}

.match-result--success {
  background: var(--color-success-bg);
}

.match-result--warning {
  background: var(--color-warning-bg);
}

.match-result--error {
  background: var(--color-danger-bg);
  border-color: rgba(var(--color-danger-rgb), 0.2);
}

.match-result__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.match-result__line {
  margin: 0;
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text);
}

.match-result--error .match-result__line {
  color: var(--color-danger-text);
}

.match-result__group {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  min-width: 0;
}

.match-result__label {
  flex-shrink: 0;
  font-size: var(--font-size-xs);
  line-height: 20px;
  color: var(--color-muted);
}

.match-result__list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-2);
  max-height: 96px;
  overflow-y: auto;
  margin: 0;
  padding: 0;
  list-style: none;
}

.match-result__item {
  max-width: 100%;
  padding: 0 var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-tag);
  background: var(--bg-card);
  font-size: var(--font-size-xs);
  line-height: 20px;
  color: var(--color-text);
  overflow-wrap: anywhere;
}

.match-result__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
  flex-shrink: 0;
}

.trash-tip {
  margin-top: 16px;
  padding: 12px 16px;
  background: var(--color-danger-bg);
  border: 1px solid rgba(var(--color-danger-rgb), 0.2);
  border-radius: var(--radius-control);
  font-size: 13px;
  color: var(--color-danger-text);
  text-align: center;
}
</style>
