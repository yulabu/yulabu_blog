<template>
  <div class="friend-link-list-page">
    <AdminPageCard
      title="友链管理"
      :loading="loading"
      :error="error"
      :empty="!loading && links.length === 0"
      empty-text="暂无友链"
      @retry="refresh"
    >
      <template #search>
        <AdminSearchBar placeholder="搜索友链..." @search="onSearch" />
      </template>
      <template #actions>
        <AdminButton variant="primary" @click="openModal()">新建友链</AdminButton>
      </template>

      <AdminDataTable :columns="columns" :data="links">
        <template #cell-name="{ row }">
          <AdminDataTableCellTitle :title="row.name" :truncate="false" />
        </template>
        <template #cell-url="{ row }">
          <AdminDataTableCellText muted>{{ row.url }}</AdminDataTableCellText>
        </template>
        <template #cell-avatar="{ row }">
          <img
            v-if="row.avatar && !imgFailed.has(row.avatar)"
            :src="row.avatar"
            :alt="row.name"
            class="avatar-thumb"
            @error="imgFailed.add(row.avatar)"
          />
          <span v-else class="preview-empty">{{ row.avatar ? '加载失败' : '未设置' }}</span>
        </template>
        <template #cell-preview_image="{ row }">
          <img
            v-if="row.preview_image && !imgFailed.has(row.preview_image)"
            :src="row.preview_image"
            :alt="row.name"
            class="preview-thumb"
            @error="imgFailed.add(row.preview_image)"
          />
          <span v-else class="preview-empty">{{ row.preview_image ? '加载失败' : '未设置' }}</span>
        </template>
        <template #cell-status="{ row }">
          <AdminStatusBadge :type="row.status" />
        </template>
        <template #cell-actions="{ row }">
          <AdminDataTableCellActions>
            <AdminButton variant="text" @click="openModal(row)">编辑</AdminButton>
            <AdminButton variant="text" :disabled="fetchingIds.size > 0" @click="onFetchPreview(row.id)">
              {{ fetchingIds.has(row.id) ? '抓取中...' : '抓图' }}
            </AdminButton>
            <AdminButton variant="danger" :loading="deleteLoading" @click="onDelete(row.id)">删除</AdminButton>
          </AdminDataTableCellActions>
        </template>
      </AdminDataTable>
    </AdminPageCard>

    <AdminModal
      v-model:visible="modalVisible"
      :title="editingLink ? '编辑友链' : '新建友链'"
      confirm-text="确定"
      @confirm="onSave"
    >
      <AdminFormField label="名称" required>
        <AdminFormInput
          ref="nameInputRef"
          v-model="form.name"
          placeholder="请输入友链名称"
          @keyup.enter="onSave"
        />
      </AdminFormField>

      <AdminFormField label="链接" required>
        <AdminFormInput
          v-model="form.url"
          placeholder="请输入链接地址"
        />
      </AdminFormField>

      <AdminFormField label="头像" hint="圆形头像外链 URL，可手填或用「抓图」自动获取">
        <AdminFormInput
          v-model="form.avatar"
          placeholder="https://..."
        />
      </AdminFormField>

      <AdminFormField label="背景图" hint="卡片封面外链 URL，「抓图」会覆盖此字段">
        <AdminFormInput
          v-model="form.preview_image"
          placeholder="https://..."
        />
      </AdminFormField>

      <AdminFormField label="简介" hint="不超过128字，可选">
        <AdminFormInput
          v-model="form.description"
          type="textarea"
          :rows="3"
          placeholder="请输入简介"
        />
      </AdminFormField>

      <AdminFormField label="排序" hint="数值越小越靠前">
        <AdminFormInput
          v-model.number="form.sort_order"
          type="number"
          placeholder="0"
        />
      </AdminFormField>

      <AdminFormField label="状态">
        <AdminFormSelect
          v-model="form.status"
          :options="statusOptions"
        />
      </AdminFormField>
    </AdminModal>
  </div>
</template>

<script setup>
import { ref, computed, nextTick } from 'vue'
import { useMessageBox } from '@/composables/useMessageBox'
import { useAdminList } from '@/composables/useAdminList'
import { useConfirmDelete } from '@/composables/useConfirmDelete'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { getAdminFriendLinks, createFriendLink, updateFriendLink, deleteFriendLink, fetchFriendLinkPreview } from '@/api/friendLink'
import AdminPageCard from '@/components/admin/AdminPageCard.vue'
import AdminSearchBar from '@/components/admin/AdminSearchBar.vue'
import AdminDataTable from '@/components/admin/AdminDataTable.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import AdminStatusBadge from '@/components/admin/AdminStatusBadge.vue'
import AdminDataTableCellTitle from '@/components/admin/data-table/AdminDataTableCellTitle.vue'
import AdminDataTableCellActions from '@/components/admin/data-table/AdminDataTableCellActions.vue'
import AdminDataTableCellText from '@/components/admin/data-table/AdminDataTableCellText.vue'
import AdminFormField from '@/components/admin/forms/AdminFormField.vue'
import AdminFormInput from '@/components/admin/forms/AdminFormInput.vue'
import AdminFormSelect from '@/components/admin/forms/AdminFormSelect.vue'

