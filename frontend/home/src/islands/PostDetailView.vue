<template>
  <div class="detail-container">
    <header class="article-head" data-stage-role="core">
      <!-- 返回胶囊：与专栏详情页同款玻璃底衬，有上一页就回上一页，否则落到 /blog -->
      <nav class="post-topbar" aria-label="面包屑">
        <a class="post-back" href="/blog" @click="goBack">
          <AppIcon class="post-back__arrow" icon="material-symbols:arrow-back-rounded" />
          <span>返回</span>
        </a>
      </nav>
      <h1 class="post-title">{{ post.title }}</h1>
      <div class="article-meta">
        <CategoryChip v-for="tag in postTags" :key="tag.id" variant="solid">{{ tag.name }}</CategoryChip>
        <span>{{ post.author }}</span>
        <span class="meta-dot" aria-hidden="true">·</span>
        <span>{{ formatDate(post.createdAt) }}</span>
        <span class="meta-dot" aria-hidden="true">·</span>
        <span class="views">
          <AppIcon icon="material-symbols:visibility-outline" class="view-icon" />
          {{ formatViewCount(post.viewCount) }} 次阅读
        </span>
        <button type="button" class="share-btn" aria-label="分享文章" @click="shareVisible = true">
          <AppIcon icon="material-symbols:ios-share" />
        </button>
      </div>
    </header>

    <div class="article-layout">
      <main class="main-content">
        <article class="article-sheet">
          <div ref="proseEl" class="post-prose" :class="{ 'hide-lead-title': hideLeadTitle }">
            <MdPreview
              :modelValue="post.content"
              :theme="mdTheme"
              previewTheme="github"
              :codeTheme="mdCodeTheme"
              :showCodeRowNumber="true"
              no-mermaid
              no-echarts
              :mdHeadingId="(h) => `heading-${h.index}`"
              @onGetCatalog="handleCatalog"
            />
          </div>
        </article>

        <!-- 版权与许可协议卡片：参考清爽 CC 布局，复用本站纸白玻璃与 canonical origin -->
        <section class="post-copyright" aria-label="版权与许可协议" data-reveal>
          <div class="post-copyright__content">
            <h2 class="post-copyright__title">{{ post.title }}</h2>
            <div class="post-copyright__link-row">
              <a
                class="post-copyright__link"
                :href="shareUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ shareUrl }}
              </a>
              <button
                type="button"
                class="post-copyright__copy"
                aria-label="复制文章链接"
                title="复制文章链接"
                @click="copyPermalink"
              >
                <AppIcon icon="material-symbols:content-copy" />
              </button>
            </div>
            <div class="post-copyright__meta">
              <div class="post-copyright__item">
                <span class="post-copyright__label">作者</span>
                <a class="post-copyright__value post-copyright__value--link" href="/">{{ post.author }}</a>
              </div>
              <div class="post-copyright__item">
                <span class="post-copyright__label">发布时间</span>
                <span class="post-copyright__value">{{ formatDate(post.createdAt) }}</span>
              </div>
              <div class="post-copyright__item">
                <span class="post-copyright__label">许可协议</span>
                <a
                  class="post-copyright__value post-copyright__value--link"
                  href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  CC BY-NC-SA 4.0
                </a>
              </div>
            </div>
          </div>

          <svg
            class="post-copyright__watermark"
            viewBox="0 0 120 120"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="60" cy="60" r="52" stroke="currentColor" stroke-width="8" />
            <text
              x="60"
              y="74"
              text-anchor="middle"
              fill="currentColor"
              font-family="Georgia, serif"
              font-size="42"
              font-weight="700"
              letter-spacing="-2"
            >CC</text>
          </svg>
        </section>

        <nav
          v-if="prevPost || nextPost"
          class="chapter-row"
          :class="{ 'is-single': !(prevPost && nextPost) }"
          aria-label="上下篇阅读"
          data-reveal
        >
          <a
            v-if="prevPost"
            class="chapter-link prev"
            :href="`/post/${prevPost.id}`"
            @click="markPostSplash(prevPost)"
          >
            <span class="chapter-thumb" aria-hidden="true">
              <ProgressiveImage
                v-if="prevPost.cover"
                class="chapter-thumb__media"
                :src="prevPost.cover"
                :thumb="prevPost.coverThumb"
                :alt="prevPost.title"
                loading="lazy"
              />
              <CoverFallback v-else :text="(prevPost.title || '文').charAt(0)" />
            </span>
            <span class="chapter-body">
              <span class="chapter-top">
                <span class="chapter-label">
                  <AppIcon icon="material-symbols:arrow-back-rounded" class="chapter-arrow" />上一篇
                </span>
                <CategoryChip v-for="tag in tagsOf(prevPost)" :key="tag.id" size="sm">{{ tag.name }}</CategoryChip>
                <span v-if="prevPost.createdAt" class="chapter-date">{{ formatDate(prevPost.createdAt) }}</span>
              </span>
              <span class="chapter-title">{{ prevPost.title }}</span>
              <span v-if="prevPost.summary" class="chapter-summary">{{ prevPost.summary }}</span>
            </span>
          </a>
          <a
            v-if="nextPost"
            class="chapter-link next"
            :href="`/post/${nextPost.id}`"
            @click="markPostSplash(nextPost)"
          >
            <span class="chapter-thumb" aria-hidden="true">
              <ProgressiveImage
                v-if="nextPost.cover"
                class="chapter-thumb__media"
                :src="nextPost.cover"
                :thumb="nextPost.coverThumb"
                :alt="nextPost.title"
                loading="lazy"
              />
              <CoverFallback v-else :text="(nextPost.title || '文').charAt(0)" />
            </span>
            <span class="chapter-body">
              <span class="chapter-top">
                <span class="chapter-label">
                  下一篇<AppIcon icon="material-symbols:arrow-forward-rounded" class="chapter-arrow" />
                </span>
                <CategoryChip v-for="tag in tagsOf(nextPost)" :key="tag.id" size="sm">{{ tag.name }}</CategoryChip>
                <span v-if="nextPost.createdAt" class="chapter-date">{{ formatDate(nextPost.createdAt) }}</span>
              </span>
              <span class="chapter-title">{{ nextPost.title }}</span>
              <span v-if="nextPost.summary" class="chapter-summary">{{ nextPost.summary }}</span>
            </span>
          </a>
        </nav>

        <aside class="share-banner" data-reveal>
          <span class="share-banner__icon">
            <AppIcon icon="material-symbols:share" />
          </span>
          <div class="share-banner__text">
            <p class="share-banner__title">分享</p>
            <p class="share-banner__desc">如果这篇文章对你有帮助，欢迎分享给更多人！</p>
          </div>
          <button type="button" class="share-banner__btn" @click="shareVisible = true">分享</button>
        </aside>
        <GiscusComments v-if="commentsEnabled" />
        <SharePanel
          v-if="shareVisible"
          :poster="sharePoster"
          :share-url="shareUrl"
          dialog-label="分享文章"
          poster-alt="文章分享海报"
          @close="shareVisible = false"
        />
      </main>

      <aside class="toc-sidebar" data-stage-role="aside" aria-label="文章目录">
        <div class="toc-head">
          <p class="toc-label">
            <AppIcon icon="material-symbols:format-list-bulleted" class="toc-icon" />
            目录
          </p>
          <div v-if="normalizedCatalog.length" class="toc-tools">
            <span v-if="tocProgressText" class="toc-count">{{ tocProgressText }}</span>
            <button
              v-if="isTocCollapsible"
              type="button"
              class="toc-toggle-all"
              @click="toggleExpandAll"
            >
              {{ expandAll ? '收起' : '展开' }}
            </button>
          </div>
        </div>
        <div
          v-if="normalizedCatalog.length"
          ref="tocScrollEl"
          class="toc-scroll"
          :class="{ 'has-fade-top': tocFadeTop, 'has-fade-bottom': tocFadeBottom }"
          @scroll.passive="onTocScroll"
          @wheel.passive="pauseTocAutoFollow"
          @touchstart.passive="pauseTocAutoFollow"
          @pointerdown.passive="pauseTocAutoFollow"
        >
          <ul class="toc-list">
            <li
              v-for="section in tocSections"
              :key="section.key"
              class="toc-section"
              :class="{ 'is-expanded': isSectionExpanded(section) }"
            >
              <div v-if="section.root" class="toc-item depth-0 toc-item--root">
                <a
                  class="toc-link"
                  :class="{
                    active: activeHeading === section.root.id,
                    'is-active-parent': isActiveParent(section)
                  }"
                  :href="`#${section.root.id}`"
                  :title="section.root.text"
                  @click="scrollToHeading($event, section.root.id)"
                >
                  {{ section.root.text }}
                </a>
                <button
                  v-if="isTocCollapsible && section.children.length"
                  type="button"
                  class="toc-chevron"
                  :class="{ 'is-open': isSectionExpanded(section) }"
                  :aria-expanded="isSectionExpanded(section)"
                  :aria-label="isSectionExpanded(section) ? `收起「${section.root.text}」子标题` : `展开「${section.root.text}」子标题`"
                  @click="toggleSection(section.key)"
                >
                  <AppIcon icon="material-symbols:chevron-right" />
                </button>
              </div>
              <div
                v-if="section.children.length"
                class="toc-children"
                :class="{ 'is-collapsed': !isSectionExpanded(section) }"
                :aria-hidden="!isSectionExpanded(section)"
              >
                <ul class="toc-children-inner">
                  <li
                    v-for="item in section.children"
                    :key="item.id"
                    :class="['toc-item', `depth-${item.depth}`]"
                  >
                    <a
                      class="toc-link"
                      :class="{ active: activeHeading === item.id }"
                      :href="`#${item.id}`"
                      :title="item.text"
                      :tabindex="isSectionExpanded(section) ? undefined : -1"
                      @click="scrollToHeading($event, item.id)"
                    >
                      {{ item.text }}
                    </a>
                  </li>
                </ul>
              </div>
            </li>
          </ul>
        </div>
        <p v-else class="toc-empty">暂无目录</p>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted, defineAsyncComponent } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
