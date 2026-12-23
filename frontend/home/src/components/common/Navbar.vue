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

  <SearchModal :open="searchOpen" @close="closeSearch" />

  <NavDirectory
    :open="directoryOpen"
    :pathname="path"
    @close="closeDirectory"
    @open-search="openSearch"
  />
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import NavDirectory from '@/components/common/NavDirectory.vue'
import NavGroupPanel from '@/components/common/NavGroupPanel.vue'
import SearchModal from '@/components/common/SearchModal.vue'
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
const searchOpen = ref(false)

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
}

function closeSearch() {
  searchOpen.value = false
}

function onGlobalKeydown(event) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (searchOpen.value) closeSearch()
    else openSearch()
  }
}

function onRandom() {
  closeGroup()
  closeSearch()
  void openRandom()
}

/**
 * 软导航后同步页面上下文：新 URL、是否深色页面。
 */
function syncPageContext() {
  path.value = window.location.pathname
  darkPage.value =
    path.value === '/radio' ||
    document.querySelector('.page-frame')?.dataset.pageTone === 'dark'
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
  window.addEventListener('keydown', onGlobalKeydown)
  document.addEventListener('astro:after-swap', syncPageContext)
  document.addEventListener('astro:page-load', syncPageContext)
})

onUnmounted(() => {
  clearTimeout(groupTimer)
  window.removeEventListener('scroll', handleScroll)
  window.removeEventListener('keydown', onGlobalKeydown)
  document.removeEventListener('astro:after-swap', syncPageContext)
  document.removeEventListener('astro:page-load', syncPageContext)
})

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
}

@media (prefers-reduced-motion: reduce) {
  .nav-group__chev,
  .nav-link::after,
  .nav-icon-btn {
    transition: none;
    animation: none;
  }
}
</style>
