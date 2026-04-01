import { create } from 'zustand'

export function fmt(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface CheckinState {
  records: Record<string, string[]>
  getTodayKey: () => string
  fmt: (d: Date) => string
  isChecked: (dateKey: string, id: string) => boolean
  toggle: (dateKey: string, id: string) => boolean
  getCheckedCount: (dateKey: string) => number
  totalDays: () => number
  consecutiveDays: () => number
  completionRate: (totalItems: number) => number
}

export const useCheckinStore = create<CheckinState>((set, get) => ({
  records: {},

  getTodayKey: () => fmt(new Date()),

  fmt,

  isChecked: (dateKey, id) => (get().records[dateKey] || []).includes(id),

  toggle: (dateKey, id) => {
    const records = { ...get().records }
    if (!records[dateKey]) records[dateKey] = []
    const idx = records[dateKey].indexOf(id)
    let checked: boolean
    if (idx >= 0) {
      records[dateKey] = records[dateKey].filter((_, i) => i !== idx)
      checked = false
    } else {
      records[dateKey] = [...records[dateKey], id]
      checked = true
    }
    set({ records })
    return checked
  },

  getCheckedCount: (dateKey) => (get().records[dateKey] || []).length,

  totalDays: () => Object.values(get().records).filter(v => v?.length > 0).length,

  consecutiveDays: () => {
    const { records } = get()
    let c = 0
    const today = new Date()
    for (let i = 0; i < 30; i++) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      if (records[fmt(d)]?.length > 0) c++
      else break
    }
    return c
  },

  completionRate: (totalItems) => {
    const { records } = get()
    const days = Object.values(records).filter(v => v?.length > 0)
    if (days.length === 0 || totalItems <= 0) return 0
    const totalCheckins = days.reduce((sum, v) => sum + v.length, 0)
    const totalPossible = days.length * totalItems
    return Math.round((totalCheckins / totalPossible) * 100)
  },
}))
