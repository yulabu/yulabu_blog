<template>
  <GlassPanel ref="panelEl" as="section" class="post-list">
    <div class="header">
      <div class="header-copy">
        <span class="header-kicker">{{ headerKicker }}</span>
        <div class="header-main">
          <span class="icon-shell">
            <AppIcon icon="material-symbols:article-outline" class="icon" />
          </span>
          <h3 class="section-title">{{ sectionTitle }}</h3>
        </div>
      </div>
      <div class="header-actions">
        <span class="count" v-if="total !== null">
          <strong>{{ total }}</strong>
          <span>篇文章</span>
        </span>
        <button v-if="hasFilter" class="clear-btn" @click="onClear">
          <AppIcon icon="material-symbols:close" class="clear-icon" />
          <span>清除筛选</span>
        </button>
      </div>
    </div>
    <Skeleton v-if="loading" variant="row" :count="3" />
    <ContentState
      v-else-if="error"
      kind="error"
      size="compact"
      retry-text="重新加载"
      @retry="fetchPosts"
    >
      {{ error }}
    </ContentState>
    <ContentState
      v-else-if="!posts.length"
      kind="empty"
      size="compact"
      icon="material-symbols:description-outline"
    >
      {{ emptyText }}
    </ContentState>
    <div v-else class="posts-stack">
      <a
        v-for="(post, index) in posts"
        :key="post.id"
        class="post-card"
        :class="index === featuredIndex ? 'post-card--featured' : 'post-card--compact'"
        :href="`/post/${post.id}`"
        @click="markPostSplash(post)"
      >
        <div class="post-cover" :class="{ 'is-empty': !post.cover }">
          <!-- 封面按卡片大小分档：大图卡（featuredIndex，手机显示 326px / 桌面最高 640px）用原图。
               小图卡靠 srcset 自选——桌面它只有 182px 宽，取后端已有的 400px 缩略图（2x/3x 屏都够）；
               手机它满铺成 300–684px 宽，400px 缩略图会被放大到 1.5–3 倍发虚，故取原图。
               coverThumb 为空（外链封面、没有 image 记录的老数据）时不发 srcset，回退原图。
               首图是报告里的 LCP 元素：eager + fetchpriority=high 消除 690ms 发现延迟。 -->
          <img
            v-if="post.cover"
            :src="index === featuredIndex ? post.cover : (post.coverThumb || post.cover)"
            :srcset="index === featuredIndex ? undefined : compactSrcset(post)"
            :sizes="index === featuredIndex ? undefined : COMPACT_SIZES"
            :alt="post.title"
            :loading="index === featuredIndex ? 'eager' : 'lazy'"
            :fetchpriority="index === featuredIndex ? 'high' : undefined"
            decoding="async"
          />
          <AppIcon v-else icon="material-symbols:article-outline" class="cover-empty-icon" />
          <span class="cover-wash"></span>
          <div class="cover-topline">
            <span class="post-index">{{ formatIndex(index) }}</span>
            <span v-if="post.category" class="cover-tag">{{ post.category.name }}</span>
          </div>
          <!-- 标签与标题同属一个底部文案块：标题换行时整块一起上移，
               避免两个独立 bottom 定位在长标题下互相压住 -->
          <div v-if="index === featuredIndex" class="featured-copy">
            <span class="featured-label">
              <AppIcon icon="material-symbols:auto-awesome" />
              最近更新
            </span>
            <h4 class="featured-title">{{ post.title }}</h4>
          </div>
          <span class="cover-arrow">
            <AppIcon icon="material-symbols:arrow-outward-rounded" />
          </span>
        </div>
          <div class="post-body">
          <div v-if="index === featuredIndex" class="featured-kicker">
            <span>FEATURED NOTE</span>
            <i></i>
          </div>
          <h4 v-else class="title">{{ post.title }}</h4>
          <p v-if="post.summary" class="excerpt">{{ post.summary }}</p>
          <div class="meta">
            <span class="author">
              <AppIcon icon="material-symbols:person-outline" />
              {{ post.author }}
            </span>
            <span class="date">
              <AppIcon icon="material-symbols:schedule-outline" />
              {{ formatDate(post.createdAt) }}
              <span class="date-time">{{ formatTime(post.createdAt) }}</span>
            </span>
            <span class="read-more">
              阅读全文
              <AppIcon icon="material-symbols:arrow-forward-rounded" />
            </span>
          </div>
          <!-- 手机端满铺卡的底部药丸行（桌面端 display:none——分类已在封面右上角）。
               列表接口没有多标签，只有单个 category，第二枚用同一 VO 里的 viewCount 补足 -->
          <div v-if="post.category || post.viewCount" class="card-tags">
            <span v-if="post.category" class="card-tag">{{ post.category.name }}</span>
            <span v-if="post.viewCount" class="card-tag">
              <AppIcon icon="material-symbols:visibility-outline" />
              {{ post.viewCount }}
            </span>
          </div>
        </div>
      </a>
    </div>

    <!-- 翻页：只有一页时不渲染。分页状态与取数都留在本组件内，
         不必往 HomeView 传状态（那要凭空多一层 props/emit 管路） -->
    <Pagination
      v-if="totalPages > 1"
      :page="page"
      :totalPages="totalPages"
      @update:page="onPageChange"
    />
  </GlassPanel>
