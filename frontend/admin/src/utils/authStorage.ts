// 后台登录态本地存储的唯一读写入口：统一 token / admin 键名与 JSON 解析容错。
// 只做存储读写、不持有响应式状态，由 stores/auth 与 utils/http 共用。
import type { Admin } from '@/types/api'

const TOKEN_KEY = 'token'
const ADMIN_KEY = 'admin'

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredAdmin(): Admin | null {
  try {
    const raw = localStorage.getItem(ADMIN_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveStoredSession(token: string, admin: Admin): void {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(ADMIN_KEY, JSON.stringify(admin))
}

export function setStoredAdmin(admin: Admin): void {
  localStorage.setItem(ADMIN_KEY, JSON.stringify(admin))
}

export function clearStoredSession(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(ADMIN_KEY)
}
