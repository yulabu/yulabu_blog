<template>
  <main class="archive-main">
    <GlassPanel class="archive-card">
      <Skeleton v-if="loading" variant="row" :count="4" />

      <ContentState
        v-else-if="error"
        kind="error"
        size="panel"
        retry-text="重新加载"
        @retry="fetchArchive"
      >
        {{ error }}
      </ContentState>

      <ContentState v-else-if="archives.length === 0" kind="empty" size="panel">
        暂无文章
      </ContentState>

      <template v-else>
        <!-- 概览：写了多少、跨了几个月、被读了多少次 -->
        <dl class="archive-stats">
          <div class="archive-stat">
            <dt>文章</dt>
            <dd><b>{{ totalPosts }}</b> 篇</dd>
          </div>
          <div class="archive-stat">
            <dt>落笔月份</dt>
            <dd><b>{{ totalMonths }}</b> 个月</dd>
          </div>
          <div class="archive-stat">
            <dt>累计阅读</dt>
            <dd><b>{{ formatViewCount(totalViews) }}</b> 次</dd>
          </div>
        </dl>

        <!-- 标签筛选：只在有两个以上标签时出现 -->
        <div v-if="tagFilters.length > 1" class="archive-filter" role="group" aria-label="按标签筛选">
          <button
            class="filter-pill"
            :class="{ 'is-active': activeTag === null }"
            type="button"
            :aria-pressed="activeTag === null"
            @click="activeTag = null"
          >
            全部
          </button>
          <button
            v-for="tag in tagFilters"
            :key="tag.name"
            class="filter-pill"
            :class="{ 'is-active': activeTag === tag.name }"
            type="button"
            :aria-pressed="activeTag === tag.name"
            @click="activeTag = activeTag === tag.name ? null : tag.name"
          >
            {{ tag.name }}
            <span class="filter-pill__count">{{ tag.count }}</span>
          </button>
        </div>

        <div class="year-list">
          <section v-for="year in visibleArchives" :key="year.year" class="year-section">
            <h2 class="year-heading">
              <button
                class="year-toggle"
                type="button"
                :aria-expanded="!!expandedYears[year.year]"
                :aria-controls="`year-content-${year.year}`"
                @click="toggleYear(year.year)"
              >
                <span class="year-number">{{ year.year }}</span>
                <span class="year-meta">{{ year.count }} 篇</span>
                <span class="year-rule" aria-hidden="true"></span>
                <span class="year-chevron" :class="{ 'is-open': expandedYears[year.year] }">
                  <AppIcon icon="material-symbols:chevron-right" />
                </span>
              </button>
            </h2>

            <!-- 时间轴：日期列 | 轴线与节点 | 正文。轴线由每行的节点列各画一段拼成 -->
            <div
              v-show="expandedYears[year.year]"
              :id="`year-content-${year.year}`"
              class="year-content"
            >
              <section v-for="month in year.months" :key="month.month" class="month-section">
                <h3 class="month-heading">
                  <span class="month-label">
                    <span class="month-number">{{ formatMonth(month.month) }}</span>
                    <span class="month-unit">月</span>
                  </span>
                  <span class="tl-node tl-node--month" aria-hidden="true"></span>
                  <span class="month-count">{{ month.count }} 篇</span>
                </h3>

                <a
                  v-for="post in month.posts"
                  :key="post.id"
                  class="post-row"
                  :href="`/post/${post.id}`"
                  data-reveal
                  @click="markPostSplash(post)"
                >
                  <span class="post-day">{{ dayOf(post.createdAt) }}</span>
                  <span class="tl-node" aria-hidden="true"></span>
                  <span class="post-main">
                    <span class="post-thumb" :class="{ 'is-empty': !post.cover }" aria-hidden="true">
                      <img
                        v-if="post.cover"
                        :src="post.coverThumb || post.cover"
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                      <AppIcon v-else icon="material-symbols:article-outline" class="post-thumb__icon" />
                    </span>
                    <span class="post-body">
                      <span class="post-title">{{ post.title }}</span>
                      <span v-if="post.summary" class="post-summary">{{ post.summary }}</span>
                      <span class="post-meta">
                        <CategoryChip v-for="tag in tagsOf(post)" :key="tag.id" size="sm">
                          {{ tag.name }}
                        </CategoryChip>
                        <span class="post-views" :aria-label="`阅读 ${post.viewCount}`">
                          <AppIcon icon="material-symbols:visibility-outline" class="post-views__icon" />
                          {{ formatViewCount(post.viewCount) }}
                        </span>
                      </span>
                    </span>
                  </span>
                  <span class="post-arrow" aria-hidden="true">
                    <AppIcon icon="material-symbols:arrow-forward-rounded" />
                  </span>
                </a>
              </section>
            </div>
          </section>
        </div>
      </template>
    </GlassPanel>
  </main>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import CategoryChip from '@/components/ui/CategoryChip.vue'
