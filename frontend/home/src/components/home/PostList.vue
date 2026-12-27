<template>
  <section ref="panelEl" class="post-list">
    <!-- 筛选/搜索时才出现的状态条；默认干净到只剩文章卡 -->
    <div v-if="hasFilter" class="post-filter glass">
      <div class="post-filter__copy">
        <span class="post-filter__kicker">{{ headerKicker }}</span>
        <h2 class="post-filter__title">{{ sectionTitle }}</h2>
      </div>
      <div class="post-filter__actions">
        <span v-if="total !== null" class="post-filter__count">
          <strong>{{ total }}</strong><span>篇</span>
        </span>
        <button class="post-filter__clear" type="button" @click="onClear">
          <AppIcon icon="material-symbols:close" />
          <span>清除筛选</span>
        </button>
      </div>
    </div>

    <div v-if="loading" class="post-state glass">
      <Skeleton variant="row" :count="3" />
    </div>
    <div v-else-if="error" class="post-state glass">
      <ContentState
        kind="error"
        size="compact"
        retry-text="重新加载"
        @retry="fetchPosts"
      >
        {{ error }}
      </ContentState>
    </div>
    <div v-else-if="!posts.length" class="post-state glass">
      <ContentState
        kind="empty"
        size="compact"
        icon="material-symbols:description-outline"
      >
        {{ emptyText }}
      </ContentState>
    </div>

    <div v-else class="posts-stack" :class="{ 'is-grid': layoutMode === 'grid' }">
      <a
        v-for="(post, index) in posts"
        :key="post.id"
        class="post-card"
        :href="`/post/${post.id}`"
        data-reveal
        @click="markPostSplash(post)"
      >
        <div class="post-thumb" :class="{ 'is-empty': !post.cover }">
          <ProgressiveImage
            v-if="post.cover"
            class="post-thumb__media"
            :src="post.cover"
            :thumb="post.coverThumb"
            :alt="post.title"
            :loading="index === 0 ? 'eager' : 'lazy'"
            :fetchpriority="index === 0 ? 'high' : undefined"
          />
          <AppIcon v-else icon="material-symbols:article-outline" class="post-thumb__empty-icon" />
        </div>
        <div class="post-body">
          <div class="post-meta">
            <span>{{ formatDate(post.createdAt) }}</span>
            <template v-for="tag in visibleTags(post)" :key="tag.id">
              <span class="sep">/</span><span>{{ tag.name }}</span>
            </template>
            <template v-if="post.column">
              <span class="sep">/</span><span>{{ post.column.name }}</span>
            </template>
            <template v-if="post.viewCount">
              <span class="sep">/</span><span>{{ post.viewCount }} 次阅读</span>
            </template>
          </div>
          <h2 class="post-title">{{ post.title }}</h2>
          <p v-if="post.summary" class="post-excerpt">{{ post.summary }}</p>
        </div>
      </a>
    </div>

    <Pagination
      v-if="totalPages > 1"
      :page="page"
      :totalPages="totalPages"
      @update:page="onPageChange"
    />
  </section>
</template>
<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { formatDate } from '@/utils/date'
import { getPosts, POSTS_PAGE_SIZE as PAGE_SIZE } from '@/api/post'
import { markPostSplash } from '@/utils/postSplash'
import { createSilentSync, listFingerprint } from '@/utils/liveData'
import ContentState from '@/components/ui/ContentState.vue'
import Pagination from '@/components/ui/Pagination.vue'
import ProgressiveImage from '@/components/ui/ProgressiveImage.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const props = defineProps({
  tagId: {
    type: Number,
    default: null
  },
  layoutMode: {
    type: String,
    default: 'list'
  },
  // 构建期烘焙的首屏数据（blog.astro 注入），页面必定传入（取数失败传空对象）
  initialData: {
    type: Object
  }
})

const emit = defineEmits(['clear', 'loaded'])

const baked = props.initialData || {}
const posts = ref(baked.posts || [])
const total = ref(baked.total ?? 0)
const loading = ref(!posts.value.length)
const error = ref('')
const page = ref(1)
const totalPages = ref(baked.totalPages ?? 1)
const panelEl = ref(null)
let fetchToken = 0

const hasFilter = computed(() => props.tagId !== null)

// 卡片标签最多展示前 3 个，避免一行被标签塞满
function visibleTags(post) {
  const list = Array.isArray(post.tags) && post.tags.length
    ? post.tags
    : post.category ? [post.category] : []
  return list.slice(0, 3)
}

const headerKicker = computed(() => {
  if (props.tagId) return 'TAG / NOTES'
  return 'YULABU / JOURNAL'
})

const sectionTitle = computed(() => {
  if (props.tagId) return '标签文章'
  return '最新文章'
})

const emptyText = computed(() => {
  if (props.tagId) return '该标签暂无文章'
  return '暂无文章'
})

const silentSync = createSilentSync({
  baked: listFingerprint(baked.posts, baked.total),
  load: () => getPosts(1, PAGE_SIZE),
  key: (data) => listFingerprint(data.posts, data.total),
  apply: (data) => {
    if (hasFilter.value || page.value !== 1) return
    posts.value = data.posts
    total.value = data.total
    totalPages.value = Math.max(1, data.totalPages || 1)
  }
})

async function fetchPosts() {
  const token = ++fetchToken
  const target = page.value
  if (!posts.value.length) loading.value = true
  error.value = ''
  try {
    const data = await getPosts(target, PAGE_SIZE, props.tagId ?? undefined)
    if (token !== fetchToken) return
    const lastPage = Math.max(1, data.totalPages || 1)
    if (target > lastPage) {
      page.value = lastPage
      return
    }
    posts.value = data.posts
    total.value = data.total
    totalPages.value = lastPage
  } catch (e) {
    if (token !== fetchToken) return
    error.value = '文章列表加载失败，请稍后重试'
  } finally {
    if (token === fetchToken) {
      loading.value = false
      emit('loaded')
    }
  }
}

