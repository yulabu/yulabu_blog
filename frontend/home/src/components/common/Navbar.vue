<template>
  <!-- 首页全屏刊头态与常规导航二选一；Navbar 本身跨页常驻（Layout 的 transition:persist），只换壳不重建 -->
  <Transition name="nav-swap" mode="out-in">
    <button
      v-if="heroOnly"
      key="hero-index"
      class="hero-index"
      type="button"
      aria-label="打开站点目录"
      aria-controls="nav-directory"
      :aria-expanded="directoryOpen"
      @click="openDirectory"
    >
      <AppIcon icon="material-symbols:grid-view" class="hero-index__icon" />
      <span>目录</span>
    </button>

    <nav
      v-else
      key="navbar"
      class="navbar"
      :class="{ scrolled: isScrolled, 'over-banner': hasBanner && !isScrolled, 'on-dark': darkPage }"
      v-click-outside="closeAll"
      @keydown="onNavKeydown"
    >
      <div class="nav-brand">
        <!-- 首页 / 是独立封面（不挂 ClientRouter），强制整页跳转避免残留站内壳层 -->
        <a class="logo" href="/" aria-label="返回首页" data-astro-reload>Yulabu</a>
      </div>

      <div ref="navLinksRef" class="nav-links">
        <!-- 当前项胶囊：绝对定位在条目下面，跨页时左右滑动 -->
        <span ref="indicatorRef" class="nav-pill" aria-hidden="true"></span>

        <template v-for="node in NAV" :key="node.key">
          <a
            v-if="!isNavGroup(node)"
            :href="node.href"
            class="nav-link"
            :class="{ active: isNodeActive(node) }"
            :aria-current="isNodeActive(node) ? 'page' : null"
          >
            <AppIcon :icon="node.icon" class="nav-icon" />
            <span>{{ node.label }}</span>
            <!-- 占位：和分组项的 chevron 同宽，保证四项盒宽完全一致 -->
            <AppIcon
              icon="material-symbols:keyboard-arrow-down"
              class="nav-group__chev nav-leaf__spacer"
            />
          </a>

          <div
            v-else
            class="nav-group"
            :class="{ 'is-open': openGroupKey === node.key }"
            @pointerenter="onGroupEnter(node)"
            @pointerleave="onGroupLeave"
            @focusout="onGroupFocusOut"
          >
            <button
              type="button"
              class="nav-link nav-group__trigger"
              :class="{ active: isNodeActive(node) }"
              :aria-expanded="openGroupKey === node.key"
              :aria-controls="`nav-group-${node.key}`"
              @click="onGroupClick(node)"
              @focus="onGroupFocus(node)"
            >
              <AppIcon :icon="node.icon" class="nav-icon" />
              <span>{{ node.label }}</span>
              <AppIcon icon="material-symbols:keyboard-arrow-down" class="nav-group__chev" />
            </button>

            <Transition name="nav-panel">
              <NavGroupPanel
                v-if="openGroupKey === node.key"
                :id="`nav-group-${node.key}`"
                :group="node"
                :pathname="path"
                :align="panelAlign(node)"
                @close="closeGroup"
              />
            </Transition>
          </div>
        </template>
      </div>

      <div class="nav-actions">
        <div class="nav-search">
          <input
            ref="searchInputRef"
            v-model="searchInput"
            type="text"
            class="search-input"
            :class="{ open: isSearchOpen }"
            placeholder="搜索文章..."
            aria-label="搜索文章"
            @keyup.enter="onSearch"
            @keyup.esc="closeSearch"
          />
          <button
            v-if="!isSearchOpen"
            class="search-btn icon-round"
            type="button"
            aria-label="搜索文章"
            @click.stop="openSearch"
          >
            <AppIcon icon="material-symbols:search" class="search-icon" />
          </button>
        </div>

        <button class="theme-btn icon-round" type="button" aria-label="切换主题" @click="uiStore.toggleTheme">
          <AppIcon :icon="themeIcon" class="theme-icon" />
        </button>

        <button
          class="menu-btn"
          :class="{ active: directoryOpen }"
          type="button"
          aria-label="打开站点目录"
          aria-controls="nav-directory"
          :aria-expanded="directoryOpen"
          @click.stop="openDirectory"
        >
          <AppIcon icon="material-symbols:menu" class="menu-btn__icon" />
          <span>目录</span>
        </button>
      </div>
    </nav>
  </Transition>

  <NavDirectory :open="directoryOpen" :pathname="path" @close="closeDirectory" />
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { navigate } from 'astro:transitions/client'
import AppIcon from '@/components/ui/AppIcon.vue'
import NavDirectory from '@/components/common/NavDirectory.vue'
import NavGroupPanel from '@/components/common/NavGroupPanel.vue'
import { useUiStore } from '@/stores/ui'
import { NAV, isNavGroup, isNavNodeActive } from '@/utils/navigation'
// 目录/面板的小号英文眉标用 Cormorant；站点已有依赖，WelcomeBanner 也在用
import '@fontsource/cormorant-garamond/600-italic.css'