import ContentState from '@/components/ui/ContentState.vue'
import GlassPanel from '@/components/ui/GlassPanel.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { getArchive } from '@/api/post'
import { formatViewCount } from '@/utils/format'
import { formatDayMonth } from '@/utils/date'
import { markPostSplash } from '@/utils/postSplash'
import { createSilentSync } from '@/utils/liveData'

const props = defineProps({
  // 构建期烘焙的归档（archive.astro 注入），页面必定传入（取数失败传空数组）。
  // 不写 default：Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
  initialArchives: { type: Array }
})

// 有烘焙数据就直接渲染 → 预渲染 HTML 里就有内容，首屏不闪「加载中」
const archives = ref(props.initialArchives || [])
const loading = ref(!archives.value.length)
const error = ref('')
const expandedYears = ref({})
const activeTag = ref(null)
if (archives.value.length) markYearsExpanded(archives.value)

function allPosts(list) {
  return list.flatMap((y) => y.months.flatMap((m) => m.posts))
}

const totalPosts = computed(() => archives.value.reduce((sum, year) => sum + year.count, 0))
const totalMonths = computed(() => archives.value.reduce((sum, year) => sum + year.months.length, 0))
const totalViews = computed(() =>
  allPosts(archives.value).reduce((sum, p) => sum + (p.viewCount || 0), 0)
)

// 一篇文章的标签（兼容旧 category；没有 tags 字段时退回到单分类）
function tagsOf(post) {
  if (Array.isArray(post.tags) && post.tags.length) return post.tags
  return post.category ? [post.category] : []
}

// 标签按篇数降序（同篇数按名字），给筛选条用；一篇文章的多个标签各计一次
const tagFilters = computed(() => {
  const counts = new Map()
  allPosts(archives.value).forEach((p) => {
    tagsOf(p).forEach((tag) => {
      if (tag.name) counts.set(tag.name, (counts.get(tag.name) || 0) + 1)
    })
  })
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh'))
})

// 筛选后重新计数，空月份 / 空年份直接不出现
const visibleArchives = computed(() => {
  const tag = activeTag.value
  if (!tag) return archives.value
  return archives.value
    .map((year) => {
      const months = year.months
        .map((m) => {
          const posts = m.posts.filter((p) => tagsOf(p).some((t) => t.name === tag))
          return { ...m, posts, count: posts.length }
        })
        .filter((m) => m.count > 0)
      return { ...year, months, count: months.reduce((s, m) => s + m.count, 0) }
    })
    .filter((y) => y.count > 0)
})

// 归档默认全部展开
function markYearsExpanded(list) {
  list.forEach((year) => {
    expandedYears.value[year.year] = true
  })
}

// 指纹只需覆盖「结构 + 篇数」：发文会改 count 或新增月份，都会被察觉
function fingerprintOf(list) {
  return (list ?? [])
    .map((y) => `${y.year}:${y.count}:${y.months.map((m) => `${m.month}:${m.count}`).join('.')}`)
    .join(',')
}

function applyArchives(list) {
  archives.value = list
  markYearsExpanded(list)
}

// 水合后静默对账：指纹一致则完全不动 DOM
const silentSync = createSilentSync({
  baked: fingerprintOf(props.initialArchives),
  load: async () => (await getArchive()).archives || [],
  key: fingerprintOf,
  apply: applyArchives
})

// 日期按北京时间取部件（utils/date 的 formatDayMonth）：无效日期给占位而不是 NaN
function dayOf(date) {
  return formatDayMonth(date).day
}

// 月份分组标签补零（09 月），与年份数字一起构成索引的层级
function formatMonth(month) {
  return String(month).padStart(2, '0')
}

function toggleYear(year) {
  expandedYears.value[year] = !expandedYears.value[year]
}

async function fetchArchive() {
  loading.value = true
  error.value = ''
  try {
    applyArchives((await getArchive()).archives || [])
  } catch (e) {
    error.value = '归档加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (archives.value.length) silentSync()
  else fetchArchive()
})
</script>

<style scoped>
/* 页面骨架（含左栏空位与常驻个人卡片）在 Astro 层
   （pages/archive.astro + components/astro/PageFrame.astro），本组件只负责主内容。
   版式思路：把归档当一本手账时间轴来做 —— 年份分卷，月份是轴上的大节点，
   每篇文章是轴上的小节点；不再给每篇文章套一张玻璃卡（卡套卡会把层级压平）。 */
