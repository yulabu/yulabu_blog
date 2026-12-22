<template>
  <nav
    class="navbar"
    :class="{ scrolled: isScrolled, 'on-dark': darkPage }"
    v-click-outside="closeGroup"
    @keydown="onNavKeydown"
  >
    <div class="nav-brand">
      <!-- 首页 / 是独立封面（不挂 ClientRouter），强制整页跳转避免残留站内壳层 -->
      <a class="logo" href="/" aria-label="返回首页" data-astro-reload>Yulabu</a>
    </div>

    <div class="nav-links">
      <template v-for="node in NAV" :key="node.key">
        <a
          v-if="!isNavGroup(node)"
          :href="node.href"
          class="nav-link"
          :class="{ active: isNodeActive(node) }"
          :aria-current="isNodeActive(node) ? 'page' : null"
        >
          <span>{{ node.label }}</span>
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
            <span>{{ node.label }}</span>
            <AppIcon icon="material-symbols:keyboard-arrow-down" class="nav-group__chev" />
          </button>

          <Transition name="nav-panel">
            <NavGroupPanel
              v-if="openGroupKey === node.key"
              :id="`nav-group-${node.key}`"
              :group="node"
              :pathname="path"
              align="left"
              @close="closeGroup"
            />
          </Transition>
        </div>
      </template>
    </div>

    <div class="nav-actions">
      <button
        class="nav-icon-btn nav-random"
        type="button"
        aria-label="随机阅读"
        title="随机阅读"
        @click.stop="onRandom"
      >
        <AppIcon icon="material-symbols:shuffle" />
      </button>

      <button
        class="nav-icon-btn"
        type="button"
        aria-label="搜索文章"
        title="搜索"
        @click.stop="openSearch"
      >
        <AppIcon icon="material-symbols:search" />
      </button>

      <button
        class="nav-icon-btn nav-theme-btn"
        type="button"
        aria-label="切换主题"
        title="切换昼夜"
        @click="uiStore.toggleTheme"
      >
        <AppIcon icon="material-symbols:dark-mode" class="nav-theme__icon nav-theme__icon--moon" />
        <AppIcon icon="material-symbols:light-mode" class="nav-theme__icon nav-theme__icon--sun" />
      </button>

      <button
        class="nav-icon-btn nav-menu-btn"
        :class="{ active: directoryOpen }"
        type="button"
        aria-label="打开站点目录"
        aria-controls="nav-directory"
        :aria-expanded="directoryOpen"
        @click.stop="openDirectory"
      >
        <AppIcon icon="material-symbols:menu" />
      </button>
    </div>
  </nav>

  <!-- 搜索弹层：整屏虚化 + 小输入框；关闭时不渲染、不抢焦点 -->
  <div
    v-if="searchOpen"
    class="search-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="搜索文章"
    @click.self="closeSearch"
    @keyup.esc="closeSearch"
  >
    <div class="search-panel">
      <div class="search-panel__head">
        <span class="search-panel__title">搜索</span>
        <button
          class="search-panel__close"
          type="button"
          aria-label="关闭搜索"
          @click="closeSearch"
        >
          <AppIcon icon="material-symbols:close" />
        </button>
      </div>
      <form class="search-panel__form" @submit.prevent="onSearch">
        <AppIcon icon="material-symbols:search" class="search-panel__icon" />
        <input
          ref="searchInputRef"
          v-model="searchInput"
          type="text"
          class="search-panel__input"
          placeholder="输入关键词搜索文章…"
          aria-label="搜索文章"
          maxlength="32"
          autocomplete="off"
        />
      </form>
      <p class="search-panel__hint">回车搜索 · Esc 关闭</p>
    </div>
  </div>

  <NavDirectory :open="directoryOpen" :pathname="path" @close="closeDirectory" />
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { navigate } from 'astro:transitions/client'
import AppIcon from '@/components/ui/AppIcon.vue'
import NavDirectory from '@/components/common/NavDirectory.vue'
import NavGroupPanel from '@/components/common/NavGroupPanel.vue'
import { useUiStore } from '@/stores/ui'
import { useRandomPost } from '@/composables/useRandomPost'
import { NAV, isNavGroup, isNavNodeActive } from '@/utils/navigation'

