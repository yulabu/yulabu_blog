<template>
  <!--
    全屏站点目录（移动端 + 首页全屏刊头态）。
    数据同样来自 utils/navigation.ts：顶部单行（博客）→ 三个分组（组标题 = 纯标签，
    下面只列「图标 + 文字」的孩子，没有 meta/箭头/分隔线）。
    用原生 <dialog> + showModal()：焦点陷阱、Escape、背景 inert 都由浏览器给。
  -->
  <dialog
    id="nav-directory"
    ref="dialogRef"
    class="nav-directory"
    aria-label="站点目录"
    @close="onDialogClose"
    @click.self="onBackdropClick"
  >
    <div class="nav-directory__panel">
      <header class="nav-directory__head">
        <a href="/" class="nav-directory__brand" data-astro-reload @click="emit('close')">Yulabu</a>
        <button
          class="nav-directory__close"
          type="button"
          aria-label="关闭目录"
          autofocus
          @click="close"
        >
          <AppIcon icon="material-symbols:close" />
        </button>
      </header>

      <div class="nav-directory__search">
        <AppIcon icon="material-symbols:search" class="nav-directory__search-icon" />
        <input
          v-model="query"
          type="search"
          placeholder="搜索文章…"
          aria-label="搜索文章"
          @keyup.enter="onSearch"
        />
      </div>

      <div class="nav-directory__body">
        <a
          v-if="home"
          :href="home.href"
          class="nav-directory__home"
          :class="{ 'is-active': isHrefActive(home.href, pathname) }"
          :aria-current="isHrefActive(home.href, pathname) ? 'page' : null"
          @click="emit('close')"
        >
          <AppIcon v-if="home.icon" :icon="home.icon" class="nav-directory__home-icon" />
          <span>{{ home.label }}</span>
        </a>

        <div class="nav-directory__groups">
          <section
            v-for="group in groups"
            :key="group.key"
            class="nav-directory__group"
            :aria-labelledby="`nav-group-label-${group.key}`"
          >
            <!-- 分组标题是纯标签，不是链接：展开项不能点，只有下面的孩子能点 -->
            <div
              class="nav-directory__group-head"
              :class="{ 'is-active': isNavNodeActive(group, pathname) }"
            >
              <AppIcon v-if="group.icon" :icon="group.icon" class="nav-directory__group-icon" />
              <span :id="`nav-group-label-${group.key}`" class="nav-directory__group-label">
                {{ group.label }}
              </span>
              <em class="nav-directory__group-en">{{ group.en }}</em>
              <span class="nav-directory__group-rule" aria-hidden="true"></span>
            </div>

            <template v-for="item in group.items" :key="item.key">
              <a
                v-if="item.status !== 'soon'"
                :href="item.href"
                class="nav-directory__item"
                :class="{ 'is-active': isHrefActive(item.href, pathname) }"
                :aria-current="isHrefActive(item.href, pathname) ? 'page' : null"
                @click="emit('close')"
              >
                <AppIcon v-if="item.icon" :icon="item.icon" class="nav-directory__item-icon" />
                <span class="nav-directory__item-label">{{ item.label }}</span>
              </a>

              <div v-else class="nav-directory__item is-soon" aria-disabled="true">
                <AppIcon v-if="item.icon" :icon="item.icon" class="nav-directory__item-icon" />
                <span class="nav-directory__item-label">{{ item.label }}</span>
                <span class="nav-directory__item-soon">准备中</span>
              </div>
            </template>
          </section>
        </div>
      </div>

      <footer class="nav-directory__foot">
        <button class="nav-directory__foot-link" type="button" @click="onRandom">
          <AppIcon icon="material-symbols:shuffle" />
          <span>随机阅读</span>
        </button>
        <button class="nav-directory__foot-link" type="button" @click="uiStore.toggleTheme">
          <AppIcon :icon="themeIcon" />
          <span>{{ themeLabel }}</span>
        </button>
        <a
          class="nav-directory__foot-link"
          href="https://github.com/yulabu"
          target="_blank"
          rel="noopener noreferrer"
        >
          <AppIcon icon="mdi:github" />
          <span>GitHub</span>
        </a>
        <a class="nav-directory__foot-link" href="mailto:hello@yulabu.cn">
          <AppIcon icon="mdi:email" />
          <span>Email</span>
        </a>
      </footer>
    </div>
  </dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { navigate } from 'astro:transitions/client'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useUiStore } from '@/stores/ui'
