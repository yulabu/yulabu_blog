<template>
  <Transition name="search-modal">
    <div
      v-if="open"
      class="search-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="搜索文章"
      @click.self="close"
      @keydown="onKeydown"
    >
      <div class="search-panel">
        <div class="search-panel__head">
          <div class="search-panel__title-wrap">
            <span class="search-panel__title">搜索</span>
            <span v-if="hasQuery && !loading && !error && total > 0" class="search-panel__count">
              共 {{ total }} 篇
            </span>
          </div>
          <button
            class="search-panel__close"
            type="button"
            aria-label="关闭搜索"
            @click="close"
          >
            <AppIcon icon="material-symbols:close" />
          </button>
        </div>

        <div class="search-panel__bar">
          <AppIcon icon="material-symbols:search" class="search-panel__icon" />
          <input
            ref="inputRef"
            v-model="query"
            type="text"
            class="search-panel__input"
            placeholder="搜索标题、摘要或正文…"
            aria-label="搜索文章关键词"
            maxlength="64"
            autocomplete="off"
          />
          <button
            v-if="query"
            type="button"
            class="search-panel__clear"
            aria-label="清空关键词"
            @click="clearQuery"
          >
            <AppIcon icon="material-symbols:close" />
          </button>
        </div>

        <div v-if="hasQuery" ref="resultsRef" class="search-panel__body">
          <div v-if="loading" class="search-panel__state">
            <Skeleton variant="row" :count="3" :height="68" />
          </div>

          <div v-else-if="error" class="search-panel__state">
            <ContentState
              kind="error"
              size="compact"
              retry-text="重新搜索"
              @retry="fetchResults(page)"
            >
              {{ error }}
            </ContentState>
          </div>

          <div v-else-if="!posts.length" class="search-panel__state">
            <ContentState
              kind="empty"
              size="compact"
              icon="material-symbols:description-outline"
            >
              没有找到与「{{ trimmedQuery }}」相关的文章
            </ContentState>
          </div>

          <div v-else class="search-results" role="listbox" aria-label="搜索结果">
            <a
              v-for="(post, idx) in posts"
              :key="post.id"
              :ref="(el) => setItemRef(el, idx)"
              class="search-item"
              :class="{ 'is-active': idx === activeIndex }"
              :href="`/post/${post.id}`"
              role="option"
              :aria-selected="idx === activeIndex"
              @mouseenter="activeIndex = idx"
              @click="onSelectPost(post, $event)"
            >
              <div class="search-item__thumb">
                <img
                  v-if="post.cover"
                  :src="post.coverThumb || post.cover"
                  :alt="post.title"
                  loading="lazy"
                  decoding="async"
                />
                <CoverFallback
                  v-else
                  :text="fallbackChar(post.title)"
                  variant="tinted"
                  class="search-item__fallback"
                />
              </div>

              <div class="search-item__info">
                <h3 class="search-item__title">
                  <template v-for="(part, i) in highlightParts(post.title, keywords)" :key="i">
                    <mark v-if="part.match" class="search-mark">{{ part.text }}</mark>
                    <template v-else>{{ part.text }}</template>
                  </template>
                </h3>

                <p v-if="postExcerpt(post)" class="search-item__excerpt">
                  <template v-for="(part, i) in highlightParts(postExcerpt(post), keywords)" :key="i">
                    <mark v-if="part.match" class="search-mark">{{ part.text }}</mark>
                    <template v-else>{{ part.text }}</template>
                  </template>
                </p>

                <div class="search-item__meta">
                  <span>{{ formatDate(post.createdAt) }}</span>
                  <template v-for="tag in visibleTags(post)" :key="tag.id">
                    <span class="search-item__dot">·</span>
                    <span>{{ tag.name }}</span>
                  </template>
                  <span v-if="post.column" class="search-item__dot">·</span>
                  <span v-if="post.column">{{ post.column.name }}</span>
                </div>
              </div>
            </a>

            <div v-if="totalPages > 1" class="search-pager">
              <button
                type="button"
                class="search-pager__btn"
                :disabled="page <= 1"
                aria-label="上一页"
                @click="goPage(page - 1)"
              >
                <AppIcon icon="material-symbols:chevron-left" />
              </button>
              <span class="search-pager__info">{{ page }} / {{ totalPages }}</span>
              <button
                type="button"
                class="search-pager__btn"
                :disabled="page >= totalPages"
                aria-label="下一页"
                @click="goPage(page + 1)"
              >
                <AppIcon icon="material-symbols:chevron-right" />
              </button>
            </div>
          </div>
        </div>

        <div class="search-panel__foot">
          <span>↑↓ 选择 · Enter 打开 · Esc 关闭</span>
          <span class="search-panel__shortcut">Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { navigate } from 'astro:transitions/client'
