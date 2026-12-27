<template>
  <main class="column-detail">
    <Skeleton v-if="loading" variant="card" :count="2" />

    <ContentState
      v-else-if="error"
      kind="error"
      size="page"
      retry-text="重新加载"
      @retry="loadDetail"
    >
      {{ error }}
    </ContentState>

    <ContentState v-else-if="!column" kind="empty" size="page">专栏不存在</ContentState>

    <template v-else>
      <!-- 返回链：带玻璃底衬的小胶囊，亮色树叶背景上也读得清 -->
      <nav class="cd-topbar" aria-label="面包屑">
        <a class="cd-back" href="/columns">
          <AppIcon class="cd-back__arrow" icon="material-symbols:arrow-back-rounded" />
          <span>全部专栏</span>
        </a>
      </nav>

      <!-- 专辑封套：左边陈列这张 CD，右边是专辑信息、统计与开读入口 -->
      <GlassPanel class="cd-hero">
        <span v-if="column.cover" class="cd-hero__aura" aria-hidden="true">
          <img :src="column.cover" alt="" loading="lazy" />
        </span>

        <div class="cd-hero__disc">
          <CdCase :column="column" hero />
        </div>

        <div class="cd-hero__info">
          <span class="cd-hero__eyebrow">
            <AppIcon class="cd-hero__eyebrow-leaf" icon="material-symbols:eco" />
            专栏专辑
          </span>
          <h1 class="cd-hero__name">{{ column.name }}</h1>
          <p v-if="column.desc" class="cd-hero__desc">{{ column.desc }}</p>

          <dl class="cd-hero__stats">
            <div class="cd-stat">
              <dt>收录</dt>
              <dd><b>{{ column.posts.length }}</b> 篇</dd>
            </div>
            <div v-if="dateSpan" class="cd-stat">
              <dt>写作时间</dt>
              <dd>{{ dateSpan }}</dd>
            </div>
            <div v-if="lastUpdatedDate" class="cd-stat">
              <dt>最近更新</dt>
              <dd>{{ formatDate(lastUpdatedDate) }}</dd>
            </div>
          </dl>

          <ul v-if="tags.length" class="cd-hero__tags" aria-label="涉及标签">
            <li v-for="tag in tags" :key="tag.id">
              <CategoryChip size="sm">{{ tag.name }}</CategoryChip>
            </li>
          </ul>

          <div v-if="firstPost" class="cd-hero__actions">
            <a
              class="cd-action cd-action--primary"
              :href="`/post/${firstPost.id}`"
              @click="markPostSplash(firstPost)"
            >
              <AppIcon icon="material-symbols:play-arrow-rounded" />
              从第一篇开始读
            </a>
            <a
              v-if="latestPost && latestPost.id !== firstPost.id"
              class="cd-action"
              :href="`/post/${latestPost.id}`"
              @click="markPostSplash(latestPost)"
            >
              最新一篇
              <AppIcon icon="material-symbols:arrow-forward-rounded" />
            </a>
          </div>
        </div>
      </GlassPanel>

      <!-- Track List：专栏文章即这张专辑的曲目 -->
      <GlassPanel class="cd-tracks">
        <header class="cd-tracks__head">
          <span class="cd-tracks__label">Track List</span>
          <span class="cd-tracks__rule" aria-hidden="true"></span>
          <button
            v-if="column.posts.length > 1"
            class="cd-sort"
            type="button"
            :aria-pressed="reversed"
            @click="reversed = !reversed"
          >
            <AppIcon
              class="cd-sort__icon"
              :class="{ 'is-flipped': reversed }"
              icon="material-symbols:sort-rounded"
            />
            {{ reversed ? '倒序' : '正序' }}
          </button>
        </header>

        <ContentState v-if="column.posts.length === 0" kind="empty" size="panel">
          这张 CD 还没有收录曲目
        </ContentState>

        <ol v-else class="cd-tracks__list">
          <li v-for="item in tracks" :key="item.post.id" class="track" data-reveal>
            <a class="track__link" :href="`/post/${item.post.id}`" @click="markPostSplash(item.post)">
              <span class="track__num" aria-hidden="true">{{ item.no }}</span>
              <span class="track__thumb" aria-hidden="true">
                <img v-if="item.post.cover" :src="item.post.cover" alt="" loading="lazy" decoding="async" />
                <CoverFallback v-else class="track__thumb-fallback" :text="item.post.title.charAt(0)" />
              </span>
              <span class="track__body">
                <span class="track__title">{{ item.post.title }}</span>
                <span class="track__summary">{{ item.post.summary || '暂无摘要' }}</span>
                <span class="track__meta">
                  <CategoryChip v-for="tag in tagsOf(item.post)" :key="tag.id" size="sm">{{ tag.name }}</CategoryChip>
                  <span class="track__date">{{ formatDate(item.post.createdAt) }}</span>
                </span>
              </span>
              <AppIcon class="track__arrow" icon="material-symbols:arrow-forward-rounded" />
            </a>
          </li>
        </ol>
      </GlassPanel>
    </template>
  </main>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { getColumnDetail } from '@/api/column'
