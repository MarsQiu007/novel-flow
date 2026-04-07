import { ref } from 'vue'
import { defineStore } from 'pinia'

export interface Toast {
  id: string
  type: 'info' | 'success' | 'warning' | 'error'
  title?: string
  message: string
  duration: number
  createdAt: number
}

export interface ToastInput {
  type?: Toast['type']
  title?: string
  message: string
  duration?: number
}

export const useNotificationStore = defineStore('notification', () => {
  const toasts = ref<Toast[]>([])

  function push(input: ToastInput): string {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const toast: Toast = {
      id,
      type: input.type ?? 'info',
      title: input.title,
      message: input.message,
      duration: input.duration ?? 5000,
      createdAt: Date.now()
    }
    toasts.value.push(toast)

    if (toast.duration > 0) {
      setTimeout(() => remove(id), toast.duration)
    }
    return id
  }

  function remove(id: string) {
    const idx = toasts.value.findIndex(t => t.id === id)
    if (idx !== -1) toasts.value.splice(idx, 1)
  }

  function clear() {
    toasts.value = []
  }

  function success(message: string, title?: string) {
    return push({ type: 'success', message, title })
  }

  function error(message: string, title?: string) {
    return push({ type: 'error', message, title, duration: 8000 })
  }

  function warning(message: string, title?: string) {
    return push({ type: 'warning', message, title, duration: 6000 })
  }

  function info(message: string, title?: string) {
    return push({ type: 'info', message, title })
  }

  return { toasts, push, remove, clear, success, error, warning, info }
})