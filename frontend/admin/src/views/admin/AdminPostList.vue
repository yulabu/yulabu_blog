<template>
  <div class="post-list-page">
    <AdminPageCard
      title="文章管理"
      subtitle="管理全部文章（已发布 / 草稿 / 回收站）"
      :loading="loading"
      :error="error"
      :empty="!loading && !error && posts.length === 0"
      :empty-text="emptyText"
      @retry="refresh"
    >
      <template #search>
        <AdminSearchBar v-model="searchQuery" placeholder="搜索标题、摘要或正文…" @search="onSearch" />
      </template>
      <template #actions>
        <div class="filter-tabs">
          <button
            v-for="tab in tabs"
            :key="tab.value"
            class="tab-btn"
            :class="{ active: activeTab === tab.value }"
            @click="onTabChange(tab.value)"
          >
            {{ tab.label }}
          </button>
        </div>
        <AdminButton variant="primary" @click="goNew">新增文章</AdminButton>
      </template>

      <div class="card-grid">
        <div v-for="post in posts" :key="post.id" class="post-card">
          <div class="card-cover" :class="{ 'is-failed': coverFailed.has(post.id) || !post.cover }">
            <img
              v-if="post.cover && !coverFailed.has(post.id)"
              :src="post.cover"
              :alt="post.title"
              loading="lazy"
              @error="onCoverError(post.id)"
            />
            <div v-else class="cover-empty">
              <AppIcon icon="material-symbols:image-outline" class="cover-empty-icon" />
              <span>暂无封面</span>
            </div>
          </div>

          <div class="card-body">
            <div class="card-header-row">
              <span class="card-title" :title="post.title">{{ post.title }}</span>
              <AdminStatusBadge :type="post.status" />
            </div>
            <div class="card-bottom">
              <span class="card-date">
                <AppIcon icon="material-symbols:schedule-outline" class="meta-icon" />
                {{ formatDate(post.createdAt) }}
              </span>
              <div class="card-actions">
                <AdminButton variant="text" @click="goEdit(post.id)">编辑</AdminButton>
                <template v-if="post.status === 'trash'">
                  <AdminButton variant="text" :loading="restoreLoading" @click="onRestore(post.id)">恢复</AdminButton>
                  <AdminButton variant="danger" :loading="forceDeleteLoading" @click="onForceDelete(post.id)">彻底删除</AdminButton>
                </template>
                <AdminButton v-else variant="danger" :loading="deleteLoading" @click="onDelete(post.id)">删除</AdminButton>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Pagination v-if="!loading && totalPages > 1" v-model:page="page" :totalPages="totalPages" />
    </AdminPageCard>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAdminList } from '@/composables/useAdminList'
import { useConfirmDelete } from '@/composables/useConfirmDelete'
import { useMessageBox } from '@/composables/useMessageBox'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { getAdminPosts, deletePost, restorePost, forceDeletePost } from '@/api/post'
import { formatDate } from '@/utils/date'
import AdminPageCard from '@/components/admin/AdminPageCard.vue'
import AdminSearchBar from '@/components/admin/AdminSearchBar.vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import AdminStatusBadge from '@/components/admin/AdminStatusBadge.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import Pagination from '@/components/common/Pagination.vue'

const router = useRouter()
const route = useRoute()
const { confirm } = useMessageBox()
const searchQuery = ref(route.query.q ? String(route.query.q) : '')
const activeSearch = ref(searchQuery.value.trim())

const tabs = [
  { label: '全部', value: '' },
  { label: '已发布', value: 'published' },
  { label: '草稿', value: 'draft' },
  { label: '回收站', value: 'trash' }
]
const activeTab = ref(route.query.status ? String(route.query.status) : '')

const emptyText = computed(() => {
  if (activeSearch.value) return '没有找到匹配的文章'
  if (activeTab.value) return '当前筛选下暂无文章'
  return '暂无文章'
})

const { items: posts, loading, error, page, totalPages, fetch, refresh } = useAdminList(
  (pageNum, pageSize) => getAdminPosts(pageNum, pageSize, activeTab.value || undefined, activeSearch.value),
  {
    errorMessage: '获取文章列表失败',
    extractList: data => data.posts,
    extractTotalPages: data => data.totalPages || 1
  }
)