// 必须先于 md-editor-v3 求值：config() 要在这里注入本地 highlight.js 与本地
// 主题 css（根除 unpkg.com 运行时外链）。放在本组件而非 _app.ts，是为了不让
// highlight.js 进到每个页面都要加载的全局包（详见 _app.ts 注释）。
import { applyHljsCss } from '@/utils/mdEditorSetup'
import { MdPreview } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import 'katex/dist/katex.min.css'
import { formatDate } from '@/utils/date'
import { formatViewCount } from '@/utils/format'
import { getPost, getPrevPost, getNextPost, recordPostView } from '@/api/post'
import { useToast } from '@/stores/toast'
import { useUiStore } from '@/stores/ui'
import { copyText } from '@/composables/useClipboard'
import { markPostSplash } from '@/utils/postSplash'
import { initProseImgEnhance } from '@/utils/proseImgEnhance'
import CategoryChip from '@/components/ui/CategoryChip.vue'
import CoverFallback from '@/components/ui/CoverFallback.vue'
import ProgressiveImage from '@/components/ui/ProgressiveImage.vue'
import GiscusComments from '@/components/post/GiscusComments.vue'

// 点分享才加载的弹层（模板里 v-if 守着，点击前不拉 chunk）
const SharePanel = defineAsyncComponent(() => import('@/components/common/SharePanel.vue'))

// SSR 页（post/[id].astro）服务端取好文章与上下篇，经 props 注入首屏；
// MPA 整页跳转下不需要 watch 路由，prop 缺席时才退回客户端拉取
const props = defineProps({
  postId: {
    type: Number,
    required: true
  },
  initialPost: {
    type: Object,
    default: null
  },
  initialPrev: {
    type: Object,
    default: null
  },
  initialNext: {
    type: Object,
    default: null
  },
  // 后台「系统设置」的评论区总开关，由 post/[id].astro SSR 取数后注入；缺省视为开启
  commentsEnabled: {
    type: Boolean,
    default: true
  },
  // 站点对外规范源（canonical origin，与 og:url 同源）：post/[id].astro 必传，不设默认值
  siteOrigin: {
    type: String,
    required: true
  }
})

const { toast } = useToast()
const uiStore = useUiStore()
const shareVisible = ref(false)

const post = ref(props.initialPost || {
  title: '',
  content: '',
  category: null,
  tags: [],
  author: '',
  viewCount: 0,
  createdAt: ''
})

function tagsOf(p) {
  if (!p) return []
  if (Array.isArray(p.tags) && p.tags.length) return p.tags
  return p.category ? [p.category] : []
}

const postTags = computed(() => tagsOf(post.value))

// 分享内容由文章域自己拼：SharePanel 只认 poster + shareUrl，不知道文章字段
const shareUrl = computed(() => new URL(`/post/${props.postId}`, props.siteOrigin).href)

