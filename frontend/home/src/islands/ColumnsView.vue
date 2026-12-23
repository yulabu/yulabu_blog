<template>
  <main class="columns-main">
    <GlassPanel class="columns-panel">
      <Skeleton v-if="loading" variant="card" :count="3" />

      <ContentState
        v-else-if="error"
        kind="error"
        size="page"
        retry-text="重新加载"
        @retry="loadFirstPaint"
      >
        {{ error }}
      </ContentState>

      <ContentState v-else-if="columns.length === 0" kind="empty" size="page">
        暂无专栏
      </ContentState>

      <template v-else>
        <!-- 顶部汇总栏 + 排序与布局图标切换 -->
        <div class="columns-toolbar">
          <div class="columns-toolbar__stat">
            <AppIcon icon="material-symbols:eco" class="columns-toolbar__leaf" />
            <span>
              共 <strong>{{ columns.length }}</strong> 个专栏 · 累计 <strong>{{ totalPosts }}</strong> 篇
            </span>
          </div>

          <div class="columns-controls">
            <button
              type="button"
              class="sort-btn"
              :title="`排序方式：${sortLabel}（点击切换）`"
              :aria-label="`切换排序方式，当前为${sortLabel}`"
              @click="cycleSort"
            >
              <AppIcon icon="material-symbols:sort-rounded" class="sort-btn__icon" />
              <span>{{ sortLabel }}</span>
            </button>

            <div class="layout-switch" role="group" aria-label="布局切换">
              <button
                type="button"
                class="layout-switch__btn"
                :class="{ 'is-active': layoutMode === 'list' }"
                :aria-pressed="layoutMode === 'list'"
                aria-label="横向列表"
                title="横向列表"
                @click="setLayoutMode('list')"
              >
                <AppIcon icon="material-symbols:format-list-bulleted" />
              </button>
              <button
                type="button"
                class="layout-switch__btn"
                :class="{ 'is-active': layoutMode === 'grid' }"
                :aria-pressed="layoutMode === 'grid'"
                aria-label="卡片网格"
                title="卡片网格"
                @click="setLayoutMode('grid')"
              >
                <AppIcon icon="material-symbols:grid-view" />
              </button>
            </div>
          </div>
        </div>

        <!-- 横向专辑 / 卡片网格 -->
        <div class="albums" :class="`albums--${layoutMode}`">
          <a
            v-for="col in displayedColumns"
            :key="col.id"
            class="album-card"
            :href="`/columns/${col.id}`"
            :aria-label="`${col.name}，${col.post_count} 篇文章`"
            data-reveal
            @click="onSelectColumn(col)"
          >
            <!-- 柔和封面色晕底 -->
            <img
              v-if="col.cover"
              :src="col.cover"
              alt=""
              aria-hidden="true"
              class="album-card__aura"
              loading="lazy"
            />
            <span class="album-card__veil" aria-hidden="true"></span>

            <!-- 左侧/上方：保留 CD 盒与抽碟动画（用包裹 div 承接样式，避免 CdCase 根 v-if+component:is 水合失配） -->
            <div class="album-card__stage">
              <div class="album-card__cd">
                <CdCase
                  :ref="(el) => setCaseRef(col.id, el)"
                  :column="col"
                  hero
                />
              </div>
            </div>

            <!-- 右侧/下方：真实内容信息 -->
            <div class="album-card__info">
              <div class="album-card__meta-top">
                <span class="album-card__count">
                  收录 <strong>{{ col.post_count }}</strong> 篇
                </span>
                <span v-if="col.updated_at" class="album-card__date">
                  更新于 {{ formatDate(col.updated_at) }}
                </span>
              </div>

              <h2 class="album-card__title">{{ col.name }}</h2>

              <p class="album-card__desc">
                {{ col.desc || '收纳关于这个主题的笔记与碎片，点击翻开全部文章。' }}
              </p>

              <div class="album-card__action">
                <span>翻开专栏</span>
                <AppIcon icon="material-symbols:arrow-forward-rounded" class="album-card__arrow" />
              </div>
            </div>
          </a>
        </div>
      </template>
    </GlassPanel>
  </main>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { getColumns } from '@/api/column'
import { createSilentSync } from '@/utils/liveData'
import { formatDate } from '@/utils/date'
import { markColumnSplash } from '@/utils/columnSplash'
import AppIcon from '@/components/ui/AppIcon.vue'
import ContentState from '@/components/ui/ContentState.vue'
import GlassPanel from '@/components/ui/GlassPanel.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import CdCase from '@/components/columns/CdCase.vue'