function onPageChange(next) {
  page.value = next
  scrollToList()
}

function scrollToList() {
  panelEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function onClear() {
  emit('clear')
}

onMounted(() => {
  if (posts.value.length) {
    emit('loaded')
    if (!hasFilter.value) silentSync()
  } else {
    fetchPosts()
  }
})

watch(page, fetchPosts)

watch(() => props.tagId, () => {
  if (page.value !== 1) page.value = 1
  else fetchPosts()
})
</script>
<style scoped>
.post-list {
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  scroll-margin-top: 96px;
}

/* ---------- 筛选状态条 ---------- */
.post-filter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  padding: 10px 14px;
}

.post-filter__copy {
  min-width: 0;
}

.post-filter__kicker {
  display: block;
  margin-bottom: 3px;
  color: var(--color-muted);
  font-family: var(--font-ui);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
}

.post-filter__title {
  margin: 0;
  overflow: hidden;
  color: var(--color-heading);
  font-family: var(--font-kai);
  font-size: 16px;
  font-weight: 700;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.post-filter__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.post-filter__count {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  color: var(--color-muted);
  font-family: var(--font-ui);
  font-size: 11px;
}

.post-filter__count strong {
  color: var(--color-heading);
  font-size: 15px;
}

.post-filter__clear {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 9px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.18);
  border-radius: var(--radius-control);
  background: rgba(var(--color-primary-rgb), 0.08);
  color: var(--color-text);
  font-size: 11px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.post-filter__clear:hover {
  background: rgba(var(--color-primary-rgb), 0.17);
  color: var(--color-heading);
}

.post-filter__clear :deep(svg) {
  font-size: 14px;
}

/* ---------- 状态卡 ---------- */
.post-state {
  padding: 20px 18px;
  margin-bottom: 12px;
}

/* ---------- 文章卡：列表态（默认）与 2 列网格态 ---------- */
.posts-stack {
  display: flex;
  flex-direction: column;
  animation: posts-switch-in 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes posts-switch-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

.posts-stack.is-grid,
:global(html[data-blog-layout='grid'] .post-list .posts-stack) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.posts-stack.is-grid .post-card,
:global(html[data-blog-layout='grid'] .post-list .posts-stack .post-card) {
  flex-direction: column;
  gap: 10px;
  margin-bottom: 0;
  padding: 10px;
}

.posts-stack.is-grid .post-thumb,
:global(html[data-blog-layout='grid'] .post-list .posts-stack .post-thumb) {
  flex: none;
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
}

.posts-stack.is-grid .post-body,
:global(html[data-blog-layout='grid'] .post-list .posts-stack .post-body) {
  padding: 0 2px 4px;
}

.posts-stack.is-grid .post-title,
:global(html[data-blog-layout='grid'] .post-list .posts-stack .post-title) {
  font-size: 18px;
  white-space: normal;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

@media (max-width: 640px) {
  .posts-stack.is-grid,
  :global(html[data-blog-layout='grid'] .post-list .posts-stack) {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
}

.post-card {
  display: flex;
  gap: 16px;
  margin-bottom: 12px;
  padding: 12px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  color: inherit;
  text-decoration: none;
  transition: transform 0.3s var(--ease-standard), box-shadow 0.3s ease, background 0.3s ease;
}

.post-card:hover {
  transform: translateY(-2px);
  background: var(--glass-bg-strong);
  box-shadow: var(--glass-shadow-hover);
}

.post-card:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.post-thumb {
  position: relative;
  flex: 0 0 176px;
  width: 176px;
  height: 112px;
  overflow: hidden;
  border-radius: var(--radius-media);
  background: rgba(var(--color-primary-rgb), 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
}

.post-thumb__media {
  transition: transform 0.6s var(--ease-standard);
}

.post-card:hover .post-thumb__media {
  transform: scale(1.06);
}

.post-thumb__empty-icon {
  font-size: 34px;
  color: rgba(var(--color-primary-rgb), 0.48);
}

.post-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 2px 2px 2px 0;
}

.post-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  color: var(--color-muted);
  font-family: var(--font-ui);
  font-size: 11px;
}

.post-meta .sep {
  opacity: 0.65;
}

.post-title {
  margin: 5px 0 5px;
  overflow: hidden;
  color: var(--color-heading);
  font-family: var(--font-kai);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: 0.01em;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.2s ease;
}

.post-card:hover .post-title {
  color: var(--color-primary-hover);
}

.post-excerpt {
  margin: 0;
  overflow: hidden;
  color: var(--color-text);
  font-family: var(--font-ui);
  font-size: 13px;
  line-height: 1.72;
  opacity: 0.94;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

@media (max-width: 768px) {
  .post-card {
    gap: 12px;
    padding: 10px;
  }

  .post-thumb {
    flex-basis: 112px;
    width: 112px;
    height: 86px;
  }

  .post-meta {
    font-size: 10.5px;
    gap: 1px 6px;
  }

  .post-title {
    font-size: 16.5px;
    margin: 4px 0;
  }

  .post-excerpt {
    font-size: 12px;
    line-height: 1.65;
    -webkit-line-clamp: 2;
  }
}

@media (prefers-reduced-motion: reduce) {
  .posts-stack {
    animation: none;
  }

  .post-card,
  .post-thumb__media,
  .post-title {
    transition: none;
  }

  .post-card:hover {
    transform: none;
  }

  .post-card:hover .post-thumb__media {
    transform: none;
  }
}
</style>