import { formatDate } from '@/utils/date'
import { markPostSplash } from '@/utils/postSplash'
import AppIcon from '@/components/ui/AppIcon.vue'
import CategoryChip from '@/components/ui/CategoryChip.vue'
import ContentState from '@/components/ui/ContentState.vue'
import CoverFallback from '@/components/ui/CoverFallback.vue'
import GlassPanel from '@/components/ui/GlassPanel.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import CdCase from '@/components/columns/CdCase.vue'

// SSR 页（columns/[id].astro）会注入整份专栏数据；prop 缺席时退回客户端拉取
const props = defineProps({
  initialColumn: {
    type: Object,
    default: null
  },
  // 专栏 id 由页面注入（改前在客户端用 window.location.pathname 反解，
  // 属于「服务端拿不到的客户端状态」；现在两处都从同一份 props 来）
  columnId: {
    type: Number,
    default: 0
  }
})

const column = ref(props.initialColumn)
const loading = ref(!props.initialColumn)
const error = ref('')
const reversed = ref(false)

const posts = computed(() => column.value?.posts ?? [])

// 曲目号固定跟专栏原顺序走（倒序只是换个方向看，第 01 首永远是第一篇）
const tracks = computed(() => {
  const list = posts.value.map((post, i) => ({ post, no: String(i + 1).padStart(2, '0') }))
  return reversed.value ? list.reverse() : list
})

const firstPost = computed(() => posts.value[0] ?? null)

function timeOf(post) {
  const t = new Date(post.createdAt).getTime()
  return Number.isNaN(t) ? 0 : t
}

const latestPost = computed(() => {
  if (!posts.value.length) return null
  return posts.value.reduce((a, b) => (timeOf(b) > timeOf(a) ? b : a))
})

// 最近更新取「专栏元信息 updated_at」与「最新收录文章发布时间」中的较晚者，
// 避免只发新文章没改专栏资料时显示旧日期
const lastUpdatedDate = computed(() => {
  const colTs = column.value?.updated_at ? new Date(column.value.updated_at).getTime() : 0
  const postTs = latestPost.value ? timeOf(latestPost.value) : 0
  const bestCol = Number.isNaN(colTs) ? 0 : colTs
  if (postTs >= bestCol && postTs > 0) return latestPost.value.createdAt
  if (bestCol > 0) return column.value.updated_at
  return ''
})

// 写作时间跨度：最早一篇 → 最晚一篇；只有一天时只显示那一天
const dateSpan = computed(() => {
  const dated = posts.value.filter((p) => timeOf(p) > 0)
  if (!dated.length) return ''
  const sorted = [...dated].sort((a, b) => timeOf(a) - timeOf(b))
  const from = formatDate(sorted[0].createdAt)
  const to = formatDate(sorted[sorted.length - 1].createdAt)
  return from === to ? from : `${from} → ${to}`
})

function tagsOf(post) {
  if (Array.isArray(post.tags) && post.tags.length) return post.tags
  return post.category ? [post.category] : []
}

// 涉及标签：按标签 id 去重（出现次数多的排前面）
const tags = computed(() => {
  const counts = new Map()
  const byId = new Map()
  posts.value.forEach((p) => {
    tagsOf(p).forEach((tag) => {
      byId.set(tag.id, tag)
      counts.set(tag.id, (counts.get(tag.id) || 0) + 1)
    })
  })
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([id]) => byId.get(id))
})

async function loadDetail() {
  if (!props.columnId) return
  loading.value = true
  error.value = ''
  try {
    column.value = await getColumnDetail(props.columnId)
  } catch (e) {
    error.value = '专栏加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (!props.initialColumn) loadDetail()
})
</script>

<style scoped>
/* PageFrame framed 模式下容器宽度与内边距由骨架提供，这里只做纵向排列 */
.column-detail {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

/* ---- 返回胶囊 ---- */
.cd-topbar {
  display: flex;
}

.cd-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px 7px 10px;
  border: 1px solid var(--glass-border);
  border-radius: 999px;
  background: var(--glass-bg-strong);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur));
  backdrop-filter: blur(var(--glass-blur));
  color: var(--color-heading);
  font-family: var(--font-kai);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition:
    color 0.2s ease,
    transform 0.25s var(--ease-standard);
}

.cd-back:hover {
  color: var(--color-primary);
  transform: translateX(-3px);
}