const { toast } = useMessageBox()
const searchQuery = ref('')

function onSearch(query) {
  searchQuery.value = query
}

const { items: allLinks, loading, error, refresh } = useAdminList(getAdminFriendLinks, {
  paginated: false,
  errorMessage: '获取友链列表失败'
})

const links = computed(() => {
  if (!searchQuery.value) return allLinks.value
  const q = searchQuery.value.toLowerCase()
  return allLinks.value.filter(l => l.name.toLowerCase().includes(q) || l.url.toLowerCase().includes(q))
})

const columns = [
  { key: 'name', label: '名称' },
  { key: 'url', label: '链接' },
  { key: 'avatar', label: '头像' },
  { key: 'preview_image', label: '背景图' },
  { key: 'sort_order', label: '排序', class: 'text-center' },
  { key: 'status', label: '状态', class: 'text-center' },
  { key: 'actions', label: '操作', class: 'text-center' }
]

// 外链图加载失败的 URL（展示兜底文案，避免列表出现破图图标；按 URL 追踪，重新抓图后自动重试）
const imgFailed = ref(new Set())

const modalVisible = ref(false)
const editingLink = ref(null)
const form = ref({
  name: '',
  url: '',
  avatar: '',
  preview_image: '',
  description: '',
  sort_order: 0,
  status: 'show'
})
const nameInputRef = ref(null)

const statusOptions = [
  { value: 'show', label: '显示' },
  { value: 'hide', label: '隐藏' }
]

function openModal(link = null) {
  editingLink.value = link
  if (link) {
    form.value = {
      name: link.name,
      url: link.url,
      avatar: link.avatar || '',
      preview_image: link.preview_image || '',
      description: link.description || '',
      sort_order: link.sort_order,
      status: link.status
    }
  } else {
    form.value = { name: '', url: '', avatar: '', preview_image: '', description: '', sort_order: 0, status: 'show' }
  }
  modalVisible.value = true
  nextTick(() => {
    nameInputRef.value?.focus()
  })
}

function closeModal() {
  modalVisible.value = false
  editingLink.value = null
}

async function onSave() {
  const name = form.value.name.trim()
  const url = form.value.url.trim()

  if (!name) {
    toast('友链名称不能为空', 'error')
    return
  }
  if (!url) {
    toast('链接地址不能为空', 'error')
    return
  }

  try {
    const payload = {
      name,
      url,
      // 空值必须显式传 null：undefined 会被 JSON 序列化丢弃，导致填过的字段清不掉
      avatar: form.value.avatar.trim() || null,
      preview_image: form.value.preview_image.trim() || null,
      description: form.value.description.trim() || null,
      sort_order: form.value.sort_order,
      status: form.value.status
    }

    if (editingLink.value) {
      await updateFriendLink(editingLink.value.id, payload)
    } else {
      await createFriendLink(payload)
    }

    toast(editingLink.value ? '保存成功' : '创建成功')
    closeModal()
    refresh()
  } catch (e) {
    toast(e.message || '保存失败', 'error')
  }
}

const { confirmDelete: onDelete, loading: deleteLoading } = useConfirmDelete(deleteFriendLink, {
  message: '确定要删除这个友链吗？',
  successMessage: '删除成功',
  onSuccess: refresh
})

// 逐行抓图 loading：正在抓取的行显示「抓取中...」，其余行按钮置灰
// （useAsyncAction 单实例有并发守卫，置灰防"点了静默没反应"与重复提交）
const fetchingIds = ref(new Set())

const { run: runFetchPreview } = useAsyncAction(fetchFriendLinkPreview, {
  successMessage: (result) => result.message,
  onSuccess: refresh
})

async function onFetchPreview(id) {
  if (fetchingIds.value.has(id)) return
  fetchingIds.value.add(id)
  try {
    await runFetchPreview(id)
  } finally {
    fetchingIds.value.delete(id)
  }
}
</script>

<style scoped>
.friend-link-list-page {
  width: 100%;
}

.avatar-thumb {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-pill);
  object-fit: cover;
  display: block;
}

.preview-thumb {
  width: 88px;
  height: 52px;
  object-fit: cover;
  border-radius: var(--radius-control);
  border: 1px solid var(--color-border);
  display: block;
}

.preview-empty {
  font-size: 12px;
  color: var(--color-muted);
}
</style>