import AppIcon from '@/components/ui/AppIcon.vue'
import ContentState from '@/components/ui/ContentState.vue'
import CoverFallback from '@/components/ui/CoverFallback.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { searchPosts } from '@/api/search'
import { ApiError } from '@/api/client'
import { formatDate } from '@/utils/date'
import { markPostSplash } from '@/utils/postSplash'

const MAX_QUERY_LENGTH = 64
const DEBOUNCE_MS = 240

const props = defineProps({
  open: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close'])

const inputRef = ref(null)
const resultsRef = ref(null)
const itemRefs = ref([])

const query = ref('')
const posts = ref([])
const total = ref(0)
const page = ref(1)
const totalPages = ref(1)
const loading = ref(false)
const error = ref('')
const activeIndex = ref(-1)

let debounceTimer = 0
let fetchToken = 0
let locked = false
let savedOverflow = ''
let prevFocusEl = null

const trimmedQuery = computed(() => query.value.trim().slice(0, MAX_QUERY_LENGTH))
const hasQuery = computed(() => trimmedQuery.value.length > 0)
const keywords = computed(() => {
  const seen = new Set()
  const list = []
  for (const word of trimmedQuery.value.split(/\s+/)) {
    if (!word) continue
    const key = word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    list.push(word)
  }
  return list
})

function setItemRef(el, idx) {
  if (el) itemRefs.value[idx] = el
}

function visibleTags(post) {
  const list = Array.isArray(post.tags) && post.tags.length
    ? post.tags
    : post.category ? [post.category] : []
  return list.slice(0, 2)
}

function fallbackChar(title) {
  return (title || '文').trim().slice(0, 1)
}

function postExcerpt(post) {
  return post.snippet || post.summary || ''
}

function highlightParts(text, words) {
  if (!text) return []
  const terms = (words || [])
    .map((word) => String(word).trim())
    .filter(Boolean)
  if (!terms.length) return [{ text, match: false }]

  const lowerText = text.toLowerCase()
  const ranges = []
  for (const term of terms) {
    const lowerTerm = term.toLowerCase()
    let from = 0
    while (from < lowerText.length) {
      const idx = lowerText.indexOf(lowerTerm, from)
      if (idx === -1) break
      ranges.push({ start: idx, end: idx + term.length })
      from = idx + lowerTerm.length
    }
  }
  if (!ranges.length) return [{ text, match: false }]

  ranges.sort((a, b) => a.start - b.start || b.end - a.end)
  const parts = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start < cursor) continue
    if (range.start > cursor) parts.push({ text: text.slice(cursor, range.start), match: false })
    parts.push({ text: text.slice(range.start, range.end), match: true })
    cursor = range.end
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), match: false })
  return parts
}

function lockBodyScroll() {
  if (locked) return
  savedOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  locked = true
}

function restoreBodyScroll() {
  if (!locked) return
  document.body.style.overflow = savedOverflow
  locked = false
}

function resetResults() {
  clearTimeout(debounceTimer)
  fetchToken++
  posts.value = []
  total.value = 0
  page.value = 1
  totalPages.value = 1
  loading.value = false
  error.value = ''
  activeIndex.value = -1
  itemRefs.value = []
}

async function fetchResults(targetPage = 1) {
  const q = trimmedQuery.value
  if (!q) {
    resetResults()
    return
  }

  const token = ++fetchToken
  loading.value = true
  error.value = ''
  itemRefs.value = []

  try {
    const data = await searchPosts(q, targetPage)
    if (token !== fetchToken) return
    const list = Array.isArray(data?.posts) ? data.posts : []
    posts.value = list
    total.value = Number(data?.total) || 0
    page.value = Number(data?.page) || targetPage
    totalPages.value = Math.max(1, Number(data?.totalPages) || 1)
    activeIndex.value = list.length ? 0 : -1
    if (resultsRef.value) resultsRef.value.scrollTop = 0
  } catch (err) {
    if (token !== fetchToken) return
    posts.value = []
    total.value = 0
    totalPages.value = 1
    activeIndex.value = -1
    error.value = err instanceof ApiError && err.status === 400
      ? err.message
      : '搜索暂时不可用，请稍后重试'
  } finally {
    if (token === fetchToken) loading.value = false
  }
}