</template>
<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { formatDate, formatTime } from '@/utils/date'
import { getPosts, POSTS_PAGE_SIZE as PAGE_SIZE } from '@/api/post'
import { markPostSplash } from '@/utils/postSplash'
import { createSilentSync, listFingerprint } from '@/utils/liveData'
import ContentState from '@/components/ui/ContentState.vue'
import GlassPanel from '@/components/ui/GlassPanel.vue'
import Pagination from '@/components/ui/Pagination.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

// 小卡封面的原图/缩略图二选一：sizes 描述卡片自身的显示宽度（桌面左右分栏时封面固定
// 182px 宽；手机满铺卡约 83–89vw，取 88vw 作单一近似），候选给「缩略图 400w + 原图」，
// 由浏览器按 DPR 自行挑。原图真实宽度拿不到（VO 不吐），1600w 只是"大候选"的名义值：
// 宁可多取一点也不会取小，桌面 182px/2x 仍命中 400w 缩略图
const COMPACT_SIZES = '(max-width: 768px) 88vw, 182px'
function compactSrcset(post) {
  if (!post.coverThumb || post.coverThumb === post.cover) return undefined
  return `${post.coverThumb} 400w, ${post.cover} 1600w`
}

const props = defineProps({
  categoryId: {
    type: Number,
    default: null
  },
  searchQuery: {
    type: String,
    default: ''
  },
  // 构建期烘焙的首屏数据（index.astro 注入），页面必定传入（取数失败传空对象）。
  // 不写 default：Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
  // （报 "has no default export"），故此处无 default 并在下方兜底
  initialData: {
    type: Object
  }
})

const emit = defineEmits(['clear', 'loaded'])

const baked = props.initialData || {}
// 有烘焙数据就直接渲染 → 预渲染 HTML 里就有文章，首屏不闪「加载中」
const posts = ref(baked.posts || [])
const total = ref(baked.total ?? 0)
const loading = ref(!posts.value.length)
// 客户端取数失败：就地渲染失败态（可重试），不再只用一句 toast 打发
const error = ref('')
// 分页状态。初值全部取自烘焙数据（index.astro 注入的第 1 页），
// SSR 与客户端首帧一致 → 无水合差异，分页控件也能直接印进预渲染 HTML
const page = ref(1)
const totalPages = ref(baked.totalPages ?? 1)
// 翻页后要把列表面板滚回视野（首页顶部是整屏 Hero，不能像日记页那样 scrollTo(0)）
const panelEl = ref(null)
// 请求令牌：挂载首取（无筛选）、翻页、搜索词/分类变化的重取彼此存在竞态，
// 只采纳最后一次请求的结果，防止过期响应覆盖过滤结果
let fetchToken = 0

// 大图卡只出现在第 1 页：它身上写着「最近更新 / FEATURED NOTE」，
// 而第 2 页起的第一篇并不是最新文章，照旧渲染这两个标签就是假信息
const featuredIndex = computed(() => (page.value === 1 ? 0 : -1))

// 编号跨页连续（第 2 页是 09–16），而不是每页都从 01 重来
function formatIndex(index) {
  return String((page.value - 1) * PAGE_SIZE + index + 1).padStart(2, '0')
}