const props = defineProps({
  // 构建期烘焙的专栏列表（columns/index.astro 注入），页面必定传入（取数失败传空数组）。
  // 不写 default：Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
  initialColumns: { type: Array }
})

const columns = ref(props.initialColumns || [])
const loading = ref(!columns.value.length)
const error = ref('')

// 水合稳态初值：SSR 与客户端首帧一致，挂载后再读 localStorage 偏好
const LAYOUT_KEY = 'yulabu_columns_layout'
const SORT_OPTIONS = [
  { key: 'default', label: '默认' },
  { key: 'updated', label: '最新更新' },
  { key: 'count', label: '篇数最多' }
]
const layoutMode = ref('list')
const sortMode = ref('default')

const sortLabel = computed(
  () => SORT_OPTIONS.find((item) => item.key === sortMode.value)?.label || '默认'
)

function setLayoutMode(mode) {
  layoutMode.value = mode
  try {
    localStorage.setItem(LAYOUT_KEY, mode)
  } catch {
    /* 忽略无痕模式等存储异常 */
  }
}

function cycleSort() {
  const idx = SORT_OPTIONS.findIndex((item) => item.key === sortMode.value)
  sortMode.value = SORT_OPTIONS[(idx + 1) % SORT_OPTIONS.length].key
}

const displayedColumns = computed(() => {
  const list = [...columns.value]
  if (sortMode.value === 'updated') {
    return list.sort((a, b) => {
      const ta = a.updated_at ? new Date(a.updated_at).getTime() : 0
      const tb = b.updated_at ? new Date(b.updated_at).getTime() : 0
      return tb - ta
    })
  }
  if (sortMode.value === 'count') {
    return list.sort((a, b) => (Number(b.post_count) || 0) - (Number(a.post_count) || 0))
  }
  return list
})

const caseRefs = new Map()
function setCaseRef(id, el) {
  if (el) caseRefs.set(id, el)
  else caseRefs.delete(id)
}

function onSelectColumn(col) {
  const inst = caseRefs.get(col.id)
  const discEl = inst?.getDiscEl?.() || null
  markColumnSplash(col, discEl)
}

const totalPosts = computed(() =>
  columns.value.reduce((sum, c) => sum + (Number(c.post_count) || 0), 0)
)

// post_count 与 desc 变化都同步更新指纹
function fingerprintOf(list) {
  return (list ?? [])
    .map((c) => `${c.id}:${c.post_count}:${c.desc ?? ''}:${c.updated_at ?? ''}`)
    .join(',')
}

const silentSync = createSilentSync({
  baked: fingerprintOf(props.initialColumns),
  load: () => getColumns(),
  key: fingerprintOf,
  apply: (list) => {
    columns.value = list
  }
})

async function loadFirstPaint() {
  loading.value = true
  error.value = ''
  try {
    columns.value = await getColumns()
  } catch {
    error.value = '专栏加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(LAYOUT_KEY)
    if (saved === 'list' || saved === 'grid') layoutMode.value = saved
  } catch {
    /* 忽略存储异常 */
  }
  if (props.initialColumns.length) silentSync()
  else loadFirstPaint()
})
</script>

<style scoped>
.columns-main {
  min-width: 0;
  width: 100%;
}

.columns-panel {
  padding: 22px 26px 26px;
  border-radius: var(--radius-card);
}

/* ---------- 顶部汇总与预览切换 ---------- */
.columns-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 16px;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--border-divider);
}

.columns-toolbar__stat {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-ui);
  font-size: 13px;
  color: var(--color-muted);
}

.columns-toolbar__leaf {
  font-size: 16px;
  color: var(--color-primary);
}

.columns-toolbar__stat strong {
  color: var(--color-heading);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.columns-controls {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.sort-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 11px;
  border: 1px solid var(--border-divider);
  border-radius: 999px;
  background: var(--bg-card);
  color: var(--color-text);
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
}

.sort-btn:hover {
  border-color: rgba(var(--color-primary-rgb), 0.4);
  background: var(--bg-card-strong);
  color: var(--color-heading);
}

.sort-btn__icon {
  font-size: 15px;
  color: var(--color-primary);
}

.layout-switch {
  display: inline-flex;
  padding: 3px;
  border: 1px solid var(--border-divider);
  border-radius: 999px;
  background: var(--bg-card);
}

.layout-switch__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--color-muted);
  font-size: 16px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.layout-switch__btn:hover:not(.is-active) {
  color: var(--color-heading);
}