const props = defineProps({
  currentPath: {
    type: String,
    default: '/'
  },
  /** 页面是否有刊头；404 没有刊头，透明态要保留深色字（刊头是深色插画） */
  hasBanner: {
    type: Boolean,
    default: true
  },
  /** 深色页面（电台）：桌面上滚过刊头/手机固定导航都换深色玻璃，logo 与图标转浅 */
  darkPage: {
    type: Boolean,
    default: false
  }
})

const uiStore = useUiStore()

const isScrolled = ref(false)
const NAVBAR_HEIGHT = 56
const navLinksRef = ref(null)
const indicatorRef = ref(null)

// Navbar 跨页常驻（Layout 的 transition:persist），props 只在首帧可信；
// 软导航后在 astro:after-swap / page-load 从 window 与真实 DOM 重新同步。
const path = ref(props.currentPath)
const hasBanner = ref(props.hasBanner)
const darkPage = ref(props.darkPage)

// 水合稳态初值：SSR 与客户端首帧渲染必须一致，客户端专属状态（URL query、
// sessionStorage、当前主题）统一在 onMounted / page 同步里更新
const searchInput = ref('')
const isSearchOpen = ref(false)
const searchInputRef = ref(null)

// 挂载前渲染空图标与 SSR 一致，挂载后按当前主题显示（暗色用户首帧不 mismatch）
const isMounted = ref(false)
const themeIcon = computed(() => {
  if (!isMounted.value) return ''
  return uiStore.theme === 'light' ? 'material-symbols:dark-mode' : 'material-symbols:light-mode'
})

const HERO_KEY = 'homeHeroCollapsed'
const heroCollapsed = ref(false)
const isMobile = ref(false)
let mql = null

// 分组下拉 / 全屏目录
const openGroupKey = ref(null)
const directoryOpen = ref(false)
const hoverable = ref(false)
const groups = NAV.filter(isNavGroup)
let groupTimer = 0
let resizeObserver = null

const heroOnly = computed(
  () => path.value === '/' && !isMobile.value && !heroCollapsed.value
)

function isNodeActive(node) {
  return isNavNodeActive(node, path.value)
}

/** 面板对齐：第一组左对齐（避开刊头标题），最后一组右对齐，中间组窄屏自动改右对齐 */
function panelAlign(group) {
  const index = groups.findIndex((item) => item.key === group.key)
  if (index === groups.length - 1) return 'right'
  if (index === 0) return 'left'
  return 'auto'
}

function openGroup(group) {
  if (!hoverable.value) return
  clearTimeout(groupTimer)
  openGroupKey.value = group.key
}

function scheduleCloseGroup() {
  clearTimeout(groupTimer)
  groupTimer = setTimeout(() => {
    openGroupKey.value = null
  }, 140)
}

function onGroupEnter(group) {
  openGroup(group)
}

function onGroupLeave() {
  scheduleCloseGroup()
}

function onGroupFocus(group) {
  clearTimeout(groupTimer)
  openGroupKey.value = group.key
}

function onGroupFocusOut(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) scheduleCloseGroup()
}

/**
 * 分组 trigger 是 button，不是链接：点击只保证展开，不跳转。
 * 只有面板里的孩子 / 顶部博客叶子是链接；展开项没有自己的落地页。
 */
function onGroupClick(group) {
  clearTimeout(groupTimer)
  openGroupKey.value = group.key
}

function closeGroup() {
  clearTimeout(groupTimer)
  openGroupKey.value = null
}

function onNavKeydown(event) {
  if (event.key !== 'Escape') return
  closeGroup()
  closeSearch()
}

function openDirectory() {
  closeGroup()
  closeSearch()
  directoryOpen.value = true
}