.archive-main {
  min-width: 0;
  /* 时间轴三列：日期 | 节点 | 正文（月份标题与文章行共用，轴线才能对齐） */
  --tl-date: 54px;
  --tl-node: 22px;
  --tl-gap: 14px;
}

.archive-card {
  padding: 26px 32px 22px;
}

/* ---------- 概览 ---------- */
.archive-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0;
  padding: 4px 0 18px;
  border-bottom: 1px solid rgba(var(--color-gold-rgb), 0.35);
}

.archive-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.archive-stat + .archive-stat {
  border-left: 1px solid var(--border-divider);
}

.archive-stat dt {
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--color-muted);
}

.archive-stat dd {
  margin: 0;
  font-size: 13px;
  color: var(--color-text);
}

.archive-stat b {
  margin-right: 2px;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 30px;
  font-style: italic;
  font-weight: 600;
  line-height: 1;
  color: var(--color-heading);
  font-variant-numeric: tabular-nums;
}

/* ---------- 标签筛选 ---------- */
.archive-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 16px 0 4px;
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 13px;
  border: 1px solid var(--border-divider);
  border-radius: 999px;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.filter-pill:hover {
  border-color: rgba(var(--color-primary-rgb), 0.45);
  color: var(--color-primary);
}

.filter-pill.is-active {
  border-color: transparent;
  background: var(--color-primary);
  color: var(--bg-card-strong);
}

.filter-pill__count {
  font-size: 11px;
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
}

.filter-pill:focus-visible,
.year-toggle:focus-visible,
.post-row:focus-visible {
  outline: 2px solid rgba(var(--color-gold-rgb), 0.85);
  outline-offset: 2px;
}

/* ---------- 年份 ---------- */
.year-section {
  margin-top: 14px;
}

.year-section + .year-section {
  margin-top: 26px;
}

.year-heading,
.month-heading {
  font: inherit;
  margin: 0;
}

.year-toggle {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 8px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.2s ease;
}

.year-toggle:hover {
  background: rgba(var(--color-primary-rgb), 0.05);
}

.year-number {
  color: var(--color-primary-hover);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 40px;
  font-style: italic;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1;
}

.year-meta {
  color: var(--color-muted);
  font-size: 12.5px;
}

.year-rule {
  flex: 1;
  height: 1px;
  background: linear-gradient(to right, rgba(var(--color-gold-rgb), 0.5), var(--border-divider) 50%, transparent);
}

.year-chevron {
  display: inline-flex;
  color: var(--color-primary-hover);
  font-size: 20px;
  line-height: 1;
  transition: transform 0.25s var(--ease-standard);
}

.year-chevron.is-open {
  transform: rotate(90deg);
}

.year-content {
  padding: 4px 0 0;
}

/* ---------- 时间轴节点 ----------
   每个节点格画一段贯通的竖线（::before），再在中间放一颗圆点（::after）。
   相邻行之间没有外边距，竖线就连成一整条轴 */
.tl-node {
  position: relative;
  align-self: stretch;
  width: var(--tl-node);
}

.tl-node::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
  translate: -0.5px 0;
  background: rgba(var(--color-primary-rgb), 0.22);
}

.tl-node::after {
  content: '';
  position: absolute;
  top: 22px;
  left: 50%;
  width: 7px;
  height: 7px;
  translate: -50% -50%;
  border-radius: 50%;
  background: var(--glass-bg-strong);
  box-shadow: 0 0 0 1.5px rgba(var(--color-primary-rgb), 0.55);
  transition:
    background-color 0.25s ease,
    box-shadow 0.25s ease,
    scale 0.3s var(--ease-standard);
}

/* 月份节点：大一号的实心叶绿圆点 + 暖金光环 */
.tl-node--month::after {
  top: 50%;
  width: 11px;
  height: 11px;
  background: var(--color-primary);
  box-shadow: 0 0 0 4px rgba(var(--color-gold-rgb), 0.2);
}

/* 每个月的第一个节点从圆点往上不再出线，最后一行到圆点为止，避免轴线戳出月份 */
.month-section:first-child .tl-node--month::before {
  top: 50%;
}

.month-section:last-child .post-row:last-child .tl-node::before {
  bottom: auto;
  height: 22px;
}

/* ---------- 月份 ---------- */
.month-heading {
  display: grid;
  grid-template-columns: var(--tl-date) var(--tl-node) minmax(0, 1fr);
  align-items: center;
  column-gap: var(--tl-gap);
  min-height: 44px;
  padding: 0 8px;
}

.month-label {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 2px;
}

.month-number {
  color: var(--color-primary-hover);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 24px;
  font-style: italic;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  line-height: 1;
}

.month-unit {
  color: var(--color-text);
  font-family: var(--font-kai);
  font-size: 13px;
  font-weight: 600;
}