.cd-back__arrow {
  font-size: 17px;
}

/* ---- 专辑封套 ---- */
.cd-hero {
  position: relative;
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  align-items: center;
  gap: 48px;
  padding: 40px 48px 40px 40px;
  overflow: hidden;
  isolation: isolate;
}

/* 封面色晕：同一张封面在右侧重度柔焦，给每张专辑自己的气氛色 */
.cd-hero__aura {
  position: absolute;
  z-index: -1;
  inset: -20% -10% -20% 35%;
  pointer-events: none;
  opacity: 0.2;
  -webkit-mask-image: linear-gradient(to right, transparent, #000 45%);
  mask-image: linear-gradient(to right, transparent, #000 45%);
}

.cd-hero__aura img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(46px) saturate(1.4);
}

:global(html[data-theme='dark'] .cd-hero__aura) {
  opacity: 0.16;
}

/* CdCase 几何全以格子宽的百分比派生：容器给多大，盒与碟就等比放大多大 */
.cd-hero__disc {
  width: 320px;
}

.cd-hero__info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cd-hero__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-primary);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.16em;
}

.cd-hero__eyebrow-leaf {
  font-size: 14px;
  color: var(--color-gold);
}

.cd-hero__name {
  margin: 0;
  font-family: var(--font-kai);
  font-size: 34px;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: 0.02em;
  color: var(--color-heading);
}

.cd-hero__desc {
  margin: 0;
  max-width: 46ch;
  font-size: 14.5px;
  line-height: 1.8;
  color: var(--color-text);
}

/* 统计条：暖金细线分隔的三格，数字用文楷加粗 */
.cd-hero__stats {
  display: flex;
  flex-wrap: wrap;
  margin: 6px 0 0;
  padding: 12px 0;
  border-top: 1px solid rgba(var(--color-gold-rgb), 0.35);
  border-bottom: 1px solid rgba(var(--color-gold-rgb), 0.35);
}

.cd-stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 0 22px;
}

.cd-stat:first-child {
  padding-left: 0;
}

.cd-stat + .cd-stat {
  border-left: 1px solid var(--border-divider);
}

.cd-stat dt {
  font-size: 11.5px;
  color: var(--color-muted);
  letter-spacing: 0.06em;
}

.cd-stat dd {
  margin: 0;
  font-size: 14px;
  color: var(--color-heading);
  font-variant-numeric: tabular-nums;
}

.cd-stat b {
  font-family: var(--font-kai);
  font-size: 20px;
  font-weight: 700;
  line-height: 1;
}

.cd-hero__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cd-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
}

.cd-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 16px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.28);
  border-radius: 999px;
  color: var(--color-primary);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition:
    background-color 0.2s ease,
    transform 0.25s var(--ease-standard),
    box-shadow 0.25s var(--ease-standard);
}

.cd-action:hover {
  background: rgba(var(--color-primary-rgb), 0.08);
  transform: translateY(-1px);
}

.cd-action--primary {
  padding-left: 12px;
  border-color: transparent;
  background: var(--color-primary);
  color: var(--bg-card-strong);
  box-shadow: 0 8px 18px -10px rgba(var(--color-primary-rgb), 0.8);
}

.cd-action--primary:hover {
  background: var(--color-primary-hover);
  box-shadow: 0 10px 22px -10px rgba(var(--color-primary-rgb), 0.9);
}

.cd-action :deep(svg) {
  font-size: 18px;
}

.cd-action:focus-visible,
.cd-back:focus-visible,
.cd-sort:focus-visible {
  outline: 2px solid rgba(var(--color-gold-rgb), 0.85);
  outline-offset: 2px;
}

/* ---- Track List ---- */
.cd-tracks {
  padding: 26px 30px 14px;
}

.cd-tracks__head {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 8px;
}

.cd-tracks__label {
  font-family: 'Cormorant Garamond', serif;
  font-style: italic;
  font-weight: 600;
  font-size: 22px;
  line-height: 1;
  color: var(--color-primary);
}

.cd-tracks__rule {
  flex: 1;
  height: 1px;
  background: linear-gradient(to right, rgba(var(--color-gold-rgb), 0.5), var(--border-divider) 40%, transparent);
}

.cd-sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 12px 0 9px;
  border: 1px solid var(--border-divider);
  border-radius: 999px;
  background: transparent;
  color: var(--color-muted);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.cd-sort:hover {
  color: var(--color-primary);
  border-color: rgba(var(--color-primary-rgb), 0.4);
  background: rgba(var(--color-primary-rgb), 0.05);
}

.cd-sort__icon {
  font-size: 16px;
  transition: transform 0.3s var(--ease-standard);
}

.cd-sort__icon.is-flipped {
  transform: scaleY(-1);
}