function closeDirectory() {
  directoryOpen.value = false
}

function readHeroCollapsed() {
  try {
    return sessionStorage.getItem(HERO_KEY) === 'true'
  } catch {
    return false
  }
}

function onHeroCollapsed(event) {
  heroCollapsed.value = !!event.detail
}

function updateMobile() {
  isMobile.value = mql?.matches ?? false
}

function updateMql() {
  mql = window.matchMedia('(max-width: 768px)')
  updateMobile()
  mql.addEventListener('change', updateMobile)
}

// 刊头高度是动态值：首页桌面端折叠为视口 2/3（max(calc(100svh/3*2), 360px)）；
// 其他页面是 WelcomeBanner 的 420px。玻璃底触发点 = 刊头滚过一屏导航高度处
function bannerHeight() {
  if (path.value === '/' && !isMobile.value) {
    return Math.max((window.innerHeight / 3) * 2, 360)
  }
  return 420
}

function handleScroll() {
  isScrolled.value = window.scrollY > bannerHeight() - NAVBAR_HEIGHT
}

function openSearch() {
  isSearchOpen.value = true
  nextTick(() => {
    searchInputRef.value?.focus()
  })
}

function closeSearch() {
  isSearchOpen.value = false
}

function closeAll() {
  closeGroup()
  closeSearch()
}

function updateIndicator() {
  if (!navLinksRef.value || !indicatorRef.value) return
  const active = navLinksRef.value.querySelector('.nav-link.active')
  if (!active) {
    indicatorRef.value.style.opacity = '0'
    return
  }
  // 分组 trigger 的 offsetParent 是 .nav-group，不能用 offsetLeft；统一走 rect
  const container = navLinksRef.value.getBoundingClientRect()
  const rect = active.getBoundingClientRect()
  // 四项盒宽一致：叶子项右侧的隐形 chevron 占位让「博客」文本在整格内居中
  indicatorRef.value.style.opacity = '1'
  indicatorRef.value.style.left = `${rect.left - container.left}px`
  indicatorRef.value.style.width = `${rect.width}px`
}

function setupNavObserver() {
  if (!navLinksRef.value) return
  nextTick(updateIndicator)
  resizeObserver?.disconnect()
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => nextTick(updateIndicator))
    resizeObserver.observe(navLinksRef.value)
  }
}

/**
 * 软导航后同步页面上下文：新 URL、新页面有没有刊头、是否深色页面、搜索词。
 * path 变化会触发 watch(path) 关面板/关目录/重算胶囊/玻璃底。
 */
function syncPageContext() {
  path.value = window.location.pathname
  hasBanner.value = !!document.querySelector('.page-frame__banner')
  // 路径兜底：软导航时新页的 .page-frame 不一定已经挂上 data-page-tone，
  // 电台是当前唯一的深色页面，直接用路径判定最稳（frame 标记留给以后）
  darkPage.value =
    path.value === '/radio' ||
    document.querySelector('.page-frame')?.dataset.pageTone === 'dark'
  const q = new URLSearchParams(window.location.search).get('q')
  searchInput.value = q || ''
  nextTick(updateIndicator)
  handleScroll()
}

watch(navLinksRef, (el) => {
  if (el) setupNavObserver()
})

watch(path, () => {
  closeGroup()
  closeSearch()
  closeDirectory()
  heroCollapsed.value = readHeroCollapsed()
  nextTick(updateIndicator)
  handleScroll()
})

onMounted(() => {
  isMounted.value = true
  updateMql()
  hoverable.value = window.matchMedia('(hover: hover)').matches
  heroCollapsed.value = readHeroCollapsed()
  syncPageContext()
  window.addEventListener('scroll', handleScroll, { passive: true })
  window.addEventListener('yulabu:hero-collapsed', onHeroCollapsed)
  document.addEventListener('astro:after-swap', syncPageContext)
  document.addEventListener('astro:page-load', syncPageContext)
  setupNavObserver()
})

onUnmounted(() => {
  clearTimeout(groupTimer)
  resizeObserver?.disconnect()
  window.removeEventListener('scroll', handleScroll)
  window.removeEventListener('yulabu:hero-collapsed', onHeroCollapsed)
  document.removeEventListener('astro:after-swap', syncPageContext)
  document.removeEventListener('astro:page-load', syncPageContext)
  mql?.removeEventListener('change', updateMobile)
})

