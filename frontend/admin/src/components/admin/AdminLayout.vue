<template>
  <div class="admin-layout">
    <AdminSidebar :open="drawerOpen" @close="closeDrawer" />
    <AdminHeader :menu-open="drawerOpen" @toggle-menu="toggleDrawer" />
    <main class="admin-main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
// 后台外壳布局：组合固定侧栏、顶栏与主内容区，并管理窄屏抽屉的开关状态。
// 窄屏下点击遮罩、按 Esc 或切换路由都会收起抽屉，Esc 监听在组件卸载时释放。
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import AdminSidebar from '@/components/admin/AdminSidebar.vue'
import AdminHeader from '@/components/admin/AdminHeader.vue'

const route = useRoute()
const drawerOpen = ref(false)

function closeDrawer() {
  drawerOpen.value = false
}

function toggleDrawer() {
  drawerOpen.value = !drawerOpen.value
}

function handleKeydown(event) {
  if (event.key === 'Escape' && drawerOpen.value) {
    closeDrawer()
  }
}

watch(
  () => route.fullPath,
  () => {
    closeDrawer()
  }
)

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<style scoped>
.admin-layout {
  min-height: 100vh;
  background-color: var(--bg-page);
}

.admin-main {
  margin-left: 220px;
  margin-top: 56px;
  padding: var(--space-6);
  min-height: calc(100vh - 56px);
  background-color: var(--bg-page);
}

@media (max-width: 1024px) {
  .admin-main {
    margin-left: 0;
  }
}
</style>
