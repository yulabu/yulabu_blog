<template>
  <div class="dashboard-page">
    <section class="top-section">
      <DashboardWelcomeCard :admin-name="adminName" />

      <div class="stats-grid-compact">
        <button type="button" class="stat-card" @click="router.push('/admin/posts')">
          <div class="stat-icon">
            <AppIcon icon="material-symbols:today-outline" />
          </div>
          <div class="stat-info">
            <div class="stat-label">今日新增</div>
            <div class="stat-value">{{ stats.todayCount }}</div>
          </div>
        </button>

        <button type="button" class="stat-card" @click="router.push('/admin/posts')">
          <div class="stat-icon">
            <AppIcon icon="material-symbols:article-outline" />
          </div>
          <div class="stat-info">
            <div class="stat-label">文章总数</div>
            <div class="stat-value">{{ stats.totalCount }}</div>
          </div>
        </button>

        <button type="button" class="stat-card" @click="router.push('/admin/posts?status=published')">
          <div class="stat-icon">
            <AppIcon icon="material-symbols:check-circle-outline" />
          </div>
          <div class="stat-info">
            <div class="stat-label">已发布</div>
            <div class="stat-value">{{ stats.publishedCount }}</div>
          </div>
        </button>

        <button type="button" class="stat-card" @click="router.push('/admin/posts?status=trash')">
          <div class="stat-icon">
            <AppIcon icon="material-symbols:delete-outline" />
          </div>
          <div class="stat-info">
            <div class="stat-label">回收站</div>
            <div class="stat-value">{{ stats.trashCount }}</div>
          </div>
        </button>
      </div>
    </section>

    <section class="charts-section">
      <DashboardTrendChart v-model:range="chartRange" :data="chartData" />
      <DashboardTagPieChart :data="chartData" />
    </section>

    <section class="main-grid">
      <div class="card recent-posts">
        <div class="card-header">
          <h2 class="card-title">
            <AppIcon icon="material-symbols:schedule-outline" class="title-icon" />
            最近文章
          </h2>
          <AdminButton variant="text" @click="router.push('/admin/posts')">查看全部</AdminButton>
        </div>

        <div v-if="loading" class="loading">加载中...</div>

        <ul v-else-if="recentPosts.length" class="post-list">
          <li
            v-for="post in recentPosts"
            :key="post.id"
            class="post-item"
          >
            <button
              type="button"
              class="post-item-btn"
              @click="router.push(`/admin/posts/${post.id}/edit`)"
            >
              <div class="post-main">
                <span class="post-title">{{ post.title }}</span>
                <span v-if="post.tags?.length || post.category" class="post-category">{{ tagNames(post) }}</span>
              </div>
              <span class="post-date">{{ formatDate(post.createdAt) }}</span>
            </button>
          </li>
        </ul>

        <div v-else class="empty">暂无最近文章</div>
      </div>

      <aside class="right-column">
        <div class="card quick-actions">
          <h2 class="card-title">快捷操作</h2>
          <div class="action-buttons">
            <button type="button" class="action-btn" @click="router.push('/admin/posts/new')">
              <AppIcon icon="material-symbols:edit-square-outline" class="action-icon" />
              <span>新建文章</span>
            </button>
            <button type="button" class="action-btn" @click="router.push('/admin/diaries/new')">
              <AppIcon icon="material-symbols:edit-note" class="action-icon" />
              <span>写日记</span>
            </button>
            <button type="button" class="action-btn" @click="router.push('/admin/images')">
              <AppIcon icon="material-symbols:image-outline" class="action-icon" />
              <span>图片管理</span>
            </button>
            <button v-if="canManageUsers" type="button" class="action-btn" @click="router.push('/admin/users')">
              <AppIcon icon="material-symbols:shield-person-outline" class="action-icon" />
              <span>用户权限</span>
            </button>
          </div>
        </div>
      </aside>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/common/AppIcon.vue'
import { useAuthStore } from '@/stores/auth'
import { useMessageBox } from '@/composables/useMessageBox'
import { getDashboard, getDashboardCharts } from '@/api/admin'
import { formatDate } from '@/utils/date'
import DashboardWelcomeCard from '@/components/admin/DashboardWelcomeCard.vue'
import DashboardTrendChart from '@/components/admin/DashboardTrendChart.vue'
import DashboardTagPieChart from '@/components/admin/DashboardTagPieChart.vue'
import AdminButton from '@/components/admin/AdminButton.vue'

const router = useRouter()
const authStore = useAuthStore()
const { toast } = useMessageBox()