function onSearch() {
  const q = searchInput.value.trim().slice(0, 32)
  navigate(q ? `/blog?q=${encodeURIComponent(q)}` : '/blog')
  closeSearch()
}

const vClickOutside = {
  mounted(el, binding) {
    el._clickOutside = (e) => {
      if (!(el === e.target || el.contains(e.target))) {
        binding.value()
      }
    }
    document.addEventListener('click', el._clickOutside)
  },
  unmounted(el) {
    document.removeEventListener('click', el._clickOutside)
  }
}
</script>

<style scoped>
/* ---------- 导航栏 ---------- */
.navbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 56px;
  z-index: 1000;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  padding: 0 32px;
  background: transparent;
  border-bottom: 1px solid transparent;
  box-shadow: none;
  transition: background 0.3s, border-color 0.3s, box-shadow 0.3s;
}

.navbar.scrolled {
  background: var(--navbar-bg);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--navbar-border);
  box-shadow: 0 4px 12px var(--shadow-color);
}

.nav-brand {
  justify-self: start;
  display: flex;
  align-items: center;
}

.logo {
  font-family: var(--font-kai);
  font-size: 24px;
  font-weight: 700;
  color: var(--color-primary);
  letter-spacing: 2px;
  text-decoration: none;
  transition: color 0.2s;
}

.logo:hover {
  color: rgb(71, 120, 65);
}

/* ---------- 一级项：四项同一套图标/字号/盒宽 ---------- */
.nav-links {
  position: relative;
  justify-self: center;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
}

.nav-link {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 6px;
  border: none;
  background: none;
  font-family: var(--font-kai);
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--color-text);
  text-decoration: none;
  cursor: pointer;
  transition: color 0.2s;
}

.nav-link:hover {
  color: var(--color-primary);
}

.nav-link.active {
  color: var(--color-primary);
  font-weight: 700;
}

.nav-icon {
  flex: 0 0 auto;
  font-size: 16px;
  color: currentColor;
}

.nav-group {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
}

.nav-group__trigger {
  gap: 4px;
}

.nav-group__chev {
  flex: 0 0 auto;
  font-size: 14px;
  transition: transform 0.2s ease;
}

.nav-group.is-open .nav-group__chev {
  transform: rotate(180deg);
}

/* 顶部博客叶子没有展开项，但保留和 chevron 等宽的占位，四项盒宽才一致 */
.nav-leaf__spacer {
  visibility: hidden;
}

/* 当前项胶囊：在 nav-links 里绝对定位，跨页时 from 旧 active 滑到新 active */
.nav-pill {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 0;
  width: 0;
  height: 32px;
  border-radius: 3px;
  background: rgba(var(--color-primary-rgb), 0.14);
  opacity: 0;
  pointer-events: none;
  transition: left 0.32s cubic-bezier(0.2, 0.7, 0.2, 1),
    width 0.32s cubic-bezier(0.2, 0.7, 0.2, 1), opacity 0.2s ease;
}

/* ---------- 右侧搜索 / 主题 / 目录 ---------- */
.nav-actions {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 6px;
}

.nav-search {
  display: flex;
  align-items: center;
}

.search-input {
  width: 0;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: var(--bg-card);
  color: var(--color-text);
  font-family: var(--font-ui);
  font-size: 13px;
  outline: none;
  overflow: hidden;
  opacity: 0;
  transition: width 0.3s ease, opacity 0.3s ease, padding 0.3s ease, border-color 0.3s ease;
}

.search-input.open {
  width: 160px;
  padding: 6px 12px;
  border: 1px solid var(--border-divider);
  opacity: 1;
}

.search-input.open:focus {
  width: 200px;
  background: var(--bg-card-strong);
  border-color: rgba(var(--color-primary-rgb), 0.4);
}

.search-input::placeholder {
  color: var(--color-muted);
}

.search-icon,
.theme-icon {
  font-size: 16px;
}

.menu-btn {
  display: none;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 11px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.28);
  border-radius: 999px;
  background: rgba(var(--color-primary-rgb), 0.14);
  color: var(--color-primary);
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease;
}

.menu-btn:hover {
  background: rgba(var(--color-primary-rgb), 0.26);
}

.menu-btn.active {
  background: rgba(var(--color-primary-rgb), 0.3);
}

.menu-btn__icon {
  font-size: 16px;
}