function scheduleSearch() {
  clearTimeout(debounceTimer)
  if (!hasQuery.value) {
    resetResults()
    return
  }
  loading.value = true
  error.value = ''
  page.value = 1
  debounceTimer = setTimeout(() => {
    void fetchResults(1)
  }, DEBOUNCE_MS)
}

function goPage(nextPage) {
  if (nextPage < 1 || nextPage > totalPages.value || nextPage === page.value) return
  void fetchResults(nextPage)
}

function clearQuery() {
  query.value = ''
  resetResults()
  nextTick(() => {
    inputRef.value?.focus()
  })
}

function close() {
  emit('close')
}

function onSelectPost(post, event) {
  if (event && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) {
    return
  }
  markPostSplash(post)
  close()
}

function scrollActiveIntoView() {
  nextTick(() => {
    const el = itemRefs.value[activeIndex.value]
    el?.scrollIntoView({ block: 'nearest' })
  })
}

function onKeydown(event) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }

  if (event.key === 'ArrowDown' && posts.value.length) {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % posts.value.length
    scrollActiveIntoView()
    return
  }

  if (event.key === 'ArrowUp' && posts.value.length) {
    event.preventDefault()
    activeIndex.value = activeIndex.value <= 0 ? posts.value.length - 1 : activeIndex.value - 1
    scrollActiveIntoView()
    return
  }

  if (event.key === 'Enter' && hasQuery.value) {
    event.preventDefault()
    if (!loading.value && activeIndex.value >= 0 && posts.value[activeIndex.value]) {
      const target = posts.value[activeIndex.value]
      markPostSplash(target)
      close()
      navigate(`/post/${target.id}`)
    } else {
      clearTimeout(debounceTimer)
      void fetchResults(1)
    }
  }
}

watch(query, scheduleSearch)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      prevFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null
      lockBodyScroll()
      nextTick(() => {
        inputRef.value?.focus()
        if (hasQuery.value && !posts.value.length && !loading.value) {
          void fetchResults(1)
        }
      })
      return
    }
    clearTimeout(debounceTimer)
    restoreBodyScroll()
    if (prevFocusEl && document.contains(prevFocusEl)) {
      prevFocusEl.focus()
    }
    prevFocusEl = null
  }
)

onBeforeUnmount(() => {
  clearTimeout(debounceTimer)
  fetchToken++
  restoreBodyScroll()
})
</script>

<style scoped>
.search-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: min(11vh, 96px) 12px 24px;
  background: rgba(8, 22, 14, 0.46);
  -webkit-backdrop-filter: blur(12px) saturate(0.95);
  backdrop-filter: blur(12px) saturate(0.95);
}

.search-panel {
  display: flex;
  flex-direction: column;
  width: min(600px, calc(100vw - 24px));
  max-height: min(78dvh, 660px);
  padding: 16px 18px 12px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg-strong);
  color: var(--color-text);
  box-shadow: 0 28px 72px -30px rgba(8, 28, 16, 0.55);
  -webkit-backdrop-filter: blur(24px) saturate(1.06);
  backdrop-filter: blur(24px) saturate(1.06);
  overflow: hidden;
}

.search-panel__head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.search-panel__title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.search-panel__title {
  font-family: var(--font-kai);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-heading);
}

.search-panel__count {
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
  font-family: var(--font-ui);
  font-size: 11px;
  font-weight: 600;
}

.search-panel__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-muted);
  font-size: 15px;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}

.search-panel__close:hover {
  background: rgba(var(--color-primary-rgb), 0.2);
  color: var(--color-heading);
}

.search-panel__bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  padding: 0 12px;
  border: 1.5px solid rgba(var(--color-primary-rgb), 0.34);
  border-radius: var(--radius-control);
  background: var(--bg-card-strong);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.search-panel__bar:focus-within {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb), 0.12);
}