.month-count {
  justify-self: start;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(var(--color-gold-rgb), 0.14);
  color: var(--color-text);
  font-size: 11.5px;
  white-space: nowrap;
}

/* ---------- 文章行 ---------- */
.post-row {
  display: grid;
  grid-template-columns: var(--tl-date) var(--tl-node) minmax(0, 1fr) 18px;
  column-gap: var(--tl-gap);
  padding: 0 8px;
  border-radius: var(--radius-media);
  color: inherit;
  text-decoration: none;
  transition: background 0.2s ease;
}

.post-row:hover {
  background: rgba(var(--color-primary-rgb), 0.05);
}

.post-row:hover .tl-node::after,
.post-row:focus-visible .tl-node::after {
  background: var(--color-gold);
  box-shadow: 0 0 0 1.5px var(--color-gold), 0 0 10px rgba(var(--color-gold-rgb), 0.6);
  scale: 1.25;
}

.post-day {
  padding-top: 12px;
  text-align: right;
  color: var(--color-muted);
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 15px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 20px;
}

.post-day::after {
  content: ' 日';
  font-family: var(--font-kai);
  font-size: 11px;
  font-weight: 400;
}

.post-main {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  padding: 10px 0;
}

.post-thumb {
  flex: 0 0 96px;
  width: 96px;
  height: 60px;
  border-radius: var(--radius-media);
  overflow: hidden;
  border: 1px solid var(--border-divider);
  background: rgba(var(--color-primary-rgb), 0.06);
  display: flex;
  align-items: center;
  justify-content: center;
}

.post-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.28s var(--ease-standard);
}

.post-row:hover .post-thumb img,
.post-row:focus-visible .post-thumb img {
  transform: scale(1.05);
}

.post-thumb__icon {
  font-size: 22px;
  color: rgba(var(--color-primary-rgb), 0.45);
}

.post-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.post-title {
  display: -webkit-box;
  overflow: hidden;
  color: var(--color-heading);
  font-family: var(--font-kai);
  font-size: 17px;
  font-weight: 600;
  line-height: 1.45;
  text-wrap: pretty;
  transition: color 0.2s ease;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.post-row:hover .post-title,
.post-row:focus-visible .post-title {
  color: var(--color-primary);
}

.post-summary {
  overflow: hidden;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 1.6;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.post-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 3px;
}

.post-views {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-muted);
  font-size: 11.5px;
}

.post-views__icon {
  font-size: 13px;
}

.post-arrow {
  display: inline-flex;
  align-self: center;
  color: var(--color-primary-hover);
  font-size: 17px;
  line-height: 1;
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 0.2s ease, transform 0.25s var(--ease-standard);
}

.post-row:hover .post-arrow,
.post-row:focus-visible .post-arrow {
  opacity: 1;
  transform: translateX(0);
}

/* ---------- 响应式 ---------- */
@media (max-width: 768px) {
  .archive-main {
    --tl-date: 40px;
    --tl-node: 16px;
    --tl-gap: 10px;
  }

  .archive-card {
    padding: 22px 16px 18px;
  }

  .archive-stat b {
    font-size: 26px;
  }

  .archive-filter {
    flex-wrap: nowrap;
    margin: 0 -16px;
    padding: 14px 16px 4px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .archive-filter::-webkit-scrollbar {
    display: none;
  }

  .filter-pill {
    flex-shrink: 0;
  }

  .year-number {
    font-size: 34px;
  }

  .month-heading,
  .post-row {
    padding: 0 4px;
  }

  .post-row {
    grid-template-columns: var(--tl-date) var(--tl-node) minmax(0, 1fr);
  }

  .post-main {
    gap: 10px;
    padding: 9px 0;
  }

  .post-thumb {
    flex: 0 0 68px;
    width: 68px;
    height: 46px;
    border-radius: var(--radius-control);
  }

  .post-arrow {
    display: none;
  }

  .post-day::after {
    content: none;
  }

  .post-title {
    font-size: 16px;
  }

  .post-summary {
    font-size: 12.5px;
  }
}

@media (max-width: 480px) {
  .archive-stat dt {
    font-size: 11px;
  }

  .archive-stat dd {
    font-size: 12px;
  }

  .year-number {
    font-size: 30px;
  }

  .month-number {
    font-size: 21px;
  }

  .post-title {
    font-size: 15.5px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .year-toggle,
  .year-chevron,
  .filter-pill,
  .post-row,
  .post-thumb img,
  .post-title,
  .post-arrow,
  .tl-node::after {
    transition: none;
  }

  .post-row:hover .post-thumb img,
  .post-row:focus-visible .post-thumb img,
  .post-row:hover .post-arrow,
  .post-row:focus-visible .post-arrow {
    transform: none;
  }
}
</style>