import { useRandomPost } from '@/composables/useRandomPost'
import { NAV, isHrefActive, isNavGroup, isNavNodeActive } from '@/utils/navigation'

const props = defineProps({
  open: { type: Boolean, default: false },
  pathname: { type: String, default: '/' }
})

const emit = defineEmits(['close'])

const uiStore = useUiStore()
const { openRandom } = useRandomPost()
const dialogRef = ref(null)
const query = ref('')

// 顶部入口是独立叶子（博客 → /blog）；其余三个是分组
const home = NAV.find((node) => !isNavGroup(node))
const groups = NAV.filter(isNavGroup)

// 主题图标/文案同 Navbar：SSR 首帧与客户端首帧都按亮色输出，挂载后再同步真实主题，
// 避免暗色用户水合时文案/图标对不上。
const isMounted = ref(false)
const themeIcon = computed(() => {
  if (!isMounted.value) return ''
  return uiStore.theme === 'dark'
    ? 'material-symbols:light-mode'
    : 'material-symbols:dark-mode'
})
const themeLabel = computed(() => {
  if (!isMounted.value) return '深色模式'
  return uiStore.theme === 'dark' ? '浅色模式' : '深色模式'
})

// ---- body 滚动锁（幂等；open / close / 卸载三条路径都释放）----
let locked = false
let savedOverflow = ''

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

function onSearch() {
  const q = query.value.trim().slice(0, 32)
  navigate(q ? `/blog?q=${encodeURIComponent(q)}` : '/blog')
  emit('close')
}

function onRandom() {
  emit('close')
  void openRandom()
}

function close() {
  const dialog = dialogRef.value
  if (dialog?.open) dialog.close()
  else emit('close')
}

function onBackdropClick() {
  close()
}

function onDialogClose() {
  restoreBodyScroll()
  emit('close')
}

watch(
  () => props.open,
  (open) => {
    const dialog = dialogRef.value
    if (!dialog) return
    if (open) {
      if (dialog.open) return
      dialog.showModal()
      lockBodyScroll()
      query.value = ''
      return
    }
    if (dialog.open) dialog.close()
  }
)

onMounted(() => {
  isMounted.value = true
})

onBeforeUnmount(() => {
  restoreBodyScroll()
})
</script>

<style scoped>
/* ---------- 容器：移动全屏 / 桌面居中面板 ---------- */
.nav-directory {
  width: 100%;
  max-width: 100%;
  height: 100dvh;
  max-height: 100dvh;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--color-text);
}

:global(.nav-directory::backdrop) {
  background: rgba(16, 32, 22, 0.46);
  backdrop-filter: blur(6px);
}

.nav-directory__panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--glass-bg-strong);
  -webkit-backdrop-filter: blur(24px) saturate(1.05);
  backdrop-filter: blur(24px) saturate(1.05);
}

.nav-directory[open] .nav-directory__panel {
  animation: nav-directory-in 0.28s cubic-bezier(0.2, 0.7, 0.2, 1);
}

@keyframes nav-directory-in {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}

/* ---------- 头部 ---------- */
.nav-directory__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 0 0 auto;
  height: 58px;
  padding: 0 18px;
}

.nav-directory__brand {
  font-family: var(--font-kai);
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--color-heading);
  text-decoration: none;
}

.nav-directory__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(var(--color-primary-rgb), 0.14);
  color: var(--color-primary);
  cursor: pointer;
  transition: background 0.18s ease;
}

.nav-directory__close:hover {
  background: rgba(var(--color-primary-rgb), 0.28);
}

.nav-directory__close :deep(svg) {
  width: 17px;
  height: 17px;
}

/* ---------- 搜索 ---------- */
.nav-directory__search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  height: 42px;
  margin: 0 18px 8px;
  padding: 0 12px;
  border: 1px solid var(--border-light);
  border-radius: 3px;
  background: var(--bg-card);
  transition: border-color 0.18s ease, background 0.18s ease;
}

