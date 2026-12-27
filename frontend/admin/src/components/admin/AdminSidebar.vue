<template>
  <aside class="sidebar">
    <div class="brand">
      <span class="logo">Yulabu</span>
    </div>

    <nav class="menu">
      <router-link to="/admin/dashboard" class="menu-item" active-class="active">
        <AppIcon icon="material-symbols:dashboard-outline" class="menu-icon" />
        <span>工作台</span>
      </router-link>

      <div class="menu-group">
        <span class="group-title">内容管理</span>
        <router-link to="/admin/posts" class="menu-item" active-class="active">
          <AppIcon icon="material-symbols:article-outline" class="menu-icon" />
          <span>文章管理</span>
        </router-link>
        <router-link to="/admin/tags" class="menu-item" active-class="active">
          <AppIcon icon="material-symbols:label-outline" class="menu-icon" />
          <span>标签管理</span>
        </router-link>
        <router-link to="/admin/friendlinks" class="menu-item" active-class="active">
          <AppIcon icon="material-symbols:link" class="menu-icon" />
          <span>友链管理</span>
        </router-link>
        <router-link to="/admin/columns" class="menu-item" active-class="active">
          <AppIcon icon="material-symbols:bookmarks-outline" class="menu-icon" />
          <span>专栏管理</span>
        </router-link>
        <router-link to="/admin/diaries" class="menu-item" active-class="active">
          <AppIcon icon="material-symbols:edit-note" class="menu-icon" />
          <span>日记管理</span>
        </router-link>
      </div>

      <div class="menu-group">
        <span class="group-title">数据分析</span>
        <router-link to="/admin/visits" class="menu-item" active-class="active">
          <AppIcon icon="material-symbols:history-outline" class="menu-icon" />
          <span>访问日志</span>
        </router-link>
      </div>

      <router-link to="/admin/users" class="menu-item" active-class="active">
        <AppIcon icon="material-symbols:shield-person-outline" class="menu-icon" />
        <span>用户与权限</span>
      </router-link>

      <router-link to="/admin/settings" class="menu-item" active-class="active">
        <AppIcon icon="material-symbols:settings-outline" class="menu-icon" />
        <span>系统设置</span>
      </router-link>

      <router-link to="/admin/backups" class="menu-item" active-class="active">
        <AppIcon icon="material-symbols:backup" class="menu-icon" />
        <span>备份管理</span>
      </router-link>
    </nav>

  </aside>
</template>

<script setup>
import AppIcon from '@/components/common/AppIcon.vue'
</script>

<style scoped>
.sidebar {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: 220px;
  background: #ffffff;
  border-right: 1px solid rgba(0, 0, 0, 0.06);
  box-shadow: 2px 0 8px rgba(0, 0, 0, 0.04);
  display: flex;
  flex-direction: column;
  z-index: 100;
}

.brand {
  height: 60px;
  display: flex;
  align-items: center;
  padding: 0 20px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

.logo {
  font-family: '华文琥珀', 'STHupo', sans-serif;
  font-size: 24px;
  color: var(--color-primary);
  letter-spacing: 2px;
}

.menu {
  flex: 1;
  padding: 12px 0;
  overflow-y: auto;
}

.menu-group {
  margin-bottom: 8px;
}

.group-title {
  display: block;
  padding: 16px 20px 8px;
  font-size: 12px;
  color: #999;
  font-weight: 500;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  margin: 2px 12px;
  border-radius: 8px;
  color: #666;
  font-size: 14px;
  text-decoration: none;
  transition: all 0.2s ease;
}

.menu-item:hover {
  background: rgba(var(--color-primary-rgb), 0.06);
  color: var(--color-heading);
}

.menu-item.active {
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-heading);
  position: relative;
}

.menu-item.active::before {
  content: '';
  position: absolute;
  left: -12px;
  top: 50%;
  transform: translateY(-50%);
  width: 4px;
  height: 20px;
  background: var(--color-primary);
  border-radius: 0 2px 2px 0;
}

.menu-icon {
  font-size: 18px;
  flex-shrink: 0;
}
</style>