/* ---------- 首页全屏刊头态的极简入口 ---------- */
.hero-index {
  position: fixed;
  top: 16px;
  right: 24px;
  z-index: 1000;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.28);
  border-radius: 999px;
  background: var(--navbar-bg);
  color: var(--color-primary);
  font-family: var(--font-kai);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  cursor: pointer;
  box-shadow: 0 8px 24px -16px var(--shadow-color);
  backdrop-filter: blur(12px);
  animation: hero-index-in 0.5s ease 0.6s both;
}

.hero-index:hover {
  background: rgba(var(--color-primary-rgb), 0.22);
}

.hero-index__icon {
  font-size: 16px;
}

@keyframes hero-index-in {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}

/* 回到站点的首帧（老访客）导航栏会立刻出现，别让极简入口闪一下 */
:global(html[data-hero-collapsed] .hero-index) {
  display: none;
}

/* 刊头是深色插画：未滚动的透明态用浅色字；滚过之后玻璃底接管，恢复深色。
   404 没有刊头（hasBanner=false），继续用深色字。 */
.navbar.over-banner .nav-link {
  color: rgba(240, 255, 240, 0.86);
}

.navbar.over-banner .nav-link:hover {
  color: #fff;
}

.navbar.over-banner .nav-link.active {
  color: #d9f7d6;
}

.navbar.over-banner .nav-pill {
  background: rgba(217, 247, 214, 0.14);
}

.nav-group.is-open .nav-group__trigger {
  color: var(--color-primary);
}

.navbar.over-banner .nav-group.is-open .nav-group__trigger {
  color: #d9f7d6;
}

/* 深色页面（电台）：桌面顶部仍透明浅色（页面自己压暗了顶部），
   logo 与右侧图标转浅绿；滚过刊头/手机固定导航的玻璃底换深色 */
.navbar.on-dark .logo {
  color: #b9e8a7;
}

.navbar.on-dark .icon-round {
  background: rgba(217, 247, 214, .12);
  color: #d9f7d6;
}

.navbar.on-dark .icon-round:hover {
  background: rgba(217, 247, 214, .24);
}

.navbar.on-dark .menu-btn {
  border-color: rgba(217, 247, 214, .26);
  background: rgba(217, 247, 214, .12);
  color: #d9f7d6;
}

.navbar.on-dark .menu-btn:hover {
  background: rgba(217, 247, 214, .24);
}

.navbar.on-dark.scrolled {
  background: rgba(10, 24, 18, .82);
  border-bottom-color: rgba(233, 242, 229, .12);
  box-shadow: 0 4px 12px rgba(0, 0, 0, .28);
}

.navbar.on-dark.scrolled .nav-link {
  color: rgba(240, 255, 240, .86);
}

.navbar.on-dark.scrolled .nav-link:hover {
  color: #fff;
}

.navbar.on-dark.scrolled .nav-link.active {
  color: #d9f7d6;
}

.navbar.on-dark.scrolled .nav-pill {
  background: rgba(217, 247, 214, .14);
}

.navbar.on-dark.scrolled .nav-group.is-open .nav-group__trigger {
  color: #d9f7d6;
}

/* 首页全屏态 ↔ 常规导航的轻过渡 */
.nav-swap-enter-active,
.nav-swap-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.nav-swap-enter-from,
.nav-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ---------- 响应式 ---------- */
@media (max-width: 768px) {
  .navbar {
    position: sticky;
    display: flex;
    justify-content: space-between;
    padding: 0 16px;
    background: var(--navbar-bg);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--navbar-border);
    box-shadow: 0 4px 12px var(--shadow-color);
  }

  .navbar.on-dark {
    background: rgba(10, 24, 18, .82);
    border-bottom-color: rgba(233, 242, 229, .12);
    box-shadow: 0 4px 12px rgba(0, 0, 0, .28);
  }

  .nav-links,
  .nav-search {
    display: none;
  }

  .nav-actions {
    gap: 7px;
  }

  .menu-btn {
    display: inline-flex;
  }

  .hero-index {
    display: none;
  }
}

@media (max-width: 480px) {
  .search-input.open {
    width: 130px;
  }

  .search-input.open:focus {
    width: 150px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-index {
    animation: none;
  }

  .nav-group__chev,
  .nav-pill,
  .nav-swap-enter-active,
  .nav-swap-leave-active {
    transition: none;
  }
}
</style>