const props = defineProps({
  currentPath: {
    type: String,
    default: '/'
  },
  /** 深色页面（电台）：滚过之后用深色玻璃 */
  darkPage: {
    type: Boolean,
    default: false
  }
})

const uiStore = useUiStore()
const { openRandom } = useRandomPost()

const isScrolled = ref(false)

// Navbar 跨页常驻（Layout 的 transition:persist），props 只在首帧可信；
// 软导航后在 astro:after-swap / page-load 从 window 与真实 DOM 重新同步。
const path = ref(props.currentPath)
const darkPage = ref(props.darkPage)

// 水合稳态初值：SSR 与客户端首帧渲染必须一致，客户端专属状态在 onMounted 更新
const searchInput = ref('')
const searchOpen = ref(false)
const searchInputRef = ref(null)

// 分组下拉 / 全屏目录
const openGroupKey = ref(null)
const directoryOpen = ref(false)
const hoverable = ref(false)
let groupTimer = 0

function isNodeActive(node) {
  return isNavNodeActive(node, path.value)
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

function handleScroll() {
  isScrolled.value = window.scrollY > 12
}

function openSearch() {
  closeGroup()
  directoryOpen.value = false
  searchOpen.value = true
  nextTick(() => {
    searchInputRef.value?.focus()
  })
}

function closeSearch() {
  searchOpen.value = false
}

function onRandom() {
  closeGroup()
  closeSearch()
  void openRandom()
}

/**
 * 软导航后同步页面上下文：新 URL、是否深色页面、搜索词。
 */
function syncPageContext() {
  path.value = window.location.pathname
  darkPage.value =
    path.value === '/radio' ||
    document.querySelector('.page-frame')?.dataset.pageTone === 'dark'
  const q = new URLSearchParams(window.location.search).get('q')
  searchInput.value = q || ''
  handleScroll()
}

watch(path, () => {
  closeGroup()
  closeSearch()
  closeDirectory()
  handleScroll()
})

onMounted(() => {
  hoverable.value = window.matchMedia('(hover: hover)').matches
  syncPageContext()
  window.addEventListener('scroll', handleScroll, { passive: true })
  document.addEventListener('astro:after-swap', syncPageContext)
  document.addEventListener('astro:page-load', syncPageContext)
})

onUnmounted(() => {
  clearTimeout(groupTimer)
  window.removeEventListener('scroll', handleScroll)
  document.removeEventListener('astro:after-swap', syncPageContext)
  document.removeEventListener('astro:page-load', syncPageContext)
})

function onSearch() {
  const q = searchInput.value.trim().slice(0, 32)
  searchOpen.value = false
  navigate(q ? `/blog?q=${encodeURIComponent(q)}` : '/blog')
}

const vClickOutside = {
  mounted(el, binding) {
    el._clickOutside = (e) => {
      if (!(el === e.target || el.contains(e.target))) {
        binding.value(e)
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
/* ---------- 顶部导航：与首页封面一致的极简左对齐文字风 ---------- */
.navbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 24px;
  height: 68px;
  padding: 0 clamp(20px, 3vw, 40px);
  color: rgba(255, 252, 242, 0.92);
  background: transparent;
  border-bottom: 1px solid transparent;
  transition: background 0.35s ease, color 0.35s ease, box-shadow 0.35s ease, border-color 0.35s ease;
}

.navbar.scrolled {
  color: var(--color-heading);
  background: var(--navbar-bg);
  border-bottom-color: var(--navbar-border);
  box-shadow: 0 12px 30px -24px rgba(10, 40, 20, 0.55);
  -webkit-backdrop-filter: blur(18px) saturate(1.1);
  backdrop-filter: blur(18px) saturate(1.1);
}

.nav-brand {
  justify-self: start;
  display: flex;
  align-items: center;
}

.logo {
  color: #fffdf4;
  font-family: var(--font-kai);
  font-size: 24px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.1em;
  text-decoration: none;
  text-shadow: 0 1px 10px rgba(2, 12, 8, 0.45);
  transition: opacity 0.2s ease, color 0.2s ease;
}

.logo:hover {
  opacity: 0.82;
}

.navbar.scrolled .logo {
  text-shadow: none;
  color: var(--color-heading);
}

/* ---------- 一级项：紧随站名左对齐，纯文字 + 细下划线 ---------- */
.nav-links {
  justify-self: start;
  display: flex;
  align-items: center;
  gap: clamp(14px, 1.8vw, 26px);
  margin-left: 6px;
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 6px 2px;
  border: none;
  background: none;
  font-family: var(--font-kai);
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: rgba(255, 252, 242, 0.78);
  text-decoration: none;
  cursor: pointer;
  text-shadow: 0 1px 10px rgba(2, 12, 8, 0.45);
  transition: color 0.2s ease;
}

.nav-link::after {
  content: '';
  position: absolute;
  right: 2px;
  bottom: 1px;
  left: 2px;
  height: 1px;
  background: rgba(255, 253, 244, 0.82);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.25s ease, background 0.2s ease;
}

.nav-link:hover,
.nav-link.active,
.nav-group.is-open .nav-group__trigger {
  color: #fff;
}

.nav-link:hover::after,
.nav-link.active::after,
.nav-group.is-open .nav-group__trigger::after {
  transform: scaleX(1);
}

.nav-link.active {
  font-weight: 700;
}

.nav-link.active::after {
  height: 1.5px;
}

.navbar.scrolled .nav-link {
  text-shadow: none;
  color: var(--color-text);
}

.navbar.scrolled .nav-link::after {
  background: rgba(var(--color-primary-rgb), 0.78);
}

.navbar.scrolled .nav-link:hover,
.navbar.scrolled .nav-link.active,
.navbar.scrolled .nav-group.is-open .nav-group__trigger {
  color: var(--color-primary-hover);
}

.nav-group {
  position: relative;
  display: flex;
  align-items: center;
}

.nav-group__chev {
  flex: 0 0 auto;
  font-size: 14px;
  opacity: 0.72;
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.nav-group.is-open .nav-group__chev {
  opacity: 1;
  transform: rotate(180deg);
}

/* ---------- 右侧圆形图标按钮：对齐封面主题开关质感 ---------- */
.nav-actions {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 8px;
}

.nav-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid rgba(255, 253, 244, 0.3);
  border-radius: 50%;
  background: rgba(8, 25, 16, 0.22);
  color: #fffdf4;
  font-size: 17px;
  cursor: pointer;
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition: background 0.25s ease, color 0.25s ease, border-color 0.25s ease, transform 0.2s ease;
}

.nav-icon-btn:hover {
  border-color: rgba(255, 253, 244, 0.55);
  background: rgba(8, 25, 16, 0.34);
}

.nav-icon-btn:active {
  transform: scale(0.94);
}

.navbar.scrolled .nav-icon-btn {
  border-color: rgba(var(--color-primary-rgb), 0.16);
  background: rgba(var(--color-primary-rgb), 0.08);
  color: var(--color-heading);
}

.navbar.scrolled .nav-icon-btn:hover {
  background: rgba(var(--color-primary-rgb), 0.16);
}

.nav-icon-btn.active {
  background: var(--color-primary);
  color: #fff;
}

/* 主题切换双图标常驻，跟 html[data-theme] 切换，首帧不闪空圆 */
.nav-theme-btn {
  position: relative;
}

.nav-theme__icon {
  position: absolute;
  font-size: 17px;
  transition: opacity 0.25s ease, transform 0.35s var(--ease-standard);
}

.nav-theme__icon--moon {
  opacity: 1;
  transform: rotate(0deg) scale(1);
}

.nav-theme__icon--sun {
  opacity: 0;
  transform: rotate(-45deg) scale(0.55);
}

:global(html[data-theme='dark'] .nav-theme__icon--moon) {
  opacity: 0;
  transform: rotate(45deg) scale(0.55);
}

:global(html[data-theme='dark'] .nav-theme__icon--sun) {
  opacity: 1;
  transform: rotate(0deg) scale(1);
}

@media (prefers-reduced-motion: reduce) {
  .nav-theme__icon {
    transition: none;
  }
}

.nav-menu-btn {
  display: none;
}

/* 深色页面（电台）滚过之后用深色玻璃 */
.navbar.on-dark.scrolled {
  color: #eef6ea;
  background: rgba(10, 24, 18, 0.84);
  border-bottom-color: rgba(233, 242, 229, 0.12);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
}

.navbar.on-dark.scrolled .logo {
  color: #b9e8a7;
}

.navbar.on-dark.scrolled .nav-link {
  color: rgba(240, 255, 240, 0.86);
}

.navbar.on-dark.scrolled .nav-link:hover,
.navbar.on-dark.scrolled .nav-link.active,
.navbar.on-dark.scrolled .nav-group.is-open .nav-group__trigger {
  color: #d9f7d6;
}

.navbar.on-dark.scrolled .nav-link::after {
  background: rgba(217, 247, 214, 0.82);
}

.navbar.on-dark.scrolled .nav-icon-btn {
  border-color: rgba(217, 247, 214, 0.22);
  background: rgba(217, 247, 214, 0.12);
  color: #d9f7d6;
}

.navbar.on-dark.scrolled .nav-icon-btn:hover {
  background: rgba(217, 247, 214, 0.24);
}

/* ---------- 搜索弹层 ---------- */
.search-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 22vh 16px 16px;
  background: rgba(6, 20, 12, 0.55);
  -webkit-backdrop-filter: blur(16px) saturate(0.9);
  backdrop-filter: blur(16px) saturate(0.9);
  animation: search-overlay-in 0.2s ease;
}

@keyframes search-overlay-in {
  from { opacity: 0; }
}

.search-panel {
  width: min(560px, calc(100vw - 32px));
  padding: 16px 20px 12px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg-strong);
  color: var(--color-text);
  box-shadow: 0 30px 80px -32px rgba(0, 0, 0, 0.6);
  -webkit-backdrop-filter: blur(24px) saturate(1.05);
  backdrop-filter: blur(24px) saturate(1.05);
}

.search-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.search-panel__title {
  font-family: var(--font-kai);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-heading);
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
}

.search-panel__close:hover {
  background: rgba(var(--color-primary-rgb), 0.2);
  color: var(--color-heading);
}

.search-panel__form {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  padding: 0 12px;
  border: 1.5px solid rgba(var(--color-primary-rgb), 0.42);
  border-radius: 4px;
  background: var(--bg-card-strong);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.search-panel__form:focus-within {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb), 0.12);
}

.search-panel__icon {
  flex: 0 0 auto;
  font-size: 17px;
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

.search-panel__hint {
  margin: 8px 2px 0;
  color: var(--color-muted);
  font-family: var(--font-ui);
  font-size: 11px;
}

/* ---------- 响应式 ---------- */
@media (max-width: 768px) {
  .navbar {
    height: 56px;
    padding: 0 16px;
    display: flex;
    justify-content: space-between;
  }

  .logo {
    font-size: 21px;
  }

  .nav-links {
    display: none;
  }

  .nav-actions {
    gap: 6px;
  }

  .nav-icon-btn {
    width: 34px;
    height: 34px;
  }

  .nav-random {
    display: none;
  }

  .nav-menu-btn {
    display: inline-flex;
  }

  .search-overlay {
    padding-top: 18vh;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nav-group__chev,
  .nav-link::after,
  .nav-icon-btn,
  .search-overlay {
    transition: none;
    animation: none;
  }
}
</style>