.search-panel__icon {
  flex: 0 0 auto;
  font-size: 18px;
  color: var(--color-muted);
}

.search-panel__input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font-family: var(--font-ui);
  font-size: 14px;
}

.search-panel__input::placeholder {
  color: var(--color-muted);
}

.search-panel__clear {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-muted);
  font-size: 13px;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}

.search-panel__clear:hover {
  background: rgba(var(--color-primary-rgb), 0.2);
  color: var(--color-heading);
}

/* ---------- 结果区 ---------- */
.search-panel__body {
  flex: 1 1 auto;
  min-height: 0;
  margin-top: 12px;
  padding-right: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.search-panel__body::-webkit-scrollbar {
  width: 5px;
}

.search-panel__body::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(var(--color-primary-rgb), 0.26);
}

.search-panel__body::-webkit-scrollbar-thumb:hover {
  background: rgba(var(--color-primary-rgb), 0.42);
}

.search-panel__state {
  padding: 10px 2px 6px;
}

.search-results {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.search-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 10px;
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-media);
  background: var(--bg-card);
  color: inherit;
  text-decoration: none;
  transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
}

.search-item:hover,
.search-item.is-active {
  border-color: rgba(var(--color-gold-rgb), 0.58);
  background: var(--bg-card-strong);
}

.search-item__thumb {
  flex: 0 0 60px;
  width: 60px;
  height: 60px;
  border-radius: var(--radius-control);
  overflow: hidden;
  background: rgba(var(--color-primary-rgb), 0.06);
}

.search-item__thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.search-item__fallback {
  width: 100%;
  height: 100%;
  font-size: 22px;
}

.search-item__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.search-item__title {
  margin: 0;
  font-family: var(--font-ui);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--color-heading);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.search-item__excerpt {
  margin: 0;
  font-family: var(--font-ui);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--color-text);
  opacity: 0.82;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.search-item__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-top: 1px;
  font-family: var(--font-ui);
  font-size: 11px;
  color: var(--color-muted);
}

.search-item__dot {
  opacity: 0.5;
}

.search-mark {
  padding: 0 2px;
  border-radius: 3px;
  background: rgba(var(--color-gold-rgb), 0.3);
  color: var(--color-heading);
}

/* ---------- 分页 ---------- */
.search-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 8px 0 4px;
}

.search-pager__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-control);
  background: var(--bg-card-strong);
  color: var(--color-heading);
  font-size: 18px;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, opacity 0.18s ease;
}

.search-pager__btn:hover:not(:disabled) {
  border-color: rgba(var(--color-primary-rgb), 0.45);
  background: rgba(var(--color-primary-rgb), 0.08);
}

.search-pager__btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.search-pager__info {
  min-width: 44px;
  text-align: center;
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 500;
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

/* ---------- 页脚提示 ---------- */
.search-panel__foot {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
  padding: 2px 2px 0;
  font-family: var(--font-ui);
  font-size: 11px;
  color: var(--color-muted);
}

.search-panel__shortcut {
  padding: 1px 6px;
  border: 1px solid var(--border-divider);
  border-radius: 4px;
  font-size: 10px;
  letter-spacing: 0.02em;
}

/* ---------- 过渡动画 ---------- */
.search-modal-enter-active,
.search-modal-leave-active {
  transition: opacity 0.2s ease;
}

.search-modal-enter-active .search-panel,
.search-modal-leave-active .search-panel {
  transition: opacity 0.22s ease, transform 0.22s var(--ease-standard);
}

.search-modal-enter-from,
.search-modal-leave-to {
  opacity: 0;
}

.search-modal-enter-from .search-panel,
.search-modal-leave-to .search-panel {
  opacity: 0;
  transform: translateY(-10px) scale(0.985);
}

@media (max-width: 640px) {
  .search-overlay {
    padding: 8vh 12px 16px;
  }

  .search-panel {
    max-height: 82dvh;
    padding: 14px 14px 10px;
  }

  .search-item__thumb {
    flex: 0 0 54px;
    width: 54px;
    height: 54px;
  }

  .search-panel__shortcut {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .search-modal-enter-active,
  .search-modal-leave-active,
  .search-modal-enter-active .search-panel,
  .search-modal-leave-active .search-panel,
  .search-item {
    transition: none;
  }
}
</style>
