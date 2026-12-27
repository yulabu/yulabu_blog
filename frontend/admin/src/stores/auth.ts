import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { login as loginApi } from '@/api/auth'
import { getCurrentAdmin } from '@/api/admin'
import {
  getStoredToken,
  getStoredAdmin,
  saveStoredSession,
  setStoredAdmin,
  clearStoredSession
} from '@/utils/authStorage'
import type { LoginForm, Admin } from '@/types/api'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(getStoredToken())
  const admin = ref<Admin | null>(null)
  const isReady = ref(false)

  const isLoggedIn = computed(() => !!token.value)
  // 旧缓存或未知角色一律按普通管理员处理，只有明确为 super 才放行
  const isSuper = computed(() => admin.value?.role === 'super')

  function hydrate() {
    token.value = getStoredToken()
    admin.value = getStoredAdmin()
    isReady.value = true
  }

  async function login(form: LoginForm) {
    const data = await loginApi(form)
    token.value = data.token
    admin.value = data.admin
    saveStoredSession(data.token, data.admin)
    return data
  }

  async function refreshProfile() {
    if (!isLoggedIn.value) return
    const profile = await getCurrentAdmin()
    updateProfile(profile)
  }

  function logout() {
    token.value = null
    admin.value = null
    clearStoredSession()
  }

  function updateProfile(profile: Admin) {
    admin.value = profile
    setStoredAdmin(profile)
  }

  return {
    token,
    admin,
    isReady,
    isLoggedIn,
    isSuper,
    hydrate,
    login,
    refreshProfile,
    logout,
    updateProfile
  }
})