async function copyPermalink() {
  const ok = await copyText(shareUrl.value)
  if (ok) toast('文章链接已复制')
  else toast('复制失败，请手动复制', 'error')
}
const sharePoster = computed(() => ({
  layout: 'article',
  title: post.value.title,
  summary: post.value.summary || '',
  coverUrl: post.value.cover || '',
  author: post.value.author,
  dateText: formatDate(post.value.createdAt),
  siteName: 'Yulabu',
  avatarUrl: '/avatar.webp',
  authorLabel: '作者',
  qrLabel: '扫码阅读'
}))
const catalog = ref([])
const activeHeading = ref('')

// 相对层级归一化：不管文章从 h1、h2 还是 h3 开始写，目录缩进与字重始终层次分明
const normalizedCatalog = computed(() => {
  if (!catalog.value.length) return []
  const minLevel = Math.min(...catalog.value.map((item) => item.level))
  return catalog.value.map((item) => ({
    ...item,
    depth: Math.min(3, Math.max(0, item.level - minLevel))
  }))
})

// 长目录（> 18 条）按主章节（depth-0）手风琴折叠：默认只展开当前阅读章节，
// 点击主章右侧箭头可单独展开/收起，顶部按钮支持一键全部展开/收起
const TOC_COLLAPSE_THRESHOLD = 18
const tocScrollEl = ref(null)
const tocFadeTop = ref(false)
const tocFadeBottom = ref(false)
const expandAll = ref(false)
const manualExpanded = ref(new Set())
const manualCollapsed = ref(new Set())

const tocSections = computed(() => {
  const sections = []
  let current = null
  for (const item of normalizedCatalog.value) {
    if (item.depth === 0) {
      current = { key: item.id, root: item, children: [] }
      sections.push(current)
    } else {
      if (!current) {
        current = { key: '__lead__', root: null, children: [] }
        sections.push(current)
      }
      current.children.push(item)
    }
  }
  return sections
})

const isTocCollapsible = computed(
  () =>
    normalizedCatalog.value.length > TOC_COLLAPSE_THRESHOLD &&
    tocSections.value.some((section) => section.root && section.children.length > 0)
)

const activeSectionKey = computed(() => {
  if (!activeHeading.value) {
    const firstWithChildren = tocSections.value.find((s) => s.root && s.children.length > 0)
    return firstWithChildren ? firstWithChildren.key : ''
  }
  for (const section of tocSections.value) {
    if (section.root?.id === activeHeading.value) return section.key
    if (section.children.some((child) => child.id === activeHeading.value)) return section.key
  }
  return ''
})

const tocProgressText = computed(() => {
  const total = normalizedCatalog.value.length
  if (!total) return ''
  const idx = normalizedCatalog.value.findIndex((item) => item.id === activeHeading.value)
  return idx >= 0 ? `${idx + 1}/${total}` : `${total}`
})

function isSectionExpanded(section) {
  if (!section.root || !isTocCollapsible.value || expandAll.value) return true
  if (manualExpanded.value.has(section.key)) return true
  if (manualCollapsed.value.has(section.key)) return false
  return activeSectionKey.value === section.key
}

function isActiveParent(section) {
  if (!section.root || isSectionExpanded(section)) return false
  return section.children.some((child) => child.id === activeHeading.value)
}

function toggleSection(key) {
  const section = tocSections.value.find((s) => s.key === key)
  if (!section) return
  const nextExpanded = new Set(manualExpanded.value)
  const nextCollapsed = new Set(manualCollapsed.value)
  if (isSectionExpanded(section)) {
    if (expandAll.value) {
      // 从「全部展开」单点收起某章时，保留其余章节的展开状态
      expandAll.value = false
      for (const s of tocSections.value) {
        if (s.root && s.children.length && s.key !== key) nextExpanded.add(s.key)
      }
    }
    nextExpanded.delete(key)
    nextCollapsed.add(key)
  } else {
    nextCollapsed.delete(key)
    nextExpanded.add(key)
  }
  manualExpanded.value = nextExpanded
  manualCollapsed.value = nextCollapsed
  scheduleTocMetrics(260)
}

function toggleExpandAll() {
  expandAll.value = !expandAll.value
  manualExpanded.value = new Set()
  manualCollapsed.value = new Set()
  scheduleTocMetrics(260)
}

let tocUserPausedUntil = 0
let tocMetricsTimer = 0
let tocFollowTimer = 0
let tocResizeObserver = null

function pauseTocAutoFollow() {
  tocUserPausedUntil = Date.now() + 2500
}

function updateTocFade() {
  const el = tocScrollEl.value
  if (!el) {
    tocFadeTop.value = false
    tocFadeBottom.value = false
    return
  }
  tocFadeTop.value = el.scrollTop > 4
  tocFadeBottom.value = el.scrollTop + el.clientHeight < el.scrollHeight - 4
}

function onTocScroll() {
  updateTocFade()
}

function scheduleTocMetrics(delay = 0) {
  if (tocMetricsTimer) window.clearTimeout(tocMetricsTimer)
  tocMetricsTimer = window.setTimeout(() => {
    tocMetricsTimer = 0
    updateTocFade()
  }, delay)
}

// 仅滚动目录自身容器（绝不用 scrollIntoView 避免连带拉动整页）
function followActiveTocItem(force = false) {
  const list = tocScrollEl.value
  if (!list || (!force && Date.now() < tocUserPausedUntil)) return
  const target =
    list.querySelector('.toc-link.active') || list.querySelector('.toc-link.is-active-parent')
  if (!target) {
    updateTocFade()
    return
  }
  // 当前项若处在折叠区块内，先等父级展开/退回父标题
  if (target.closest('.toc-children.is-collapsed')) {
    updateTocFade()
    return
  }
  const listRect = list.getBoundingClientRect()
  const targetRect = target.getBoundingClientRect()
  const safePad = 36
  if (targetRect.top >= listRect.top + safePad && targetRect.bottom <= listRect.bottom - safePad) {
    updateTocFade()
    return
  }
  const offsetInside = targetRect.top - listRect.top + list.scrollTop
  const desiredTop = Math.max(0, offsetInside - list.clientHeight * 0.36)
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  list.scrollTo({ top: desiredTop, behavior: reduce ? 'auto' : 'smooth' })
  scheduleTocMetrics(reduce ? 0 : 280)
}

function scheduleFollowActive(force = false, delay = 260) {
  if (tocFollowTimer) window.clearTimeout(tocFollowTimer)
  tocFollowTimer = window.setTimeout(() => {
    tocFollowTimer = 0
    followActiveTocItem(force)
  }, delay)
}
// 页面传进来的空值约定是 {} 而不是 null（Astro 对 JS SFC 的 props 推断不接受 null），
// 所以按「有没有 id」判空：空对象一律折成 null，模板里 v-if="prevPost" 的语义不变
const prevPost = ref(props.initialPrev?.id ? props.initialPrev : null)
const nextPost = ref(props.initialNext?.id ? props.initialNext : null)