const hasFilter = computed(() => props.categoryId !== null || props.searchQuery !== '')

const headerKicker = computed(() => {
  if (props.searchQuery) return 'SEARCH / RESULT'
  if (props.categoryId) return 'CATEGORY / NOTES'
  return 'YULABU / JOURNAL'
})

const sectionTitle = computed(() => {
  if (props.searchQuery) return `搜索结果：${props.searchQuery}`
  if (props.categoryId) return '分类文章'
  return '最新文章'
})

const emptyText = computed(() => {
  if (props.searchQuery) return '没有找到相关文章'
  if (props.categoryId) return '该分类暂无文章'
  return '暂无文章'
})

// 水合后静默对账：构建期烘焙的数据可能已过期（本项目约定发新文章无需重新构建）
const silentSync = createSilentSync({
  baked: listFingerprint(baked.posts, baked.total),
  load: () => getPosts(1, PAGE_SIZE),
  key: (data) => listFingerprint(data.posts, data.total),
  apply: (data) => {
    // 对账期间用户可能已选中标签、发起搜索或翻页，别用「无筛选的第 1 页」覆盖当前视图
    if (hasFilter.value || page.value !== 1) return
    posts.value = data.posts
    total.value = data.total
    // 页数也要更新：新建的文章可能让第 1 页之外多出一页
    totalPages.value = Math.max(1, data.totalPages || 1)
  }
})

async function fetchPosts() {
  const token = ++fetchToken
  // 取数期间页码可能又变（连点翻页），先固化本次要取的页
  const target = page.value
  // 仅在没有任何内容可展示时才进入加载态：翻页/切换标签/搜索时保留旧列表，
  // 避免整块闪成「加载中」再闪回来
  if (!posts.value.length) loading.value = true
  error.value = ''
  try {
    const data = await getPosts(target, PAGE_SIZE, props.categoryId, props.searchQuery || undefined)
    if (token !== fetchToken) return
    const lastPage = Math.max(1, data.totalPages || 1)
    if (target > lastPage) {
      // 期间文章被删/筛选收窄，目标页已不存在：退回最后一页（watch(page) 会重新取数）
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
  // GlassPanel 是组件，取它的根元素
  const el = panelEl.value?.$el ?? panelEl.value
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function onClear() {
  emit('clear')
}

onMounted(() => {
  if (posts.value.length) {
    // 首屏已是真实内容：立即放行加载遮罩，且只在未筛选时对账
    // （筛选态交给 watch 正常拉取）
    emit('loaded')
    if (!hasFilter.value) silentSync()
  } else {
    fetchPosts()
  }
})

watch(page, fetchPosts)

// 标签/搜索变化一律回第 1 页（第 3 页筛出 2 篇还停在第 3 页就是空列表）。
// 页码本身就变了的情况交给 watch(page) 取数，避免重复发一次请求
watch(() => [props.categoryId, props.searchQuery], () => {
  if (page.value !== 1) page.value = 1
  else fetchPosts()
}, { deep: true })
</script>
<style scoped>
.post-list {
  width: 100%;
  padding: 26px 22px 24px;
  border: 1px solid var(--border-light);
  border-radius: 4px;
  box-shadow: 0 12px 32px var(--shadow-color);
  background: linear-gradient(145deg, var(--bg-card-strong), var(--bg-card));
  backdrop-filter: blur(18px);
  display: flex;
  flex-direction: column;
  gap: 18px;
  /* 翻页后滚动到本面板：让开 56px 固定 Navbar（与全站 top:96px 的约定同值） */
  scroll-margin-top: 96px;
}

/* 面板自身有 18px gap，分页再自带 16px 上内边距会显得松 */
.post-list :deep(.pagination) {
  padding-top: 2px;
}

.header {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--border-divider);
}

.header::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: -1px;
  width: 72px;
  height: 2px;
  border-radius: 2px;
  background: var(--color-primary);
}

.header-copy {
  min-width: 0;
}

.header-kicker {
  display: block;
  margin-bottom: 7px;
  color: var(--color-muted);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .18em;
  line-height: 1;
}

.header-main {
  display: flex;
  align-items: center;
  gap: 10px;
}

.icon-shell {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 1px solid rgba(var(--color-primary-rgb), .16);
  border-radius: 3px;
  background: rgba(var(--color-primary-rgb), .1);
  box-shadow: inset 0 1px 0 var(--border-light);
}

.icon {
  color: var(--color-primary);
  font-size: 21px;
}

.section-title {
  min-width: 0;
  overflow: hidden;
  font-family: 'LXGW WenKai', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-weight: 700;
  color: var(--color-heading);
  font-size: 21px;
  line-height: 1.25;
  letter-spacing: .06em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-shrink: 0;
  gap: 8px;
}

.count {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 7px 11px;
  border: 1px solid rgba(var(--color-accent-rgb), .18);
  border-radius: 3px;
  background: rgba(var(--color-accent-rgb), .09);
  color: var(--color-text);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 11px;
  white-space: nowrap;
}

.count strong {
  color: var(--color-heading);
  font-size: 17px;
  line-height: 1;
}

.clear-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid rgba(var(--color-primary-rgb), .14);
  border-radius: 3px;
  background: rgba(var(--color-primary-rgb), .08);
  color: var(--color-text);
  font-size: 11px;
  padding: 8px 10px;
  cursor: pointer;
  transition: background .2s ease, color .2s ease, border-color .2s ease;
}