.layout-switch__btn.is-active {
  background: var(--color-primary);
  color: #fff;
}

/* ---------- 公共专辑卡片 ---------- */
.album-card {
  position: relative;
  display: flex;
  overflow: hidden;
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-media);
  background: var(--bg-card-strong);
  color: inherit;
  text-decoration: none;
  box-shadow: 0 8px 22px -16px rgba(10, 32, 18, 0.22);
  transition: transform 0.26s var(--ease-standard), box-shadow 0.26s ease, border-color 0.26s ease;
}

.album-card:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--color-gold-rgb), 0.58);
  box-shadow: 0 16px 32px -20px rgba(10, 32, 18, 0.34);
}

/* 卡片悬停时联动内部 CD 抽碟 */
.album-card:hover :deep(.cd-disc),
.album-card:focus-visible :deep(.cd-disc) {
  translate: 12% -50%;
  rotate: 6deg;
  --disc-sheen: 0.85;
}

.album-card__aura {
  position: absolute;
  inset: -12%;
  z-index: 0;
  width: 124%;
  height: 124%;
  object-fit: cover;
  filter: blur(44px) saturate(1.18);
  opacity: 0.14;
  pointer-events: none;
  transition: opacity 0.3s ease;
}

.album-card:hover .album-card__aura {
  opacity: 0.22;
}

.album-card__veil {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: linear-gradient(125deg, transparent 40%, rgba(var(--color-gold-rgb), 0.06));
  pointer-events: none;
}

.album-card__stage,
.album-card__info {
  position: relative;
  z-index: 1;
}

.album-card__stage {
  display: flex;
  align-items: center;
  justify-content: center;
}

.album-card__cd {
  width: 100%;
}

.album-card__info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.album-card__meta-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  font-family: var(--font-ui);
  font-size: 12px;
  color: var(--color-muted);
}

.album-card__count strong {
  color: var(--color-primary);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.album-card__title {
  margin: 8px 0 0;
  font-family: var(--font-kai);
  font-weight: 700;
  line-height: 1.3;
  color: var(--color-heading);
}

.album-card__desc {
  margin: 8px 0 0;
  font-family: var(--font-ui);
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--color-text);
  opacity: 0.86;
}

.album-card__action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: auto;
  padding-top: 14px;
  font-family: var(--font-ui);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--color-primary);
}

.album-card__arrow {
  font-size: 15px;
  transition: transform 0.2s ease;
}

.album-card:hover .album-card__arrow {
  transform: translateX(3px);
}

/* ---------- 方案一：横向专辑陈列条 ---------- */
.albums--list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.albums--list .album-card {
  flex-direction: row;
  align-items: stretch;
  gap: 28px;
  padding: 20px 26px 20px 24px;
}

.albums--list .album-card__stage {
  flex: 0 0 216px;
  width: 216px;
}

.albums--list .album-card__info {
  flex: 1;
  padding: 6px 0;
}

.albums--list .album-card__title {
  font-size: 22px;
}

.albums--list .album-card__desc {
  max-width: 58ch;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ---------- 方案二：纸白玻璃卡片网格 ---------- */
.albums--grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

.albums--grid .album-card {
  flex-direction: column;
  padding: 22px 18px 18px;
}

.albums--grid .album-card__stage {
  width: min(210px, 100%);
  margin: 0 auto 14px;
}

.albums--grid .album-card__info {
  flex: 1;
  text-align: center;
  align-items: center;
}

.albums--grid .album-card__meta-top {
  justify-content: center;
}

.albums--grid .album-card__title {
  font-size: 19px;
}

.albums--grid .album-card__desc {
  font-size: 13px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ---------- 响应式 ---------- */
@media (max-width: 960px) {
  .albums--grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .columns-panel {
    padding: 18px 14px 20px;
  }

  .albums--list .album-card {
    flex-direction: column;
    align-items: center;
    gap: 14px;
    padding: 18px 16px 16px;
  }

  .albums--list .album-card__stage {
    flex: none;
    width: min(200px, 80%);
  }

  .albums--list .album-card__info {
    align-items: center;
    text-align: center;
    padding: 0;
  }

  .albums--list .album-card__meta-top {
    justify-content: center;
  }

  .albums--grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .album-card,
  .album-card__aura,
  .album-card__arrow,
  .layout-switch__btn {
    transition: none;
  }
}
</style>
