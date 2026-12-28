<template>
  <div v-if="open" class="sidebar-overlay" @click="emit('close')"></div>
  <aside id="admin-sidebar" class="sidebar" :class="{ 'sidebar--open': open }" aria-label="后台导航">
    <div class="brand">
      <span class="brand-logo">Yulabu</span>
    </div>

    <nav class="menu">
      <router-link
        to="/admin/dashboard"
        class="menu-item"
        :class="{ active: isActive('/admin/dashboard') }"
        :aria-current="isActive('/admin/dashboard') ? 'page' : undefined"
        @click="emit('close')"
      >
        <AppIcon icon="material-symbols:dashboard-outline" class="menu-icon" />
        <span>工作台</span>
      </router-link>

      <div v-for="group in visibleGroups" :key="group.title" class="menu-group">
        <div class="group-title">{{ group.title }}</div>
        <router-link
          v-for="item in group.items"
          :key="item.path"
          :to="item.path"
          class="menu-item"
          :class="{ active: isActive(item.path) }"
          :aria-current="isActive(item.path) ? 'page' : undefined"
          @click="emit('close')"
        >
          <AppIcon :icon="item.icon" class="menu-icon" />
          <span>{{ item.label }}</span>
        </router-link>
      </div>
    </nav>
  </aside>
</template>

<script setup>
// 后台导航侧栏：按「内容 / 数据 / 系统」分组展示菜单，按路由元信息 requiresSuper 与管理员角色隐藏系统组。
// 桌面固定显示，窄屏以抽屉形式覆盖页面，顶部菜单按钮或遮罩负责开关。
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/common/AppIcon.vue'
import { useAuthStore } from '@/stores/auth'

defineProps({
  open: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close'])

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const menuGroups = [
  {
    title: '内容',
    items: [
      { label: '文章管理', path: '/admin/posts', icon: 'material-symbols:article-outline' },
      { label: '标签管理', path: '/admin/tags', icon: 'material-symbols:label-outline' },
      { label: '专栏管理', path: '/admin/columns', icon: 'material-symbols:bookmarks-outline' },
      { label: '日记管理', path: '/admin/diaries', icon: 'material-symbols:edit-note' },
      { label: '图片管理', path: '/admin/images', icon: 'material-symbols:image-outline' },
      { label: '友链管理', path: '/admin/friendlinks', icon: 'material-symbols:link' }
    ]
  },
  {
    title: '数据',
    items: [
      { label: '访问日志', path: '/admin/visits', icon: 'material-symbols:history-outline' }
    ]
  },
  {
    title: '系统',
    items: [
      { label: '用户与权限', path: '/admin/users', icon: 'material-symbols:shield-person-outline' },
      { label: '系统设置', path: '/admin/settings', icon: 'material-symbols:settings-outline' },
      { label: '备份管理', path: '/admin/backups', icon: 'material-symbols:backup' }
    ]
  }
]

// 超级管理员专属菜单的唯一出处是路由元信息 requiresSuper，这里不再维护第二份标记
const visibleGroups = computed(() =>
  menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !router.resolve(item.path).meta.requiresSuper || authStore.isSuper
      )
    }))
    .filter((group) => group.items.length > 0)
)

function isActive(path) {
  return route.path === path || route.path.startsWith(`${path}/`)
}
</script>

<style scoped>
.sidebar-overlay {
  position: fixed;
  inset: 0;
  z-index: 110;
  background: var(--overlay-bg);
}

.sidebar {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  z-index: 120;
  width: 220px;
  display: flex;
  flex-direction: column;
  background: var(--bg-card);
  border-right: 1px solid var(--color-border);
  box-shadow: var(--shadow-xs);
}

.brand {
  flex-shrink: 0;
  height: 56px;
  display: flex;
  align-items: center;
  padding: 0 var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.brand-logo {
  font-size: var(--font-size-title);
  font-weight: 700;
  color: var(--color-primary);
  letter-spacing: 1px;
}

.menu {
  flex: 1;
  padding: var(--space-3) 0;
  overflow-y: auto;
}

.menu-group {
  margin-top: var(--space-2);
}

.group-title {
  display: block;
  padding: var(--space-2) var(--space-5) var(--space-1);
  font-size: var(--font-size-xs);
  font-weight: 500;
  color: var(--color-muted);
}

.menu-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin: 2px var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  color: var(--color-text);
  font-size: var(--font-size-base);
  text-decoration: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.menu-item:hover {
  background: var(--bg-hover);
  color: var(--color-heading);
}

.menu-item.active {
  background: var(--bg-selected);
  color: var(--color-primary);
  font-weight: 600;
}

.menu-item.active::before {
  content: '';
  position: absolute;
  left: calc(-1 * var(--space-3));
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 18px;
  background: var(--color-primary);
  border-radius: 0 var(--radius-pill) var(--radius-pill) 0;
}

.menu-icon {
  font-size: var(--font-size-xl);
  color: var(--color-muted);
  transition: color 0.15s ease;
}

.menu-item:hover .menu-icon {
  color: var(--color-heading);
}

.menu-item.active .menu-icon {
  color: var(--color-primary);
}

@media (max-width: 1024px) {
  .sidebar {
    transform: translateX(-100%);
    visibility: hidden;
    transition: transform 0.2s ease, visibility 0.2s ease;
  }

  .sidebar--open {
    transform: translateX(0);
    visibility: visible;
  }
}

@media (min-width: 1025px) {
  .sidebar-overlay {
    display: none;
  }
}
</style>
