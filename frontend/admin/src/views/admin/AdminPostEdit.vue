<template>
  <div class="post-edit-page">
    <AdminPageCard :title="isEdit ? '编辑文章' : '新建文章'">
      <template #title-extra>
        <AdminStatusBadge :type="currentStatus" />
      </template>
      <template #actions>
        <AdminButton variant="secondary" @click="goBack">返回</AdminButton>
        <template v-if="isTrash">
          <AdminButton variant="primary" :loading="loading" @click="onRestoreEdit">恢复为草稿</AdminButton>
          <AdminButton variant="danger" :loading="loading" @click="onForceDeleteEdit">彻底删除</AdminButton>
        </template>
        <template v-else-if="currentStatus === 'published'">
          <AdminButton variant="secondary" @click="openImportModal" :disabled="isTrash">导入附图片Markdown文章</AdminButton>
          <AdminButton variant="primary" :loading="loading" @click="onSavePublished">保存</AdminButton>
          <AdminButton variant="danger" :loading="loading" @click="onMoveToTrash">移至回收站</AdminButton>
        </template>
        <template v-else>
          <AdminButton variant="secondary" @click="openImportModal">导入附图片Markdown文章</AdminButton>
          <AdminButton variant="secondary" :loading="loading" @click="onSaveDraft">保存草稿</AdminButton>
          <AdminButton variant="primary" :loading="loading" @click="onPublish">发布</AdminButton>
        </template>
      </template>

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
            <AdminFormField label="所属专栏" hint="切换后立即生效">
              <AdminFormSelect
                v-model="form.columnId"
                placeholder="无专栏"
                :options="columnOptions"
                :disabled="isTrash || columnSaving"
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

    <!-- 导入本地 Markdown 弹窗 -->
    <ImportMarkdownModal
      ref="importModalRef"
      :visible="importModalVisible"
      :loading="loading"
      @confirm="handleImport"
      @cancel="closeImportModal"
    />
  </div>
</template>

