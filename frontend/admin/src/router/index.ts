import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useMessageBox } from '@/composables/useMessageBox';

import LoginView from '@/views/LoginView.vue';

const AdminLayout = () => import(/* webpackChunkName: "admin" */ '@/components/admin/AdminLayout.vue');
const AdminDashboard = () => import(/* webpackChunkName: "admin" */ '@/views/admin/AdminDashboard.vue');
const AdminPostList = () => import(/* webpackChunkName: "admin" */ '@/views/admin/AdminPostList.vue');
const AdminPostEdit = () => import(/* webpackChunkName: "admin" */ '@/views/admin/AdminPostEdit.vue');
const AdminTagList = () => import(/* webpackChunkName: "admin" */ '@/views/admin/AdminTagList.vue');
const AdminUserList = () => import(/* webpackChunkName: "admin" */ '@/views/admin/AdminUserList.vue');
const AdminSettings = () => import(/* webpackChunkName: "admin" */ '@/views/admin/AdminSettings.vue');
const AdminFriendLinkList = () => import('@/views/admin/AdminFriendLinkList.vue');
const AdminColumnList = () => import('@/views/admin/AdminColumnList.vue');
const AdminColumnEdit = () => import('@/views/admin/AdminColumnEdit.vue');
const AdminColumnPosts = () => import('@/views/admin/AdminColumnPosts.vue');
const AdminVisitLogList = () => import('@/views/admin/AdminVisitLogList.vue');
const AdminDiaryList = () => import('@/views/admin/AdminDiaryList.vue');
const AdminDiaryEdit = () => import('@/views/admin/AdminDiaryEdit.vue');
const AdminImageList = () => import('@/views/admin/AdminImageList.vue');
const AdminBackupList = () => import('@/views/admin/AdminBackupList.vue');

const routes = [
  { path: '/', redirect: '/admin' },
  { path: '/login', name: 'Login', component: LoginView },
  {
    path: '/admin',
    component: AdminLayout,
    redirect: '/admin/dashboard',
    meta: { requiresAuth: true, title: '后台管理' },
    children: [
      { path: 'dashboard', component: AdminDashboard },
      { path: 'posts', component: AdminPostList },
      { path: 'posts/new', component: AdminPostEdit },
      { path: 'posts/:id/edit', component: AdminPostEdit },
      { path: 'tags', component: AdminTagList },
      { path: 'users', component: AdminUserList, meta: { requiresSuper: true } },
      { path: 'friendlinks', component: AdminFriendLinkList },
      { path: 'columns', component: AdminColumnList },
      { path: 'columns/new', component: AdminColumnEdit },
      { path: 'columns/:id/edit', component: AdminColumnEdit },
      { path: 'columns/:id/posts', component: AdminColumnPosts },
      { path: 'settings', component: AdminSettings, meta: { requiresSuper: true } },
      { path: 'backups', component: AdminBackupList, meta: { requiresSuper: true } },
      { path: 'visits', component: AdminVisitLogList },
      { path: 'diaries', component: AdminDiaryList },
      { path: 'diaries/new', component: AdminDiaryEdit },
      { path: 'diaries/:id/edit', component: AdminDiaryEdit },
      { path: 'images', component: AdminImageList }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/admin' }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    return { top: 0 };
  }
});

router.beforeEach(async (to, from, next) => {
  const authStore = useAuthStore();
  authStore.hydrate();

  if (to.meta.requiresAuth && !authStore.isLoggedIn) {
    next({ path: '/login', query: { redirect: to.fullPath } });
    return;
  }

  if (to.meta.requiresSuper) {
    // 旧 localStorage 缓存的 admin 可能缺少 role，先拉最新资料再判断，避免误判普通管理员
    if (!authStore.admin?.role) {
      try {
        await authStore.refreshProfile();
      } catch {
        // 刷新失败保持现有缓存，按非 super 处理
      }
    }
    if (!authStore.isSuper) {
      useMessageBox().toast('需要超级管理员权限', 'warning');
      next({ path: '/admin/dashboard', replace: true });
      return;
    }
  }

  document.title = (to.meta.title as string) || '后台管理';
  next();
});

export default router;
