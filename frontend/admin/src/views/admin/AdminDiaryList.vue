<template>
  <div class="diary-list-page">
    <AdminPageCard
      title="日记管理"
      subtitle="管理你的日记"
      :loading="loading"
      :error="error"
      :empty="!loading && diaries.length === 0"
      empty-text="暂无日记"
      @retry="refresh"
    >
      <template #actions>
        <AdminButton variant="primary" @click="goNew">写日记</AdminButton>
      </template>

      <div class="diary-grid">
        <div v-for="diary in diaries" :key="diary.id" class="diary-card">
          <div class="card-cover" :class="{ 'is-failed': coverFailed.has(diary.id) || !firstImage(diary) }">
            <img
              v-if="firstImage(diary) && !coverFailed.has(diary.id)"
              :src="firstImage(diary)"
              :alt="diaryTitle(diary)"
              loading="lazy"
              @error="onCoverError(diary.id)"
            />
            <span v-else class="cover-empty">
              <AppIcon icon="material-symbols:image-outline" class="cover-empty-icon" />
              <span>暂无图片</span>
            </span>
          </div>

          <div class="card-body">
            <span class="card-title" :title="diaryTitle(diary)">{{ diaryTitle(diary) }}</span>
            <p v-if="diaryBody(diary)" class="card-excerpt">{{ diaryBody(diary) }}</p>
            <div class="card-bottom">
              <span class="card-date">
                <AppIcon icon="material-symbols:schedule-outline" class="meta-icon" />
                <span>{{ formatDate(diary.created_at) }}</span>
              </span>
              <div class="card-actions">
                <AdminButton variant="text" @click="goEdit(diary.id)">编辑</AdminButton>
                <AdminButton variant="danger" :loading="deleteLoading" @click="onDelete(diary.id)">删除</AdminButton>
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
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessageBox } from '@/composables/useMessageBox'
import { useConfirmDelete } from '@/composables/useConfirmDelete'
import { useAdminList } from '@/composables/useAdminList'
import { getDiaries, deleteDiary } from '@/api/diary'
import { formatDate } from '@/utils/date'
import AdminPageCard from '@/components/admin/AdminPageCard.vue'
import AdminButton from '@/components/admin/AdminButton.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import Pagination from '@/components/common/Pagination.vue'

const router = useRouter()
const { toast } = useMessageBox()

const { items: diaries, loading, page, totalPages, error, refresh } = useAdminList(
  (pageNum, pageSize) => getDiaries(pageNum, pageSize),
  {
    errorMessage: '获取日记列表失败',
    extractList: data => data.diaries,
    extractTotalPages: data => data.totalPages || 1
  }
)

function diaryTitle(diary) {
  const firstLine = diary.content.split('\n')[0].trim()
  return firstLine.slice(0, 30)
}

function diaryBody(diary) {
  const rest = diary.content.split('\n').slice(1).join('\n').trim()
  return rest
}

// 封面加载失败记录（失败态与无封面一致：灰底"暂无图片"）
const coverFailed = ref(new Set())

function onCoverError(id) {
  coverFailed.value = new Set(coverFailed.value).add(id)
}

function firstImage(diary) {
  return diary.images && diary.images.length ? diary.images[0] : ''
}

function goNew() {
  router.push('/admin/diaries/new')
}

function goEdit(id) {
  router.push(`/admin/diaries/${id}/edit`)
}

const { confirmDelete: onDelete, loading: deleteLoading } = useConfirmDelete(deleteDiary, {
  message: '确定要删除这条日记吗？',
  successMessage: '删除成功',
  onSuccess: refresh
})
</script>

<style scoped>
.diary-list-page {
  width: 100%;
}

.diary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 14px;
  padding: 8px 0 16px;
}

.diary-card {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  overflow: hidden;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.diary-card:hover {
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
  padding: 10px 12px 12px;
}

.card-title {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-heading);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-bottom: 4px;
}

.card-excerpt {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--color-muted);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.card-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.card-date {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: 12px;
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
  gap: 2px;
}
</style>