.clear-btn:hover {
  border-color: rgba(var(--color-primary-rgb), .28);
  background: rgba(var(--color-primary-rgb), .17);
  color: var(--color-heading);
}

.clear-icon {
  font-size: 14px;
}

.posts-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.post-card {
  position: relative;
  display: block;
  overflow: hidden;
  border: 1px solid rgba(var(--color-accent-rgb), .2);
  border-radius: 4px;
  background: linear-gradient(145deg,
      var(--bg-glass-start),
      var(--bg-glass-mid) 58%,
      var(--bg-glass-end));
  box-shadow: 0 6px 16px rgba(0, 0, 0, .06);
  backdrop-filter: blur(14px);
  cursor: pointer;
  text-decoration: none;
  color: inherit;
  transition: transform .25s ease, border-color .25s ease, box-shadow .25s ease;
}

.post-card:hover {
  border-color: rgba(var(--color-primary-rgb), .4);
  box-shadow: 0 12px 26px var(--shadow-color);
  transform: translateY(-3px);
}

.post-cover {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1.9 / 1;
  overflow: hidden;
  background: linear-gradient(135deg,
      rgba(var(--color-primary-rgb), .17),
      rgba(var(--color-accent-rgb), .13));
}

.post-cover img {
  z-index: 0;
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  /* 封面 404 时浏览器会把 alt 文本按原始样式画在图片框里（标题又长又黑，
     窄屏上还会压到下面的浮层文字）；标题在卡片里本就另有渲染，这里隐掉即可 */
  color: transparent;
  transition: transform .6s cubic-bezier(.2, .7, .2, 1), filter .3s ease;
}

.post-card:hover .post-cover img {
  filter: saturate(1.08);
  transform: scale(1.045);
}

.cover-wash {
  position: absolute;
  z-index: 1;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(10, 30, 22, .04) 20%, rgba(8, 27, 20, .8) 100%);
}

.post-cover.is-empty::before,
.post-cover.is-empty::after {
  content: '';
  position: absolute;
  z-index: 2;
  pointer-events: none;
  border: 1px solid rgba(var(--color-primary-rgb), .24);
}

.post-cover.is-empty::before {
  width: 66%;
  aspect-ratio: 1;
  border-radius: 50%;
  transform: translate(28%, -18%) rotate(18deg);
}

.post-cover.is-empty::after {
  width: 42%;
  height: 62%;
  left: 10%;
  bottom: -22%;
  border-radius: 28px;
  transform: rotate(32deg);
}

.post-cover.is-empty .cover-wash {
  background: linear-gradient(135deg,
      rgba(var(--color-primary-rgb), .2),
      rgba(var(--color-accent-rgb), .2) 55%,
      rgba(var(--color-heading-rgb, 45, 90, 65), .3));
}

