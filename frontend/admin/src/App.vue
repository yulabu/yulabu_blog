<script setup lang="ts">
import { onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'
import MessageBox from '@/components/common/MessageBox.vue'

const authStore = useAuthStore()

onMounted(() => {
  authStore.hydrate()
  if (authStore.isLoggedIn) {
    authStore.refreshProfile().catch((e) => console.error('刷新管理员信息失败', e))
  }
})
</script>

<template>
  <router-view />
  <MessageBox />
</template>
