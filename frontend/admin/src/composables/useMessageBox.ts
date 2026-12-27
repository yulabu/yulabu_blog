// 全站轻提示与确认框状态：toast 队列与 alert/confirm 对话框各自独立，互不顶掉。
// confirm 在确定、取消、遮罩、Esc 以及被新弹窗顶替时都会 resolve 布尔值，不留悬空 Promise。
import { reactive, readonly } from 'vue'

export type MessageBoxType = 'alert' | 'confirm'
export type ToastType = 'success' | 'error' | 'warning' | 'info'

export interface ToastItem {
  id: number
  message: string
  type: ToastType
}

interface DialogState {
  visible: boolean
  type: MessageBoxType
  title: string
  message: string
}

const dialog = reactive<DialogState>({
  visible: false,
  type: 'alert',
  title: '',
  message: '',
})

let dialogResolve: ((value: boolean) => void) | null = null

const toasts = reactive<ToastItem[]>([])
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>()
let nextToastId = 0
const TOAST_DURATION_MS = 3000

function openDialog(
  type: MessageBoxType,
  title: string,
  message: string,
  resolve?: (value: boolean) => void
) {
  // 已有确认框未结束又弹新的：先让旧的返回 false，避免旧调用方永远挂起
  if (dialogResolve) {
    const previous = dialogResolve
    dialogResolve = null
    previous(false)
  }
  dialog.type = type
  dialog.title = title
  dialog.message = message
  dialog.visible = true
  dialogResolve = resolve ?? null
}

function close(result: boolean) {
  dialog.visible = false
  const resolve = dialogResolve
  dialogResolve = null
  resolve?.(result)
}

function removeToast(id: number) {
  const index = toasts.findIndex((item) => item.id === id)
  if (index !== -1) toasts.splice(index, 1)
  const timer = toastTimers.get(id)
  if (timer !== undefined) {
    clearTimeout(timer)
    toastTimers.delete(id)
  }
}

function pushToast(message: string, type: ToastType) {
  const item: ToastItem = { id: ++nextToastId, message, type }
  toasts.push(item)
  const timer = setTimeout(() => {
    toastTimers.delete(item.id)
    removeToast(item.id)
  }, TOAST_DURATION_MS)
  toastTimers.set(item.id, timer)
}

export function useMessageBox() {
  return {
    state: readonly(dialog),
    toasts: readonly(toasts),
    alert(title: string, message: string) {
      openDialog('alert', title, message)
    },
    confirm(title: string, message: string): Promise<boolean> {
      return new Promise((resolve) => {
        openDialog('confirm', title, message, resolve)
      })
    },
    toast(message: string, toastType: ToastType = 'success') {
      pushToast(message, toastType)
    },
    close,
  }
}