.cover-empty-icon {
  position: relative;
  z-index: 3;
  color: rgba(var(--color-primary-rgb), .48);
  font-size: 54px;
  filter: drop-shadow(0 2px 8px rgba(255, 255, 255, .2));
}

.cover-topline {
  position: absolute;
  z-index: 4;
  top: 14px;
  right: 14px;
  left: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.post-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 23px;
  padding: 0 7px;
  border: 1px solid rgba(255, 255, 255, .35);
  border-radius: 3px;
  background: rgba(12, 42, 29, .26);
  color: rgba(255, 255, 255, .9);
  font-family: Georgia, serif;
  font-size: 11px;
  letter-spacing: .08em;
  backdrop-filter: blur(8px);
}

.cover-tag {
  max-width: 60%;
  overflow: hidden;
  padding: 5px 10px;
  border: 1px solid rgba(255, 255, 255, .36);
  border-radius: 3px;
  background: rgba(12, 42, 29, .4);
  color: rgba(255, 255, 255, .94);
  font-size: 11px;
  letter-spacing: .08em;
  text-overflow: ellipsis;
  white-space: nowrap;
  backdrop-filter: blur(8px);
}

/* 标签 + 标题共用一个锚点：换行只会把整块顶高，不会互压 */
.featured-copy {
  position: absolute;
  z-index: 4;
  right: 62px;
  bottom: 17px;
  left: 20px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.featured-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: rgba(255, 255, 255, .84);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .16em;
}

.featured-label :deep(svg) {
  font-size: 14px;
}