<script setup>
import { ref, onMounted, computed, nextTick, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { useMessageBox } from '@/composables/useMessageBox'
import { getTags, createTag } from '@/api/tag'
import { getAdminPost, createPost, updatePost, unbindImages, deletePost, restorePost, forceDeletePost } from '@/api/post'
import { getAdminColumns, addColumnPost, removeColumnPost } from '@/api/column'
import { uploadImages } from '@/api/image'
import { describeSkippedImageFiles, partitionImageFiles } from '@/utils/imageFiles'
import {
  convertExternalHtmlImages,
  extractLocalImageRefs,
  matchImagesByFilename,
  buildMarkdownWithImageUrls
} from '@/utils/importMarkdown'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminImageUpload from '@/components/admin/AdminImageUpload.vue'
import AdminStatusBadge from '@/components/admin/AdminStatusBadge.vue'
import ImportMarkdownModal from '@/components/admin/ImportMarkdownModal.vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import AdminPageCard from '@/components/admin/AdminPageCard.vue'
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
const importModalVisible = ref(false)
const importModalRef = ref(null)

// ===== 图片绑定：ensureDraft 延迟建草稿 + 双快照脏检查 =====
const draftId = ref(null)
let draftPromise = null

// 分片上传进度：批量上传（编辑器粘贴多张 / 导入 Markdown 附图片）时提示到第几张，
// 失败时也用来自查已上传多少张（已上传的图留在图片库里，正文不会写回半成品）
const uploadProgress = ref({ done: 0, total: 0 })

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
const columnSaving = ref(false)
const currentStatus = ref('draft')
const isTrash = computed(() => currentStatus.value === 'trash')

// 返回时保留来源 tab：fromStatus（列表透传）优先，否则用当前状态（trash 除外）
function pushPostListWithStatus(fallbackStatus) {
  const fromStatus = route.query.fromStatus ? String(route.query.fromStatus) : ''
  const status = fromStatus || fallbackStatus || ''
  const query = status && status !== 'trash' ? { status } : {}
  router.push({ path: '/admin/posts', query })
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

// 专栏切换立即生效（新建/编辑一致）：新建时草稿未建则先 ensureDraft 再入列，
// 与封面上传同一模式。val === lastColumnId 说明是回显赋值或失败回滚触发的假变更，
// 非用户操作；连续快速切换用循环以 form.columnId 最新值收敛，不丢更新
watch(() => form.value.columnId, async (val) => {
  if (columnSaving.value) return
  if (val === form.value.lastColumnId) return

  columnSaving.value = true
  try {
    const postId = isEdit.value ? Number(route.params.id) : await ensureDraft()

    while (form.value.columnId !== form.value.lastColumnId) {
      const target = form.value.columnId
      if (target) {
        await addColumnPost(Number(target), postId)
        toast('已加入专栏')
      } else {
        await removeColumnPost(form.value.lastColumnId, postId)
        toast('已移出专栏')
      }
      form.value.lastColumnId = target
    }
  } catch (e) {
    toast(e.message || '专栏更新失败', 'error')
    form.value.columnId = form.value.lastColumnId
  } finally {
    columnSaving.value = false
  }
})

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

function openImportModal() {
  importModalVisible.value = true
}

function closeImportModal() {
  importModalVisible.value = false
  importModalRef.value?.reset()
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
  uploadProgress.value = { done: 0, total: files.length }
  return uploadImages({
    files,
    // 只在分了多片时触发（见 api/image.ts），逐片提示进度
    onProgress: (done, total) => {
      uploadProgress.value = { done, total }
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

async function handleImport({ markdown, files }) {
  // 先把代码块外的外链 HTML <img> 转成标准 Markdown：渲染侧已关 HTML，
  // 不转的话导入后会按文本显示。站内相对路径仍交给下面的上传替换流程。
  const prepared = convertExternalHtmlImages(markdown)
  const refs = extractLocalImageRefs(prepared)
  if (refs.length === 0) {
    // 正文照常导入，但说清楚没图——静默关闭会让「图片没导进来」看起来像成功
    form.value.content = prepared
    toast('正文已导入，未发现本地图片引用', 'warning')
    closeImportModal()
    return
  }

  const { matched, unmatched, conflicted } = matchImagesByFilename(refs, files)
  if (matched.length === 0) {
    toast('没有匹配到任何图片', 'error')
    return
  }

  loading.value = true
  try {
    const uniqueFiles = []
    const seen = new Set()
    for (const m of matched) {
      if (!seen.has(m.file)) {
        seen.add(m.file)
        uniqueFiles.push(m.file)
      }
    }

    const result = await handleUploadImages(uniqueFiles)
    const fileToUrl = new Map()
    result.images.forEach((img, i) => fileToUrl.set(uniqueFiles[i], img.url))

    const replacements = matched.map((m) => ({
      ref: m.ref,
      url: fileToUrl.get(m.file)
    }))

    form.value.content = buildMarkdownWithImageUrls(prepared, replacements)

    let msg = `导入完成：成功 ${matched.length} 张`
    if (unmatched.length) msg += `，未匹配 ${unmatched.length} 张`
    if (conflicted.length) msg += `，冲突跳过 ${conflicted.length} 张`
    toast(msg, unmatched.length || conflicted.length ? 'warning' : 'success')

    closeImportModal()
  } catch (e) {
    const { done, total } = uploadProgress.value
    const uploaded = done > 0 ? `（已上传 ${done}/${total} 张，正文未改动）` : ''
    toast(`导入失败：${e.message || '未知错误'}${uploaded}`, 'error')
  } finally {
    loading.value = false
  }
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

// 保存草稿：仅 draft 状态使用，无强制校验
async function onSaveDraft() {
  if (loading.value || isTrash.value) return

  loading.value = true
  try {
    const postForm = {
      title: form.value.title.trim() || '未命名草稿',
      content: form.value.content,
      summary: form.value.summary.trim(),
      author: form.value.author.trim(),
      tagIds: [...form.value.tagIds],
      cover: form.value.cover?.trim() || null
    }

    let postId
    if (isEdit.value) {
      postId = Number(route.params.id)
      await updatePost(postId, postForm, 'draft')
    } else {
      postId = await ensureDraft()
      await updatePost(postId, postForm, 'draft')
    }
    toast('草稿已保存')
    originalData.value = snapshotForm()
    pushPostListWithStatus('draft')
  } catch (e) {
    toast(e.message || '保存失败', 'error')
  } finally {
    loading.value = false
  }
}

// 保存：published 状态使用，校验标题/正文，保存后保持 published
async function onSavePublished() {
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
    const postForm = {
      title: form.value.title.trim(),
      content: form.value.content,
      summary: form.value.summary.trim(),
      author: form.value.author.trim(),
      tagIds: [...form.value.tagIds],
      cover: form.value.cover?.trim() || null
    }
    const postId = isEdit.value ? Number(route.params.id) : await ensureDraft()
    await updatePost(postId, postForm, 'published')
    toast('保存成功')
    originalData.value = snapshotForm()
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
    const postForm = {
      title: form.value.title.trim(),
      content: form.value.content,
      summary: form.value.summary.trim(),
      author: form.value.author.trim(),
      tagIds: [...form.value.tagIds],
      cover: form.value.cover?.trim() || null
    }

    if (isEdit.value) {
      await updatePost(Number(route.params.id), postForm, 'published')
    } else {
      const postId = await ensureDraft()
      await updatePost(postId, postForm, 'published')
    }
    toast('发布成功')
    originalData.value = snapshotForm()
    pushPostListWithStatus('published')
  } catch (e) {
    toast(e.message || '发布失败', 'error')
  } finally {
    loading.value = false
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
    router.push({ path: '/admin/posts', query: { status: 'trash' } })
  } catch (e) {
    toast(e.message || '删除失败', 'error')
  } finally {
    loading.value = false
  }
}

function goBack() {
  pushPostListWithStatus(currentStatus.value)
}

onBeforeRouteLeave(async () => {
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
  fetchTags()
  fetchColumns()
  fetchPost()
})
</script>

<style scoped>
.post-edit-page {
  width: 100%;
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