// 封面加载失败记录（失败态与无封面一致：灰底"暂无封面"）
const coverFailed = ref(new Set())

function onCoverError(id) {
  coverFailed.value = new Set(coverFailed.value).add(id)
}

function onTabChange(value) {
  activeTab.value = value
  activeSearch.value = searchQuery.value.trim()
  page.value = 1
  coverFailed.value = new Set()
  router.replace({
    query: {
      ...route.query,
      status: value || undefined,
      q: activeSearch.value || undefined
    }
  })
  fetch()
}

watch(
  () => route.query.status,
  (val) => {
    const next = val ? String(val) : ''
    if (next !== activeTab.value) {
      activeTab.value = next
      page.value = 1
      coverFailed.value = new Set()
      fetch()
    }
  }
)

watch(
  () => route.query.q,
  (val) => {
    const next = val ? String(val).trim() : ''
    if (next !== activeSearch.value) {
      activeSearch.value = next
      searchQuery.value = next
      page.value = 1
      coverFailed.value = new Set()
      fetch()
    }
  }
)

function onSearch(q) {
  const next = (q || '').trim()
  activeSearch.value = next
  page.value = 1
  coverFailed.value = new Set()
  const currentQueryQ = route.query.q ? String(route.query.q) : ''
  if (next !== currentQueryQ) {
    router.replace({ query: { ...route.query, q: next || undefined } })
  }
  fetch()
}

function goNew() {
  router.push('/admin/posts/new')
}

function goEdit(id) {
  const query = {}
  if (activeTab.value) query.fromStatus = activeTab.value
  if (activeSearch.value) query.fromQ = activeSearch.value
  router.push({ path: `/admin/posts/${id}/edit`, query })
}

const { confirmDelete: onDelete, loading: deleteLoading } = useConfirmDelete(deletePost, {
  message: '确定要删除这篇文章吗？删除后可在回收站恢复。',
  successMessage: '删除成功',
  onSuccess: refresh
})

const { run: doRestore, loading: restoreLoading } = useAsyncAction(restorePost, {
  successMessage: '已恢复至草稿',
  onSuccess: refresh
})

async function onRestore(id) {
  const ok = await confirm('恢复确认', '确定要恢复这篇文章吗？恢复后将变为草稿，可继续编辑后发布。')
  if (!ok) return
  doRestore(id)
}

const { confirmDelete: onForceDelete, loading: forceDeleteLoading } = useConfirmDelete(forceDeletePost, {
  title: '彻底删除确认',
  message: '彻底删除后无法恢复，确定要删除这篇文章吗？',
  successMessage: '已彻底删除',
  onSuccess: refresh
})
</script>

<style scoped>
.post-list-page {
  width: 100%;
}

.filter-tabs {
  display: flex;
  flex-wrap: wrap;
  max-width: 100%;
  gap: 4px;
  background: var(--bg-page);
  border-radius: var(--radius-control);
  padding: 4px;
}

.tab-btn {
  border: none;
  background: transparent;
  padding: 6px 14px;
  border-radius: var(--radius-control);
  font-size: 13px;
  color: var(--color-muted);
  cursor: pointer;
  transition: all 0.2s ease;
}

.tab-btn:hover {
  color: var(--color-heading);
}

.tab-btn.active {
  background: var(--bg-card);
  color: var(--color-heading);
  box-shadow: var(--shadow-xs);
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
  padding: 8px 0 16px;
}

.post-card {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  overflow: hidden;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.post-card:hover {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-card);
}

.card-cover {
  width: 100%;
  aspect-ratio: 16 / 9;
  background: var(--bg-page);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-muted);
  font-size: 13px;
}

.card-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  color: var(--color-muted);
  font-size: var(--font-size-xs);
}

.cover-empty-icon {
  font-size: 28px;
  opacity: 0.45;
}

.card-body {
  padding: 12px 14px;
}

.card-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.card-title {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-heading);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-bottom {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.card-date {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-muted);
  white-space: nowrap;
}

.meta-icon {
  font-size: var(--font-size-base);
  flex-shrink: 0;
}

.card-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--space-1);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}
</style>