// 正文首块若是与文章标题重复的 `# 标题`（站内 9/10 篇文章如此），隐藏它，
// 避免标题在一屏里出现两遍。判据完全由文章数据派生：SSR 与客户端同值，
// 只用来挂一个类，不产生水合差异
const hideLeadTitle = computed(() => {
  const firstBlock = (post.value.content || '').split('\n').find((line) => line.trim() !== '')
  const matched = firstBlock && firstBlock.match(/^#\s+(.+?)\s*$/)
  return !!matched && matched[1] === (post.value.title || '').trim()
})

// 水合稳态：SSR 与客户端首帧一致用 light 主题，挂载后同步真实主题
// （暗色用户的代码高亮配色在水合后切换，避免 md-editor 根级水合 mismatch）
const mdTheme = ref('light')
const mdCodeTheme = ref('github')

function syncMdTheme() {
  mdTheme.value = uiStore.theme
  mdCodeTheme.value = uiStore.theme === 'dark' ? 'atomOneDark' : 'github'
  // 代码块 hljs 配色的 <link> 由我们自己管（见 mdEditorSetup.ts 注释）；软导航后
  // Astro 的 head swap 会删掉这个运行时注入的 link，故每次挂载都要重建一次
  applyHljsCss(uiStore.theme === 'dark' ? 'dark' : 'light')
}

watch(() => uiStore.theme, syncMdTheme)

async function fetchPost() {
  try {
    post.value = await getPost(props.postId)
  } catch (e) {
    toast('获取文章详情失败', 'error')
  }
}

async function fetchChapter() {
  try {
    const [prev, next] = await Promise.all([getPrevPost(props.postId), getNextPost(props.postId)])
    prevPost.value = prev.post
    nextPost.value = next.post
  } catch (e) {
    prevPost.value = null
    nextPost.value = null
  }
}

// md-editor 只吐 text/level（外加两个 markdown-it Token，不往响应式 ref 里塞），
// id 与 mdHeadingId 生成规则一致（heading-<序号>）
function handleCatalog(list) {
  const items = (list || []).map((item, index) => ({
    text: item.text,
    level: item.level,
    id: `heading-${index + 1}`
  }))
  // 首块标题被隐藏时，目录同步丢掉指向它的那一项（否则第一项点了没反应）
  catalog.value = hideLeadTitle.value && items[0]?.level === 1 ? items.slice(1) : items
}

// 目录活动态：取「最后一条已滚过顶部阈值的标题」（语义与改前一致，阈值 96px = 吸顶导航栏）。
// 滚动重算用 rAF 节流（改前是每个 scroll 事件都全量遍历 getElementById）。
// 不用 IntersectionObserver：IO 只在元素跨越观察带时回调，「瞬间跳过整段」（翻页键、
// 拖滚动条）与「锚点落点恰好压在阈值上」两种情况都会漏更新，活动项停在前一项。
let rafId = 0

function syncActiveHeading() {
  const headings = catalog.value.map((item) => document.getElementById(item.id)).filter(Boolean)
  const threshold = 96 + 1 // 96px = 吸顶导航栏高度
  let current = ''
  for (const heading of headings) {
    if (heading.getBoundingClientRect().top <= threshold) current = heading.id
  }
  activeHeading.value = current
}

function onScroll() {
  if (rafId) return
  rafId = window.requestAnimationFrame(() => {
    rafId = 0
    syncActiveHeading()
  })
}

// 目录条目是真链接（可键盘访问、无 JS 也能跳），平滑滚动只是 JS 增强：
// 位移交给 CSS 的 scroll-margin-top（加在正文标题上），并尊重 reduced-motion
function scrollToHeading(event, id) {
  const el = document.getElementById(id)
  if (!el) return
  event.preventDefault()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  history.replaceState(null, '', `#${id}`)
  // 主动点击目录时立即放行跟随，不等手动滚轮冷却结束
  tocUserPausedUntil = 0
  // 落点是已知的，立即点亮，不等滚动动画结束
  activeHeading.value = id
}

// 左上角返回链：有上一页就回上一页（浏览器原生行为，Astro 软导航接管 popstate），
// 否则交给 href="/blog" 回文章列表 —— history.length > 1 是唯一判据：新标签/书签/分享链接
// 直接落地时它天然为 1。不用 document.referrer：软导航不会更新它，站内跳转会被误判成站外。
// 带修饰键的点击（Ctrl/Cmd+点击开新标签、中键）不拦，交回浏览器默认行为
function goBack(event) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if (window.history.length > 1) {
    event.preventDefault()
    window.history.back()
  }
}

watch(catalog, async () => {
  manualExpanded.value = new Set()
  manualCollapsed.value = new Set()
  expandAll.value = false
  await nextTick()
  syncActiveHeading()
  updateTocFade()
})

watch(activeSectionKey, (key) => {
  if (!key || !manualCollapsed.value.has(key)) return
  // 读者滚入新章节时，自动解除该章之前的手动收起标记
  const nextCollapsed = new Set(manualCollapsed.value)
  nextCollapsed.delete(key)
  manualCollapsed.value = nextCollapsed
})

watch(activeHeading, async () => {
  await nextTick()
  scheduleFollowActive(false, isTocCollapsible.value ? 260 : 40)
})

const proseEl = ref(null)
let cleanupProseImg = null

watch(tocScrollEl, (el) => {
  tocResizeObserver?.disconnect()
  tocResizeObserver = null
  if (typeof ResizeObserver !== 'undefined' && el) {
    tocResizeObserver = new ResizeObserver(updateTocFade)
    tocResizeObserver.observe(el)
  }
  updateTocFade()
})

onMounted(() => {
  syncMdTheme()
  if (proseEl.value) {
    cleanupProseImg = initProseImgEnhance(proseEl.value)
  }
  // 访问计数只在浏览器端记录（fire & forget，静默失败不影响读者体验）
  recordPostView(props.postId).catch(() => {})
  if (!props.initialPost) fetchPost()
  // 上/下篇都没拿到（含 SSR 那一步 fail-soft 降级成空对象）→ 客户端补拉一次
  if (!props.initialPrev?.id && !props.initialNext?.id) fetchChapter()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', updateTocFade, { passive: true })
  nextTick(updateTocFade)
})

