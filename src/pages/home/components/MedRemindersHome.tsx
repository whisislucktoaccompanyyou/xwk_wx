import { useState, useCallback, useEffect } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import SvgIcon from '@/components/SvgIcon'
import { navigateTo } from '@/utils/navigate'

/** 与旧版 `MED_REMIND_KEY = 'med_reminders'` 一致 */
const MED_REMIND_KEY = 'med_reminders'

interface MedReminderItem {
  name: string
  time: string
}

function parseMedList(raw: unknown): MedReminderItem[] {
  try {
    let s: string
    if (raw == null || raw === '') return []
    if (typeof raw === 'string') s = raw
    else s = JSON.stringify(raw)
    const arr = JSON.parse(s) as unknown
    if (!Array.isArray(arr)) return []
    return arr
      .map((x): MedReminderItem | null => {
        if (x && typeof x === 'object' && 'name' in x && 'time' in x) {
          const o = x as { name: unknown; time: unknown }
          const name = typeof o.name === 'string' ? o.name : ''
          const time = typeof o.time === 'string' ? o.time : ''
          if (!name && !time) return null
          return { name: name || '用药', time: time || '—' }
        }
        return null
      })
      .filter((x): x is MedReminderItem => x !== null)
  } catch {
    return []
  }
}

/** 与旧版 .med-remind-home-* 结构一致 */
export default function MedRemindersHome() {
  const [items, setItems] = useState<MedReminderItem[]>([])

  const refresh = useCallback(() => {
    try {
      const raw = Taro.getStorageSync(MED_REMIND_KEY)
      setItems(parseMedList(raw))
    } catch {
      setItems([])
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  useDidShow(() => {
    refresh()
  })

  if (items.length === 0) return null

  return (
    <View className="med-remind-home-section">
      <View className="med-remind-home-card">
        <View className="med-remind-home-header">
          <View className="med-remind-home-icon">
            <SvgIcon name="clock" size={18} color="#fff" />
          </View>
          <View className="med-remind-home-title-group">
            <Text className="med-remind-home-title">今日用药提醒</Text>
            <Text className="med-remind-home-subtitle">按时服药，助力康复</Text>
          </View>
          <View className="med-remind-home-count">
            <Text className="med-remind-home-count-num">{items.length}</Text>
            <Text>项</Text>
          </View>
        </View>
        <View className="med-remind-home-list">
          {items.map((r, idx) => (
            <View
              key={`${r.name}-${r.time}-${idx}`}
              className="med-remind-home-item"
              style={{ animationDelay: `${idx * 0.08}s` }}
              onClick={() => navigateTo('/pages/profile/index')}
            >
              <View className="med-remind-home-item-left">
                <View className="med-remind-home-pill-icon">
                  <SvgIcon name="capsule" size={14} color="#b45309" />
                </View>
                <View className="med-remind-home-item-info">
                  <Text className="med-remind-home-name">{r.name}</Text>
                  <Text className="med-remind-home-time">{r.time}</Text>
                </View>
              </View>
              <Text className="med-remind-home-item-arrow">›</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}