.nav-directory__search:focus-within {
  border-color: rgba(var(--color-primary-rgb), 0.45);
  background: var(--bg-card-strong);
}

.nav-directory__search-icon {
  flex: 0 0 auto;
  font-size: 15px;
  color: var(--color-muted);
}

.nav-directory__search input {
  width: 100%;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font-family: var(--font-ui);
  font-size: 13px;
}

.nav-directory__search input::placeholder {
  color: var(--color-muted);
}

/* ---------- 主体 ---------- */
.nav-directory__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 2px 18px 8px;
}

.nav-directory__home {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  margin-bottom: 4px;
  padding: 0 12px;
  border-radius: 3px;
  color: var(--color-heading);
  font-family: var(--font-kai);
  font-size: 17px;
  font-weight: 600;
  text-decoration: none;
}

.nav-directory__home.is-active {
  color: var(--color-primary);
}

.nav-directory__home-icon {
  flex: 0 0 auto;
  font-size: 18px;
  color: currentColor;
}

.nav-directory__groups {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.nav-directory__group + .nav-directory__group {
  margin-top: 14px;
}

/* 组标题是纯标签（不可点）；图标 + 中文 + 英文眉标 + 发丝线 */
.nav-directory__group-head {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 40px;
  padding: 0 12px;
  color: var(--color-muted);
}

.nav-directory__group-head.is-active {
  color: var(--color-primary);
}

.nav-directory__group-icon {
  flex: 0 0 auto;
  font-size: 16px;
  color: currentColor;
}

.nav-directory__group-label {
  font-family: var(--font-kai);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
}

.nav-directory__group-en {
  font-family: 'Cormorant Garamond', var(--font-kai);
  font-size: 9px;
  font-style: italic;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-muted);
}

.nav-directory__group-rule {
  flex: 1;
  height: 1px;
  background: var(--border-divider);
}

/* ---------- 条目：只有图标 + 文字 ---------- */
.nav-directory__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 3px;
  color: var(--color-heading);
  text-decoration: none;
  transition: background 0.16s ease, color 0.16s ease;
}

.nav-directory__item:hover {
  background: rgba(var(--color-primary-rgb), 0.08);
}

.nav-directory__item.is-active {
  color: var(--color-primary);
  background: rgba(var(--color-primary-rgb), 0.12);
}

.nav-directory__item.is-active::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 0;
  width: 3px;
  height: 16px;
  border-radius: 2px;
  background: var(--color-primary);
  transform: translateY(-50%);
}

.nav-directory__item-icon {
  flex: 0 0 auto;
  font-size: 18px;
  color: currentColor;
}

.nav-directory__item-label {
  font-family: var(--font-kai);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.2;
}

.nav-directory__item.is-soon {
  opacity: 0.55;
}

.nav-directory__item-soon {
  margin-left: auto;
  font-family: var(--font-ui);
  font-size: 10px;
  color: var(--color-muted);
}

/* ---------- 底部 ---------- */
.nav-directory__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: 0 0 auto;
  padding: 11px 18px 20px;
  border-top: 1px solid var(--border-divider);
}

.nav-directory__foot-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-muted);
  font-family: var(--font-ui);
  font-size: 10.5px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  transition: color 0.16s ease;
}

.nav-directory__foot-link:hover {
  color: var(--color-primary);
}

.nav-directory__foot-link :deep(svg) {
  width: 13px;
  height: 13px;
}

/* ---------- 桌面：居中三栏目录（首页全屏刊头入口用） ---------- */
@media (min-width: 769px) {
  .nav-directory {
    width: 960px;
    max-width: calc(100vw - 32px);
    height: auto;
    max-height: calc(100vh - 96px);
    margin: auto;
  }

  .nav-directory__panel {
    height: auto;
    max-height: calc(100vh - 96px);
    border-radius: 4px;
    box-shadow: 0 30px 80px -40px var(--shadow-color);
  }

  .nav-directory__groups {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0 40px;
  }

  .nav-directory__group + .nav-directory__group {
    margin-top: 0;
  }

  .nav-directory__home {
    max-width: 240px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nav-directory[open] .nav-directory__panel {
    animation: none;
  }
}
</style>