.featured-title {
  width: 100%;
  margin: 0;
  overflow: hidden;
  color: #fff;
  font-family: 'LXGW WenKai', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: clamp(20px, 3vw, 27px);
  font-weight: 600;
  line-height: 1.3;
  text-overflow: ellipsis;
  text-shadow: 0 2px 12px rgba(0, 0, 0, .26);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.cover-arrow {
  position: absolute;
  z-index: 5;
  right: 18px;
  bottom: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid rgba(255, 255, 255, .42);
  border-radius: 50%;
  background: rgba(12, 42, 29, .34);
  color: #fff;
  backdrop-filter: blur(8px);
  transition: background .25s ease, transform .25s ease;
}

.cover-arrow :deep(svg) {
  font-size: 18px;
}

.post-card:hover .cover-arrow {
  background: var(--color-primary);
  transform: translate(2px, -2px);
}

.post-body {
  min-width: 0;
  padding: 13px 18px 16px;
}

.featured-kicker {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 6px;
  color: var(--color-primary);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .16em;
}

.featured-kicker i {
  display: block;
  width: 36px;
  height: 1px;
  background: var(--border-divider);
}

.title {
  margin: 0 0 7px;
  overflow: hidden;
  color: var(--color-heading);
  font-family: 'LXGW WenKai', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.45;
  text-overflow: ellipsis;
  transition: color .2s ease;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.post-card:hover .title {
  color: var(--color-primary-hover);
}

.excerpt {
  margin: 0 0 13px;
  overflow: hidden;
  color: var(--color-text);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 13px;
  line-height: 1.65;
  text-overflow: ellipsis;
  opacity: .82;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.meta {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  color: var(--color-text);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 11px;
  opacity: .72;
}

.author,
.date,
.read-more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.author,
.date {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta :deep(svg) {
  flex: 0 0 auto;
  font-size: 14px;
}

/* 时分与底部药丸行都只服务手机端满铺卡（见文末 @media 768），桌面端不渲染 */
.date-time,
.card-tags {
  display: none;
}

.read-more {
  margin-left: auto;
  color: var(--color-primary);
  font-weight: 700;
  opacity: 0;
  transform: translateX(-5px);
  transition: opacity .2s ease, transform .2s ease;
}

.read-more :deep(svg) {
  font-size: 15px;
  transition: transform .2s ease;
}

.post-card:hover .read-more {
  opacity: 1;
  transform: translateX(0);
}

.post-card:hover .read-more :deep(svg) {
  transform: translateX(2px);
}

.post-card--compact {
  display: grid;
  grid-template-columns: 182px minmax(0, 1fr);
}

.post-card--compact .post-cover {
  height: 100%;
  min-height: 148px;
  aspect-ratio: auto;
  border-right: 1px solid rgba(var(--color-accent-rgb), .16);
}

.post-card--compact .cover-wash {
  background: linear-gradient(90deg, rgba(8, 27, 20, .02), rgba(8, 27, 20, .56));
}

.post-card--compact .cover-empty-icon {
  font-size: 40px;
}

.post-card--compact .cover-topline {
  top: 12px;
  right: 12px;
  left: 12px;
}

.post-card--compact .cover-tag {
  max-width: 72%;
  padding: 4px 8px;
  font-size: 10px;
}

.post-card--compact .post-body {
  display: flex;
  min-height: 148px;
  flex-direction: column;
  justify-content: center;
  padding: 16px 18px;
}

.post-card--compact .meta {
  margin-top: auto;
}

/* ============================================================
 * 手机 / 小平板：小卡由「左图右文」改为「封面满铺 + 底部文字浮层」
 * 窄屏下原布局的封面只剩 112–148px 宽、像缩略图；满铺卡让一张图铺满整卡，
 * 标题/日期/摘要/分类全部浮在图上，一屏信息更多也更好看。
 * DOM 完全不动，只靠绝对定位 + flex order 重排；桌面端（>768px）不受影响。
 * 第 1 张「最近更新」大卡不参与（它本来就是图上大标题的形态），保持原样
 * ============================================================ */
@media (max-width: 768px) {
  .post-list {
    padding: 22px 18px 20px;
    border-radius: 4px;
  }

  /* 高度由比例决定：4:3 在 390px 手机上约 247px（文字块占 ~57%）。
     min 兜住 320px 级小屏；max 保证 481–768px 下不会长成一米高的巨卡，
     宽屏时退化成横幅卡，文字块仍只占底部一半左右 */
  .post-card--compact {
    display: block;
    flex: none;
    aspect-ratio: 4 / 3;
    min-height: 208px;
    max-height: 260px;
  }

  .post-card--compact .post-cover {
    position: absolute;
    inset: 0;
    height: 100%;
    min-height: 0;
    aspect-ratio: auto;
    border-right: none;
  }

  /* 纵向遮罩：顶上留一点暗色压住编号与箭头，中段把图放出来，底部压到 .85
     （白字压在深底上仍有 9:1 以上，不必再重，重了图就没了） */
  .post-card--compact .cover-wash {
    background: linear-gradient(180deg,
        rgba(8, 27, 20, .3) 0%,
        rgba(8, 27, 20, 0) 26%,
        rgba(8, 27, 20, .5) 58%,
        rgba(6, 22, 16, .85) 100%);
  }

  /* 无封面文章的占位遮罩是另一套浅色渐变，特异性高于上面那条，
     不显式覆盖就会露出浅底 + 白字（对比度不足）；同时把占位图标顶到上半区，
     否则会与底部文字叠在一起。
     顶部那层要比有图时更重：浅绿占位底上白字的编号/箭头小片会糊掉 */
  .post-card--compact .post-cover.is-empty .cover-wash {
    background:
      linear-gradient(180deg, rgba(8, 27, 20, .46) 0%, rgba(8, 27, 20, 0) 30%, rgba(6, 22, 16, .85) 100%),
      linear-gradient(135deg,
        rgba(var(--color-primary-rgb), .2),
        rgba(var(--color-accent-rgb), .2) 55%,
        rgba(var(--color-heading-rgb, 45, 90, 65), .3));
  }

  .post-card--compact .post-cover.is-empty {
    align-items: flex-start;
    padding-top: 22px;
  }

  /* 文字块整体浮在封面底部。order 把视觉顺序排成 标题 → 日期 → 摘要 → 药丸
     （与设计稿一致；DOM 顺序是 标题 / 摘要 / 日期） */
  .post-card--compact .post-body {
    position: absolute;
    inset: auto 0 0 0;
    z-index: 5;
    display: flex;
    min-height: 0;
    flex-direction: column;
    justify-content: flex-end;
    padding: 0 14px 13px;
  }

  .post-card--compact .title {
    order: 1;
    margin: 0 0 7px;
    color: #fff;
    font-size: 17px;
    text-shadow: 0 2px 10px rgba(0, 0, 0, .5);
  }

  /* 基类的 .post-card:hover .title 特异性更高，不覆盖的话悬停/点按会让白标题变绿 */
  .post-card--compact:hover .title {
    color: #fff;
  }

  .post-card--compact .excerpt {
    order: 3;
    margin: 0 0 8px;
    color: rgba(255, 255, 255, .84);
    font-size: 12px;
    opacity: 1;
    -webkit-line-clamp: 1;
    text-shadow: 0 1px 6px rgba(0, 0, 0, .5);
  }

  .post-card--compact .meta {
    order: 2;
    margin: 0 0 6px;
    color: rgba(255, 255, 255, .92);
    opacity: 1;
  }

  /* 作者恒为站长本人，窄屏省掉；「阅读全文」让位给底部药丸行 */
  .post-card--compact .author,
  .post-card--compact .read-more {
    display: none;
  }

  /* 日期做成玻璃小片（复用 .post-index / .cover-tag 那套语言），并带上时分 */
  .post-card--compact .date {
    padding: 4px 9px 4px 7px;
    border: 1px solid rgba(255, 255, 255, .3);
    border-radius: 3px;
    background: rgba(12, 42, 29, .34);
    backdrop-filter: blur(8px);
  }

  .post-card--compact .date-time {
    display: inline;
  }

  /* 分类移到底部药丸行，封面右上角不再重复显示 */
  .post-card--compact .cover-tag {
    display: none;
  }

  .post-card--compact .card-tags {
    order: 4;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .post-card--compact .card-tag {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 62%;
    overflow: hidden;
    padding: 3px 9px;
    border: 1px solid rgba(255, 255, 255, .32);
    border-radius: 3px;
    background: rgba(12, 42, 29, .34);
    color: rgba(255, 255, 255, .94);
    font-size: 11px;
    letter-spacing: .06em;
    text-overflow: ellipsis;
    white-space: nowrap;
    backdrop-filter: blur(8px);
  }

  .post-card--compact .card-tag :deep(svg) {
    flex: 0 0 auto;
    font-size: 13px;
  }

  /* 底部整块让给文字，箭头挪到右上与编号对称 */
  .post-card--compact .cover-arrow {
    top: 11px;
    right: 12px;
    bottom: auto;
    width: 30px;
    height: 30px;
  }
}

@media (max-width: 480px) {
  .post-list {
    padding: 20px 14px 18px;
    gap: 15px;
    border-radius: 4px;
  }

  .header {
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 12px;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .section-title {
    font-size: 19px;
  }

  .post-card--featured .post-cover {
    min-height: 190px;
    aspect-ratio: 1.5 / 1;
  }

  .featured-copy {
    right: 56px;
    bottom: 15px;
    left: 16px;
  }

  .featured-title {
    font-size: 21px;
  }

  .cover-arrow {
    right: 14px;
    bottom: 14px;
    width: 32px;
    height: 32px;
  }

  /* 满铺卡的版式在 ≤768 那段已定，这里只收紧尺寸（320px 级小屏文字块要矮一点） */
  .post-card--compact {
    min-height: 196px;
  }

  .post-card--compact .post-body {
    padding: 0 12px 12px;
  }

  .post-card--compact .title {
    margin-bottom: 6px;
    font-size: 16px;
  }

  .post-card--compact .excerpt {
    margin-bottom: 7px;
  }

  /* 下面 .meta 的 10px 是给大卡那行元信息定的，浮动卡上的日期小片单独要大一档 */
  .post-card--compact .meta {
    font-size: 11px;
  }

  .post-card--compact .card-tag {
    padding: 2px 8px;
    font-size: 10px;
  }

  .post-card--compact .post-index {
    min-width: 25px;
    height: 20px;
    padding: 0 5px;
    font-size: 10px;
  }

  .post-card--compact .cover-topline {
    top: 10px;
    right: 10px;
    left: 10px;
  }

  .post-card--compact .cover-arrow {
    top: 8px;
    right: 10px;
    width: 28px;
    height: 28px;
  }

  .post-card--compact .cover-empty-icon {
    font-size: 32px;
  }

  .post-card--compact .post-cover.is-empty {
    padding-top: 16px;
  }

  .meta {
    gap: 8px;
    font-size: 10px;
  }

  .read-more {
    display: none;
  }

}
</style>