onUnmounted(() => {
  if (cleanupProseImg) {
    cleanupProseImg()
    cleanupProseImg = null
  }
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', updateTocFade)
  tocResizeObserver?.disconnect()
  tocResizeObserver = null
  if (tocMetricsTimer) window.clearTimeout(tocMetricsTimer)
  if (tocFollowTimer) window.clearTimeout(tocFollowTimer)
  tocMetricsTimer = 0
  tocFollowTimer = 0
  if (rafId) window.cancelAnimationFrame(rafId)
  rafId = 0
})
</script>

<style scoped>
/* ========== 骨架：漂浮标题 + 主列玻璃卡 + 右侧目录玻璃卡 ========== */
.detail-container {
  width: min(1120px, calc(100% - 48px));
  margin: 0 auto;
  padding-bottom: 80px;
  display: flex;
  flex-direction: column;
}

.article-head {
  padding: 96px 0 22px;
  text-align: center;
  color: #f4fbf3;
}

.post-topbar {
  display: flex;
  justify-content: flex-start;
  margin-bottom: 18px;
}

.post-back {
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
  transition: color 0.2s ease, transform 0.25s var(--ease-standard);
}

.post-back:hover {
  color: var(--color-primary);
  transform: translateX(-3px);
}

.post-back:focus-visible {
  outline: 2px solid rgba(var(--color-gold-rgb), 0.85);
  outline-offset: 2px;
}

.post-back__arrow {
  font-size: 17px;
}

.post-title {
  margin: 0 auto 12px;
  max-width: 900px;
  color: #f4fbf3;
  font-family: var(--font-kai);
  font-size: 34px;
  font-weight: 700;
  line-height: 1.4;
  letter-spacing: 0.03em;
  text-shadow: 0 3px 24px rgba(5, 24, 12, 0.55), 0 1px 3px rgba(5, 24, 12, 0.35);
}

.article-meta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  color: rgba(242, 252, 243, 0.9);
  font-size: 12px;
  text-shadow: 0 1px 10px rgba(5, 24, 12, 0.45);
}

.meta-dot {
  opacity: 0.45;
}

.views {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.view-icon {
  font-size: 14px;
}

.share-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.26);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  cursor: pointer;
  font-size: 16px;
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  transition: background 0.2s ease;
}

.share-btn:hover {
  background: rgba(255, 255, 255, 0.26);
}

.article-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 244px;
  gap: 22px;
  align-items: start;
}

.main-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

/* ========== 文章纸面：半透明纸白玻璃卡 ========== */
.article-sheet {
  min-width: 0;
  padding: 34px 40px 40px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg-strong);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
}

/* ========== 正文排版：统一到站点的文楷 / 色阶 / 中文行高 ==========
   改前正文是 md-editor 库默认值（16px / 行高 1.5 / sans-serif / #222），
   与站点令牌无关；这里逐项收进站点体系（字号/行高/字距/代码块/表格/引用/链接）。
   代码块面色走令牌 --bg-code（亮/暗各一份，见 styles/tokens.css） */

/* 正文子树自成一个层叠上下文：md-editor 给代码块头栏（sticky）写死了
   z-index: 10000，目录 10002、下拉与模态 20000+ 属同一类，而站点浮层都在其下
   （分享弹层 2200、过渡卡片 3000、导航栏 1000、播放器 1100）——没有这层 containment
   时它们会直接穿到弹层之上（去卡片化之前的玻璃卡靠 backdrop-filter 意外挡住了）。
   只能挂在生成盒子的元素上：单列骨架 .page-frame__main 是 display:contents，
   它的 position/z-index 失效（实测），所以落在这里 */
.post-prose {
  isolation: isolate;
}

.post-prose :deep(.md-editor) {
  --md-bk-color: transparent;
  --md-color: var(--color-text);
  --md-hover-color: var(--color-heading);
  --md-bk-color-outstand: var(--bg-card-strong);
  --md-bk-hover-color: rgba(var(--color-primary-rgb), 0.15);
  --md-border-color: var(--border-light);
  --md-border-hover-color: rgba(var(--color-primary-rgb), 0.5);
  --md-border-active-color: var(--color-primary);
  --md-scrollbar-bg-color: transparent;
  --md-scrollbar-thumb-color: var(--border-divider);
  --md-scrollbar-thumb-hover-color: rgba(var(--color-primary-rgb), 0.3);
  --md-scrollbar-thumb-active-color: rgba(var(--color-primary-rgb), 0.4);
  background-color: transparent;
}

.post-prose :deep(.md-editor-preview) {
  /* width: 100% + min-width: 0：防止 .md-editor（column flex）在 margin: 0 auto 下
     关闭 stretch 后被长代码块/长链接的 min-content 撑宽溢出卡片 */
  width: 100%;
  min-width: 0;
  max-width: 720px;
  margin: 0 auto;
  font-size: 16.5px;
  line-height: 1.85;
  color: var(--color-text);
  word-break: break-word;
  overflow-wrap: break-word;
}

/* 正文子树统一落文楷（覆盖 md-editor 库默认值），排除代码与代码块头栏 */
.post-prose :deep(.md-editor-preview *) {
  font-family: var(--font-kai);
}

.post-prose :deep(.md-editor-preview) code,
.post-prose :deep(.md-editor-preview) pre,
.post-prose :deep(.md-editor-preview) kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.post-prose :deep(.md-editor-code-head) {
  font-family: var(--font-ui);
}

.post-prose :deep(.md-editor-preview > *:last-child) {
  margin-bottom: 0;
}

.post-prose :deep(.md-editor-preview p) {
  margin: 0 0 16px;
}

/* 各级标题：清晰字阶，h2 用发丝底线作为章节锚点，h3 回归纯净粗体避免层级倒挂 */
.post-prose :deep(.md-editor-preview h1),
.post-prose :deep(.md-editor-preview h2),
.post-prose :deep(.md-editor-preview h3),
.post-prose :deep(.md-editor-preview h4) {
  font-family: var(--font-kai);
  font-weight: 700;
  line-height: 1.42;
  color: var(--color-heading);
  border-bottom: 0;
  padding-bottom: 0;
  /* 目录锚点跳转时让开吸顶导航栏（原生锚点与 scrollIntoView 都认它） */
  scroll-margin-top: 96px;
}

.post-prose :deep(.md-editor-preview h1) { font-size: 28px; margin: 40px 0 16px; }
.post-prose :deep(.md-editor-preview h2) {
  font-size: 25px;
  margin: 42px 0 16px;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(var(--color-primary-rgb), 0.18);
}
.post-prose :deep(.md-editor-preview h3) {
  font-size: 20px;
  margin: 30px 0 12px;
}
.post-prose :deep(.md-editor-preview h4) {
  font-size: 17.5px;
  margin: 24px 0 10px;
  color: var(--color-primary-hover);
}
.post-prose :deep(.md-editor-preview > h1:first-child),
.post-prose :deep(.md-editor-preview > h2:first-child) { margin-top: 0; }

