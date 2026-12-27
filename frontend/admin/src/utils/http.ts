// 后台 HTTP 传输层：统一注入登录令牌、解析错误体并抛出带状态码的 ApiError。
// 登录接口 401 交给登录页展示文案；其它 401 清登录态并带原地址跳登录页。
import axios from 'axios'
import type { AxiosError, AxiosRequestConfig } from 'axios'
import { getStoredToken, clearStoredSession } from '@/utils/authStorage'

export interface ApiRequestConfig extends AxiosRequestConfig {
  /** 跳过 401 自动清理登录态与跳转（登录接口自己把 401 文案交给登录页） */
  skipAuthRedirect?: boolean
}

export class ApiError extends Error {
  status: number
  data?: unknown

  constructor(message: string, status = 0, data?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

const instance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
})

// 请求拦截器：注入 token，处理 JSON 请求头
instance.interceptors.request.use((config) => {
  const token = getStoredToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  if (config.data && !(config.data instanceof FormData)) {
    config.headers['Content-Type'] = 'application/json'
  }

  return config
})

// 下载接口以 blob 接收响应，后端返回的 JSON 错误体需先解析出 message；
// 部分运行环境会把 JSON 错误体直接给成字符串，这里一并兼容
async function parseErrorPayload(data: unknown): Promise<unknown> {
  if (data instanceof Blob) {
    try {
      const text = await data.text()
      if (data.type.includes('application/json') || /^\s*[{[]/.test(text)) {
        return JSON.parse(text)
      }
    } catch {
      // 非 JSON 错误体，保留原 payload
    }
    return data
  }
  if (typeof data === 'string') {
    const text = data.trim()
    if (text.startsWith('{') || text.startsWith('[')) {
      try {
        return JSON.parse(text)
      } catch {
        // 非 JSON 文本，保留原 payload
      }
    }
  }
  return data
}

function pickServerMessage(payload: unknown): string {
  if (payload && typeof payload === 'object' && 'message' in payload) {
    const message = (payload as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) return message.trim()
  }
  return ''
}

function fallbackMessage(error: AxiosError): string {
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return '请求超时，请稍后重试'
  }
  if (!error.response) {
    return '网络异常，请检查网络后重试'
  }
  if (error.response.status >= 500) {
    return '服务器异常，请稍后重试'
  }
  return '请求失败'
}

let redirectingToLogin = false

function handleUnauthorized() {
  clearStoredSession()

  if (typeof window === 'undefined') return
  if (window.location.pathname === '/login' || redirectingToLogin) return

  redirectingToLogin = true
  const redirect = window.location.pathname + window.location.search
  window.location.href = `/login?redirect=${encodeURIComponent(redirect)}`
}

// 响应拦截器：透传完整 response，错误统一抛出 ApiError
instance.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<any>) => {
    const config = error.config as ApiRequestConfig | undefined
    const status = error.response?.status ?? 0
    const payload = await parseErrorPayload(error.response?.data)
    const msg = pickServerMessage(payload) || fallbackMessage(error)

    if (status === 401 && !config?.skipAuthRedirect) {
      handleUnauthorized()
    }

    return Promise.reject(new ApiError(msg, status, payload))
  }
)

const http = {
  get<T>(url: string, config?: ApiRequestConfig): Promise<T> {
    return instance.get<T>(url, config).then((res) => res.data)
  },

  post<T>(url: string, data?: unknown, config?: ApiRequestConfig): Promise<T> {
    return instance.post<T>(url, data, config).then((res) => res.data)
  },

  put<T>(url: string, data?: unknown, config?: ApiRequestConfig): Promise<T> {
    return instance.put<T>(url, data, config).then((res) => res.data)
  },

  delete<T>(url: string, config?: ApiRequestConfig): Promise<T> {
    return instance.delete<T>(url, config).then((res) => res.data)
  },
}

export default http