const adminName = computed(() => authStore.admin?.name || '管理员')
const canManageUsers = computed(() => !router.resolve('/admin/users').meta.requiresSuper || authStore.isSuper)

function tagNames(post) {
  const list = post.tags?.length ? post.tags : post.category ? [post.category] : []
  return list.map((tag) => tag.name).join(' / ')
}
const loading = ref(false)
const stats = ref({
  todayCount: 0,
  totalCount: 0,
  publishedCount: 0,
  trashCount: 0
})
const recentPosts = ref([])

const chartRange = ref('7days')
const chartData = ref({
  postsByDate: [],
  visitsByDate: [],
  tagsDistribution: []
})

async function fetchDashboard() {
  loading.value = true
  try {
    const data = await getDashboard()
    stats.value = {
      todayCount: data.todayCount || 0,
      totalCount: data.totalCount || 0,
      publishedCount: data.publishedCount || 0,
      trashCount: data.trashCount || 0
    }
    recentPosts.value = data.recentPosts || []
  } catch (e) {
    toast('获取工作台数据失败', 'error')
  } finally {
    loading.value = false
  }
}

async function fetchCharts() {
  try {
    chartData.value = await getDashboardCharts(chartRange.value)
  } catch (e) {
    toast('获取图表数据失败', 'error')
  }
}

watch(chartRange, fetchCharts)

onMounted(() => {
  fetchDashboard()
  fetchCharts()
})

</script>

<style scoped>
.dashboard-page {
  width: 100%;
}

.top-section {
  display: grid;
  grid-template-columns: 2fr 3fr;
  gap: 20px;
  margin-bottom: 24px;
  align-items: stretch;
}

.stats-grid-compact {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(2, 1fr);
  gap: 16px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 16px;
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-card);
  border: 1px solid var(--color-border);
  background: var(--bg-card);
  text-align: left;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-overlay);
  border-color: var(--color-border-strong);
}

.stat-card:focus-visible {
  box-shadow: var(--focus-ring);
}

.stat-icon {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-card);
  background: var(--color-primary-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  color: var(--color-primary);
}

.stat-label {
  font-size: 13px;
  color: var(--color-muted);
  margin-bottom: 4px;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: var(--color-heading);
}

.charts-section {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 20px;
  margin-bottom: 24px;
  align-items: stretch;
}

.main-grid {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 20px;
  align-items: start;
}

.card {
  padding: 24px;
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-card);
  border: 1px solid var(--color-border);
  background: var(--bg-card);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 600;
  color: var(--color-heading);
  margin: 0;
}

.title-icon {
  font-size: 22px;
}

.loading,
.empty {
  padding: 40px 0;
  text-align: center;
  color: var(--color-muted);
  font-size: 14px;
}

.post-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.post-item {
  border-bottom: 1px dashed var(--border-divider);
}

.post-item:last-child {
  border-bottom: none;
}

.post-item-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 14px 4px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.post-item-btn:hover .post-title {
  color: var(--color-primary);
}

.post-item-btn:focus-visible {
  box-shadow: var(--focus-ring);
}

.post-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  overflow: hidden;
}

.post-title {
  font-size: 14px;
  color: var(--color-heading);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.2s ease;
}

.post-category {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: var(--radius-tag);
  background: rgba(var(--color-primary-rgb), 0.85);
  color: var(--color-on-primary);
  font-size: 12px;
}

.post-date {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--color-muted);
}

.right-column {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.quick-actions .action-buttons {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--space-3);
  margin-top: var(--space-4);
}

.action-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-4) var(--space-3);
  border: 1px solid transparent;
  border-radius: var(--radius-button);
  background: var(--color-primary-soft);
  color: var(--color-heading);
  font-size: var(--font-size-sm);
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.action-btn:last-child:nth-child(odd) {
  grid-column: 1 / -1;
}

.action-btn:hover {
  background: var(--color-primary-soft-strong);
  border-color: var(--color-border-strong);
  color: var(--color-primary);
}

.action-btn:focus-visible {
  box-shadow: var(--focus-ring);
}

.action-icon {
  font-size: 22px;
  color: var(--color-primary);
}

.action-btn span {
  font-size: var(--font-size-sm);
}

@media (max-width: 1100px) {
  .charts-section {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 960px) {
  .top-section {
    grid-template-columns: 1fr;
  }

  .main-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 480px) {
  .stats-grid-compact {
    grid-template-columns: 1fr;
    grid-template-rows: auto;
  }
}
</style>
