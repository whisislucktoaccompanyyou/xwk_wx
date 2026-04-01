import { create } from 'zustand'

export interface ToastItem {
  id: number
  title: string
  message?: string
  senderLabel?: string  // 右上角标签，默认"系统"
  duration?: number     // ms, 0 = manual close only
}

interface ToastState {
  toasts: ToastItem[]
  show: (item: Omit<ToastItem, 'id'>) => void
  hide: (id: number) => void
}

let _nextId = 1

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],

  show(item) {
    const id = _nextId++
    set(s => ({ toasts: [...s.toasts, { ...item, id }] }))
  },

  hide(id) {
    set(s => ({ toasts: s.toasts.filter(t => t.id !== id) }))
  },
}))

/** 单条展示 */
export const showToast = (item: Omit<ToastItem, 'id'>) =>
  useToastStore.getState().show(item)

/** 批量错开展示，每条间隔 staggerMs（默认 400ms）*/
export const showToasts = (
  items: Omit<ToastItem, 'id'>[],
  staggerMs = 400,
) => {
  items.forEach((item, i) => {
    setTimeout(() => showToast(item), i * staggerMs)
  })
}
