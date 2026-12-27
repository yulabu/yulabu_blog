import http from '@/utils/http'
import type { LoginForm, LoginResult } from '@/types/api'

export function login(form: LoginForm) {
  // 登录失败（401）由登录页直接展示服务端文案，不触发清登录态和整页跳转
  return http.post<LoginResult>('/auth/login', form, { skipAuthRedirect: true })
}