/* 正文首块标题与文章标题重复时隐藏（判据见脚本 hideLeadTitle） */
.post-prose.hide-lead-title :deep(.md-editor-preview > h1:first-child) {
  display: none;
}

.post-prose :deep(.md-editor-preview a) {
  color: var(--color-primary);
  text-decoration: none;
  border-bottom: 1px solid rgba(var(--color-primary-rgb), 0.35);
  overflow-wrap: anywhere;
  transition: color 0.2s ease, border-color 0.2s ease;
}

.post-prose :deep(.md-editor-preview a:hover) {
  color: var(--color-primary-hover);
  border-bottom-color: var(--color-primary-hover);
}

/* 文楷粗体与常规体笔画差异柔和，叠加一层极轻的暖金底衬帮读者一眼抓住重点 */
.post-prose :deep(.md-editor-preview strong) {
  font-weight: 700;
  color: var(--color-heading);
  padding: 0 1px;
  border-radius: 2px;
  background: linear-gradient(transparent 62%, rgba(var(--color-gold-rgb), 0.28) 62%);
}

.post-prose :deep(.md-editor-preview h1 strong),
.post-prose :deep(.md-editor-preview h2 strong),
.post-prose :deep(.md-editor-preview h3 strong),
.post-prose :deep(.md-editor-preview h4 strong) {
  padding: 0;
  background: none;
}

.post-prose :deep(.md-editor-preview ul),
.post-prose :deep(.md-editor-preview ol) {
  margin: 0 0 18px;
  padding-left: 2em;
}

.post-prose :deep(.md-editor-preview li) {
  margin: 6px 0;
  line-height: 1.82;
}

.post-prose :deep(.md-editor-preview li::marker) {
  color: var(--color-primary);
}

.post-prose :deep(.md-editor-preview blockquote) {
  margin: 0 0 18px;
  padding: 13px 18px;
  border-left: 3px solid rgba(var(--color-gold-rgb), 0.8);
  border-radius: 0 var(--radius-media) var(--radius-media) 0;
  background: rgba(var(--color-gold-rgb), 0.08);
  color: var(--color-heading);
}

.post-prose :deep(.md-editor-preview blockquote p:last-child) {
  margin-bottom: 0;
}

.post-prose :deep(.md-editor-preview hr) {
  height: 1px;
  margin: 30px 0;
  border: 0;
  background: rgba(var(--color-primary-rgb), 0.18);
}

/* 行内代码：:not(pre) > code 把块级代码排除在外 —— 否则这里的 padding
   会盖掉库给「显示行号」留的 49px 左内边距（块级代码在下面单独覆盖） */
.post-prose :deep(.md-editor-preview :not(pre) > code) {
  font-size: 0.88em;
  padding: 1.5px 6px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.18);
  border-radius: var(--radius-control);
  background: rgba(var(--color-primary-rgb), 0.09);
  color: var(--color-heading);
}

/* 代码块：只有一层浅底 + 一条头栏发丝线，不再叠卡片阴影 */
.post-prose :deep(.md-editor-code) {
  max-width: 100%;
  margin: 20px 0;
  border-radius: var(--radius-media);
  overflow: hidden;
  background: var(--bg-code);
}

.post-prose :deep(.md-editor-code-head) {
  padding: 8px 12px;
  border-bottom: 1px solid rgba(var(--color-primary-rgb), 0.12);
  border-radius: 0;
  background: transparent;
  color: var(--color-muted);
}

.post-prose :deep(.md-editor-code pre) {
  max-width: 100%;
  margin: 0;
  overflow-x: auto;
  background: transparent;
}

/* code.hljs 的底色来自 hljs 主题 css（github / atomOneDark 各写死一份），
   这里连同文字色一起收归站点令牌；行号留白等库内布局（padding）保持不动 */
.post-prose :deep(.md-editor-code code) {
  font-size: 13.5px;
  line-height: 1.7;
  border-radius: 0;
  background: transparent;
  color: var(--color-heading);
}

/* 表格只要行分隔线，不要竖线与外框 */
.post-prose :deep(.md-editor-preview table) {
  width: 100%;
  margin: 0 0 18px;
  border-collapse: collapse;
  font-size: 15px;
}

.post-prose :deep(.md-editor-preview th),
.post-prose :deep(.md-editor-preview td) {
  padding: 8px 12px;
  border: 0;
  border-bottom: 1px solid rgba(var(--color-primary-rgb), 0.15);
  text-align: left;
}

.post-prose :deep(.md-editor-preview thead th) {
  background: rgba(var(--color-primary-rgb), 0.08);
  font-weight: 700;
  color: var(--color-heading);
}

.post-prose :deep(.md-editor-preview img) {
  border-radius: var(--radius-media);
}

/* 正文图片渐进式柔焦占位（由 utils/proseImgEnhance.ts 原地包裹，保留点击放大预览） */
.post-prose :deep(.prose-img-frame) {
  position: relative;
  display: block;
  max-width: 100%;
  margin: 14px auto;
  overflow: hidden;
  border-radius: var(--radius-media);
}

.post-prose :deep(.prose-img-frame.is-placeholder) {
  width: 100%;
  min-height: 140px;
  background: rgba(var(--color-primary-rgb), 0.06);
}

.post-prose :deep(.prose-img-frame.is-thumb-only) {
  width: 100%;
  background: rgba(var(--color-primary-rgb), 0.06);
}

.post-prose :deep(.prose-img-thumb) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  margin: 0;
  object-fit: cover;
  border-radius: 0;
  opacity: 0;
  filter: blur(4px);
  transform: scale(1.04);
  transition: opacity 0.25s ease, filter 0.35s ease, transform 0.35s ease;
  pointer-events: none;
}

.post-prose :deep(.prose-img-thumb.is-ready) {
  opacity: 1;
}

.post-prose :deep(.prose-img-frame.is-hi-failed .prose-img-thumb) {
  filter: none;
  transform: none;
}

.post-prose :deep(.prose-img-frame.is-hi-done .prose-img-thumb) {
  opacity: 0;
  filter: none;
  transform: none;
}

.post-prose :deep(.prose-img-frame > .prose-img-hi) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  margin: 0;
  object-fit: cover;
  opacity: 0;
  filter: blur(6px);
  transition:
    opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1),
    filter 0.65s cubic-bezier(0.22, 1, 0.36, 1);
}

.post-prose :deep(.prose-img-frame > .prose-img-hi.is-instant) {
  filter: blur(3px);
  transition:
    opacity 0.28s ease-out,
    filter 0.28s ease-out;
}