.cd-tracks__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.track + .track {
  border-top: 1px solid var(--border-light);
}

.track__link {
  position: relative;
  display: grid;
  grid-template-columns: 40px 96px minmax(0, 1fr) auto;
  align-items: center;
  gap: 18px;
  padding: 14px 12px;
  border-radius: var(--radius-media);
  text-decoration: none;
  transition:
    background-color 0.35s var(--ease-standard),
    transform 0.35s var(--ease-standard);
}

/* hover：左侧亮起一道暖金细竖条 */
.track__link::before {
  content: '';
  position: absolute;
  left: 0;
  top: 22%;
  bottom: 22%;
  width: 3px;
  border-radius: 3px;
  background: var(--color-gold);
  opacity: 0;
  transform: scaleY(0.4);
  transition:
    opacity 0.3s ease,
    transform 0.35s var(--ease-standard);
}

.track__link:hover {
  background-color: rgba(var(--color-primary-rgb), 0.055);
}

.track__link:hover::before,
.track__link:focus-visible::before {
  opacity: 1;
  transform: scaleY(1);
}

.track__link:focus-visible {
  outline: 2px solid rgba(var(--color-gold-rgb), 0.85);
  outline-offset: -2px;
}

.track__num {
  font-family: 'Cormorant Garamond', serif;
  font-style: italic;
  font-weight: 600;
  font-size: 26px;
  line-height: 1;
  text-align: center;
  color: rgba(var(--color-primary-rgb), 0.6);
  transition: color 0.3s ease;
}

.track__link:hover .track__num {
  color: var(--color-gold);
}

.track__thumb {
  display: block;
  width: 96px;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: var(--radius-media);
  background: rgba(var(--color-primary-rgb), 0.08);
  box-shadow: 0 0 0 1px var(--border-light);
}

.track__thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.6s var(--ease-standard);
}

.track__link:hover .track__thumb img {
  transform: scale(1.06);
}

.track__thumb-fallback {
  font-family: var(--font-kai);
  font-size: 22px;
}

.track__body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.track__title {
  font-family: var(--font-kai);
  font-size: 16.5px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--color-heading);
  transition: color 0.2s ease;
}

.track__link:hover .track__title {
  color: var(--color-primary);
}

.track__summary {
  overflow: hidden;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-muted);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.track__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 2px;
}

.track__date {
  font-size: 12px;
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

.track__arrow {
  font-size: 19px;
  color: var(--color-muted);
  opacity: 0.55;
  transition:
    transform 0.35s var(--ease-standard),
    color 0.35s var(--ease-standard),
    opacity 0.35s var(--ease-standard);
}

.track__link:hover .track__arrow {
  transform: translateX(4px);
  color: var(--color-primary);
  opacity: 1;
}

/* ---- 响应式（只用全站三档断点） ---- */
@media (max-width: 1024px) {
  .cd-hero {
    grid-template-columns: 280px minmax(0, 1fr);
    gap: 34px;
    padding: 34px 36px 34px 30px;
  }

  .cd-hero__disc {
    width: 280px;
  }
}

@media (max-width: 768px) {
  .cd-hero {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    gap: 24px;
    padding: 28px 22px 24px;
  }

  .cd-hero__aura {
    inset: -10% -20% 40% -20%;
    -webkit-mask-image: linear-gradient(to bottom, #000 30%, transparent);
    mask-image: linear-gradient(to bottom, #000 30%, transparent);
  }

  /* CdCase 的视觉重心（盒 + 右侧露出的碟）偏右，整体左移一点让它在卡里居中 */
  .cd-hero__disc {
    width: min(72vw, 280px);
    margin-left: -4%;
  }

  .cd-hero__info {
    width: 100%;
  }

  .cd-hero__name {
    font-size: 26px;
  }

  .cd-stat {
    padding: 0 14px;
  }

  .cd-hero__actions {
    display: grid;
    grid-template-columns: 1fr auto;
  }

  .cd-action {
    justify-content: center;
  }

  .cd-tracks {
    padding: 20px 14px 8px;
  }

  .cd-tracks__head {
    padding: 0 4px;
  }

  .track__link {
    grid-template-columns: 26px 72px minmax(0, 1fr);
    gap: 12px;
    padding: 12px 6px;
  }

  .track__arrow {
    display: none;
  }

  .track__num {
    font-size: 20px;
  }

  .track__thumb {
    width: 72px;
  }

  .track__title {
    font-size: 15.5px;
  }

  .track__summary {
    font-size: 12.5px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cd-back,
  .cd-action,
  .track__link,
  .track__link::before,
  .track__thumb img,
  .track__arrow,
  .cd-sort__icon {
    transition: none;
  }
}
</style>
