<template>
  <header class="admin-header">
    <button
      type="button"
      class="menu-button"
      :aria-label="menuOpen ? '关闭导航菜单' : '打开导航菜单'"
      :aria-expanded="menuOpen ? 'true' : 'false'"
      aria-controls="admin-sidebar"
      @click="toggleMenu"
    >
      <span class="menu-button-line"></span>
      <span class="menu-button-line"></span>
      <span class="menu-button-line"></span>
    </button>

    <span class="header-title">{{ pageTitle }}</span>

    <div class="header-right">
      <button
        ref="triggerRef"
        type="button"
        class="user-info"
        aria-haspopup="menu"
        :aria-expanded="dropdownVisible ? 'true' : 'false'"
        @click.stop="toggleDropdown"
      >
        <img :src="avatarUrl" alt="avatar" class="user-avatar" />
        <span class="user-name">{{ currentAdmin.name || '管理员' }}</span>
        <AppIcon icon="material-symbols:expand-more" class="dropdown-icon" />
      </button>

      <div v-if="dropdownVisible" class="dropdown-menu" role="menu" v-click-outside="closeDropdown">
        <a
          href="https://yulabu.cn/"
          target="_blank"
          rel="noopener noreferrer"
          class="dropdown-item"
          role="menuitem"
          @click="closeDropdown"
        >
          <AppIcon icon="material-symbols:open-in-new" class="dropdown-icon" />
          <span>查看前台</span>
        </a>
        <button type="button" class="dropdown-item" role="menuitem" @click="logout">
          <AppIcon icon="material-symbols:logout" class="dropdown-icon" />
          <span>退出登录</span>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup>
// 后台顶栏：窄屏下提供抽屉菜单按钮，右侧保留账号头像、名称下拉与退出登录。
// 桌面固定在侧栏右侧，窄屏占满整行宽度。
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/common/AppIcon.vue'
import { useAuthStore } from '@/stores/auth'

defineProps({
  menuOpen: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['toggle-menu'])

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const pageTitle = computed(() => route.meta.title || '后台管理')

const currentAdmin = computed(() => authStore.admin || {})

const avatarUrl = computed(() => {
  return currentAdmin.value.avatar || new URL('@/assets/img/Personal_img.jpg', import.meta.url).href
})

const triggerRef = ref(null)
const dropdownVisible = ref(false)

function toggleMenu() {
  emit('toggle-menu')
}

function toggleDropdown() {
  dropdownVisible.value = !dropdownVisible.value
}

function closeDropdown() {
  dropdownVisible.value = false
}

function handleKeydown(event) {
  if (event.key === 'Escape' && dropdownVisible.value) {
    event.preventDefault()
    event.stopPropagation()
    closeDropdown()
    nextTick(() => triggerRef.value?.focus())
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown, true)
})

function logout() {
  dropdownVisible.value = false
  authStore.logout()
  router.push('/login')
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
.admin-header {
  position: fixed;
  top: 0;
  left: 220px;
  right: 0;
  height: 56px;
  z-index: 99;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 0 var(--space-6);
  background: var(--bg-card);
  border-bottom: 1px solid var(--color-border);
  box-shadow: var(--shadow-xs);
}

.menu-button {
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--bg-card);
  color: var(--color-heading);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.menu-button:hover {
  background: var(--bg-hover);
  border-color: var(--color-border-strong);
}

.menu-button-line {
  display: block;
  width: 16px;
  height: 2px;
  border-radius: var(--radius-pill);
  background: currentColor;
}

.header-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--color-heading);
}

.header-right {
  position: relative;
  flex-shrink: 0;
  margin-left: auto;
}

.user-info {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.user-info:hover {
  background: var(--bg-hover);
}

.user-avatar {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-pill);
  object-fit: cover;
  border: 1px solid var(--color-border);
}

.user-name {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--font-size-base);
  font-weight: 500;
  color: var(--color-heading);
}

.dropdown-icon {
  font-size: var(--font-size-xl);
  color: var(--color-muted);
}

.dropdown-menu {
  position: absolute;
  top: calc(100% + var(--space-2));
  right: 0;
  z-index: 100;
  min-width: 140px;
  padding: var(--space-1);
  background: var(--bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-overlay);
}

.dropdown-item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: var(--font-size-sm);
  color: var(--color-text);
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.dropdown-item:hover {
  background: var(--bg-hover);
  color: var(--color-heading);
}

.dropdown-item .dropdown-icon {
  color: inherit;
}

@media (max-width: 1024px) {
  .admin-header {
    left: 0;
    padding: 0 var(--space-4);
  }

  .menu-button {
    display: inline-flex;
  }
}

@media (max-width: 480px) {
  .header-title {
    font-size: var(--font-size-base);
  }

  .user-name {
    max-width: 96px;
  }
}
</style>