.post-prose :deep(.prose-img-frame > .prose-img-hi.is-ready) {
  opacity: 1;
  filter: blur(0px);
}

.post-prose :deep(.prose-img-frame.is-hi-done > .prose-img-hi) {
  position: relative;
  width: auto;
  max-width: 100%;
  height: auto;
  margin: 0 auto;
  object-fit: initial;
  filter: none;
}

@media (prefers-reduced-motion: reduce) {
  .post-prose :deep(.prose-img-thumb),
  .post-prose :deep(.prose-img-frame > .prose-img-hi) {
    transition: none;
  }

  .post-prose :deep(.prose-img-frame > .prose-img-hi.is-ready) {
    filter: none;
  }
}

.post-prose :deep(.md-editor-preview figure) {
  margin: 0 0 18px;
}

/* 数学公式：长块级公式支持横向滚动，避免撑破手机端卡片；行内公式跟随正文色 */
.post-prose :deep(.md-editor-preview .katex-display) {
  margin: 1.1em 0;
  padding: 0.45em 0.25em;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
}

.post-prose :deep(.md-editor-preview .katex) {
  font-size: 1.04em;
  color: inherit;
}

/* ========== 版权与许可协议卡片 ========== */
.post-copyright {
  position: relative;
  overflow: hidden;
  padding: 20px 26px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg-strong);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
}

.post-copyright__content {
  position: relative;
  z-index: 1;
}

.post-copyright__title {
  margin: 0;
  font-family: var(--font-kai);
  font-size: 19px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--color-heading);
}

.post-copyright__link-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  margin-top: 6px;
}

.post-copyright__link {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  color: var(--color-muted);
  text-decoration: none;
  transition: color 0.18s ease;
}

.post-copyright__link:hover {
  color: var(--color-primary);
}

.post-copyright__copy {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-control);
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
  font-size: 13px;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}

.post-copyright__copy:hover {
  background: var(--color-primary);
  color: #fff;
}

.post-copyright__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 28px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--border-divider);
}

.post-copyright__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.post-copyright__label {
  font-family: var(--font-ui);
  font-size: 11px;
  color: var(--color-muted);
}

.post-copyright__value {
  font-family: var(--font-ui);
  font-size: 13px;
  font-weight: 600;
  color: var(--color-heading);
  text-decoration: none;
}

.post-copyright__value--link:hover {
  color: var(--color-primary);
}

.post-copyright__watermark {
  position: absolute;
  top: 50%;
  right: -34px;
  z-index: 0;
  width: 176px;
  height: 176px;
  color: var(--color-primary);
  opacity: 0.08;
  transform: translateY(-50%);
  pointer-events: none;
}

/* ========== 文末上下篇：列表同款富卡片（封面 + 标签 + 标题 + 摘要） ========== */
.chapter-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.chapter-row.is-single {
  grid-template-columns: minmax(0, 1fr);
}

.chapter-link {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  text-decoration: none;
  color: inherit;
  transition: transform 0.28s var(--ease-standard), background 0.24s ease, box-shadow 0.24s ease;
}

.chapter-link:hover {
  transform: translateY(-2px);
  background: var(--glass-bg-strong);
  box-shadow: var(--glass-shadow-hover);
}

.chapter-link.next .chapter-top {
  flex-direction: row-reverse;
  justify-content: space-between;
}

.chapter-link.next .chapter-body {
  text-align: right;
}

.chapter-thumb {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: var(--radius-media);
  background: rgba(var(--color-primary-rgb), 0.08);
}

.chapter-thumb__media {
  transition: transform 0.55s var(--ease-standard);
}

.chapter-link:hover .chapter-thumb__media {
  transform: scale(1.05);
}

.chapter-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  padding: 0 4px 4px;
}

.chapter-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.chapter-label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-family: var(--font-ui);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--color-primary);
}

.chapter-arrow {
  font-size: 14px;
}

.chapter-date {
  margin-left: auto;
  font-family: var(--font-ui);
  font-size: 11px;
  color: var(--color-muted);
}

.chapter-link.next .chapter-date {
  margin-left: 0;
  margin-right: auto;
}

.chapter-title {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-family: var(--font-kai);
  font-size: 16.5px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--color-heading);
  transition: color 0.2s ease;
}

.chapter-summary {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--color-muted);
}

.chapter-link:hover .chapter-title {
  color: var(--color-primary-hover);
}

.chapter-row.is-single .chapter-link {
  flex-direction: row;
  align-items: center;
  gap: 14px;
  padding: 12px;
}

.chapter-row.is-single .chapter-thumb {
  flex: 0 0 180px;
  width: 180px;
  aspect-ratio: 16 / 10;
}

.chapter-row.is-single .chapter-body {
  flex: 1;
  padding: 0;
}

/* ========== 文末分享条 ========== */
.share-banner {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px 20px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
}

.share-banner__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 52px;
  height: 52px;
  border-radius: 4px;
  background: rgba(var(--color-primary-rgb), 0.14);
  color: var(--color-primary);
  font-size: 26px;
}

.share-banner__text {
  flex: 1;
  min-width: 0;
}

.share-banner__title {
  margin: 0;
  font-family: var(--font-ui);
  font-size: 16px;
  font-weight: 700;
  color: var(--color-heading);
}

.share-banner__desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--color-text);
}

.share-banner__btn {
  flex-shrink: 0;
  padding: 12px 28px;
  border: none;
  border-radius: 3px;
  background: rgba(var(--color-primary-rgb), 0.16);
  color: var(--color-primary-hover);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease;
}

.share-banner__btn:hover {
  background: rgba(var(--color-primary-rgb), 0.28);
}

/* ========== 右侧目录：玻璃卡 + 当前项高亮 ========== */
.toc-sidebar {
  position: sticky;
  top: 84px;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  max-height: calc(100vh - 112px);
  padding: 14px 10px 12px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
}

.toc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 4px 8px 6px;
}

.toc-label {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-family: var(--font-kai);
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-heading);
}

.toc-tools {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.toc-count {
  font-family: var(--font-ui);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
  opacity: 0.85;
}

.toc-toggle-all {
  padding: 2px 7px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.16);
  border-radius: 999px;
  background: rgba(var(--color-primary-rgb), 0.05);
  font-family: var(--font-ui);
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--color-muted);
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.toc-toggle-all:hover {
  border-color: rgba(var(--color-primary-rgb), 0.34);
  background: rgba(var(--color-primary-rgb), 0.12);
  color: var(--color-primary-hover);
}

.toc-icon {
  font-size: 15px;
  opacity: 0.8;
}

/* 滚动视口与内容轨道分离：.toc-list::before 才能随完整目录高度延伸不断轨 */
.toc-scroll {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: rgba(var(--color-primary-rgb), 0.24) transparent;
}

.toc-scroll::-webkit-scrollbar {
  width: 4px;
}

.toc-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.toc-scroll::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(var(--color-primary-rgb), 0.22);
}

.toc-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(var(--color-primary-rgb), 0.38);
}

.toc-scroll.has-fade-top {
  -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 22px, #000 100%);
  mask-image: linear-gradient(180deg, transparent 0, #000 22px, #000 100%);
}

.toc-scroll.has-fade-bottom {
  -webkit-mask-image: linear-gradient(180deg, #000 0, #000 calc(100% - 26px), transparent 100%);
  mask-image: linear-gradient(180deg, #000 0, #000 calc(100% - 26px), transparent 100%);
}

.toc-scroll.has-fade-top.has-fade-bottom {
  -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 22px, #000 calc(100% - 26px), transparent 100%);
  mask-image: linear-gradient(180deg, transparent 0, #000 22px, #000 calc(100% - 26px), transparent 100%);
}

.toc-list {
  position: relative;
  list-style: none;
  margin: 0;
  padding: 2px 2px 4px 12px;
}

/* 贯穿完整目录高度的一根连续细轨道，滚到底也不断线 */
.toc-list::before {
  content: '';
  position: absolute;
  top: 6px;
  bottom: 6px;
  left: 3px;
  width: 1.5px;
  border-radius: 999px;
  background: var(--border-divider);
  pointer-events: none;
}

.toc-section {
  margin: 0;
}

.toc-section + .toc-section .toc-item.depth-0 .toc-link {
  margin-top: 6px;
}

.toc-item {
  position: relative;
  margin: 0;
}

.toc-item--root {
  display: flex;
  align-items: center;
  gap: 2px;
}

.toc-item--root .toc-link {
  flex: 1;
  min-width: 0;
}

.toc-chevron {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--color-muted);
  font-size: 15px;
  opacity: 0.72;
  cursor: pointer;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease, color 0.18s ease, opacity 0.18s ease;
}

.toc-chevron:hover {
  background: rgba(var(--color-primary-rgb), 0.08);
  color: var(--color-primary-hover);
  opacity: 1;
}

.toc-chevron.is-open {
  transform: rotate(90deg);
}

.toc-children {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  transition: grid-template-rows 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
}

.toc-children.is-collapsed {
  grid-template-rows: 0fr;
  opacity: 0;
}

.toc-children-inner {
  list-style: none;
  margin: 0 0 0 -12px;
  padding: 0 0 0 12px;
  overflow: hidden;
  min-height: 0;
  visibility: visible;
  transition: visibility 0.24s;
}

.toc-children.is-collapsed .toc-children-inner {
  visibility: hidden;
}

.toc-link {
  position: relative;
  display: block;
  padding: 5px 8px;
  border-radius: var(--radius-control);
  font-family: var(--font-ui);
  font-size: 12px;
  line-height: 1.48;
  color: var(--color-muted);
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 0.2s ease, color 0.2s ease;
}

/* 主章节：靠字号、字重与段距自然成组，不画碎线 */
.toc-item.depth-0 .toc-link {
  font-family: var(--font-kai);
  font-size: 13px;
  font-weight: 700;
  color: var(--color-heading);
}

/* 子层级只用纯净缩进 + 字色阶表达嵌套 */
.toc-item.depth-1 .toc-link {
  padding-left: 16px;
  font-size: 12px;
  font-weight: 500;
  color: var(--color-text);
}

.toc-item.depth-2 .toc-link {
  padding-left: 28px;
  font-size: 11.5px;
  font-weight: 400;
  color: var(--color-muted);
}

.toc-item.depth-3 .toc-link {
  padding-left: 40px;
  font-size: 11px;
  font-weight: 400;
  color: var(--color-muted);
  opacity: 0.9;
}

.toc-item .toc-link:hover {
  background: rgba(var(--color-primary-rgb), 0.06);
  color: var(--color-primary-hover);
}

/* 当前活动项（或已手动折叠章节的父标题）：柔和底色 + 贴合连续轨道的暖金小短条 */
.toc-item .toc-link.active,
.toc-item .toc-link.is-active-parent {
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary-hover);
  font-weight: 600;
}

.toc-item .toc-link.active::before,
.toc-item .toc-link.is-active-parent::before {
  content: '';
  position: absolute;
  left: -10px;
  top: 7px;
  bottom: 7px;
  width: 3px;
  border-radius: 999px;
  background: var(--color-gold);
}

@media (prefers-reduced-motion: reduce) {
  .toc-chevron,
  .toc-children,
  .toc-children-inner {
    transition: none;
  }
}

.toc-empty {
  margin: 0;
  padding: 0 6px 4px;
  font-size: 11.5px;
  color: var(--color-muted);
}

/* ========== 响应式 ========== */
@media (max-width: 1024px) {
  .detail-container {
    width: calc(100% - 32px);
  }

  .article-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .toc-sidebar {
    display: none;
  }
}

@media (max-width: 768px) {
  .article-head {
    padding: 84px 0 16px;
  }

  .post-title {
    font-size: 25px;
  }

  .article-meta {
    gap: 4px 9px;
    font-size: 11.5px;
  }

  .article-sheet {
    padding: 22px 18px 28px;
  }

  .post-prose :deep(.md-editor-preview) {
    font-size: 16px;
    line-height: 1.85;
  }

  .post-prose :deep(.md-editor-preview h1) { font-size: 22px; }
  .post-prose :deep(.md-editor-preview h2) { font-size: 20px; }
  .post-prose :deep(.md-editor-preview h3) { font-size: 17px; }

  .chapter-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .chapter-row.is-single .chapter-link {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding: 10px;
  }

  .chapter-row.is-single .chapter-thumb {
    flex: none;
    width: 100%;
    aspect-ratio: 16 / 9;
  }

  .chapter-link.next .chapter-body {
    text-align: left;
  }

  .chapter-link.next .chapter-top {
    flex-direction: row;
    justify-content: flex-start;
  }

  .chapter-link.next .chapter-date {
    margin-left: auto;
    margin-right: 0;
  }
}

@media (max-width: 480px) {
  .detail-container {
    width: calc(100% - 28px);
  }

  .share-banner {
    gap: 12px;
    padding: 14px 16px;
  }

  .share-banner__icon {
    width: 44px;
    height: 44px;
    border-radius: 3px;
    font-size: 22px;
  }

  .share-banner__btn {
    padding: 10px 20px;
  }
}
</style>
