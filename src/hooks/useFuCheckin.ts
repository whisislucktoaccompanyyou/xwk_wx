import { useCallback, useMemo, useState } from 'react'
import Taro from '@tarojs/taro'

const FU_CHECKIN_KEY = 'xkw_fu_checkin_records'

export const fuSymptomOptions = [
  '发热',
  '疼痛加重',
  '伤口红肿并伴渗液',
  '呼吸困难',
  '胸闷胸痛',
  '恶心呕吐',
  '头晕乏力',
]

export interface FuCheckinRecord {
  temperature: string
  symptoms: string[]
  subStage: string
  submittedAt: string
}

function getFuCheckinDateKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function loadRecords(): Record<string, FuCheckinRecord> {
  try {
    const raw = Taro.getStorageSync(FU_CHECKIN_KEY)
    if (!raw || typeof raw !== 'string') return {}
    return JSON.parse(raw) as Record<string, FuCheckinRecord>
  } catch {
    return {}
  }
}

function saveRecords(records: Record<string, FuCheckinRecord>) {
  try {
    Taro.setStorageSync(FU_CHECKIN_KEY, JSON.stringify(records))
  } catch {
    /* ignore */
  }
}

export function useFuCheckin(currentCourseNode: string) {
  const [tick, setTick] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [temp, setTemp] = useState('')
  const [symptoms, setSymptoms] = useState<string[]>([])

  const todayKey = getFuCheckinDateKey()

  const todayRecord = useMemo(() => {
    void tick
    const records = loadRecords()
    return records[todayKey] ?? null
  }, [tick, todayKey])

  const doneToday = Boolean(todayRecord)

  const toggleSymptom = useCallback((sym: string) => {
    setSymptoms(prev => (prev.includes(sym) ? prev.filter(s => s !== sym) : [...prev, sym]))
  }, [])

  const submit = useCallback(() => {
    if (!temp.trim()) {
      Taro.showToast({ title: '请输入今日体温', icon: 'none' })
      return
    }
    const t = parseFloat(temp)
    if (Number.isNaN(t) || t < 34 || t > 43) {
      Taro.showToast({ title: '请输入合理的体温值', icon: 'none' })
      return
    }
    const records = loadRecords()
    records[todayKey] = {
      temperature: temp,
      symptoms: [...symptoms],
      subStage: currentCourseNode,
      submittedAt: new Date().toISOString(),
    }
    saveRecords(records)
    setShowForm(false)
    setTemp('')
    setSymptoms([])
    setTick(x => x + 1)
    const hasSymptoms = records[todayKey].symptoms.length > 0
    Taro.showToast({
      title: hasSymptoms ? '打卡已提交，请留意医生建议' : '打卡成功，恢复状况良好！',
      icon: 'none',
    })
  }, [temp, symptoms, todayKey, currentCourseNode])

  return {
    showForm,
    setShowForm,
    temp,
    setTemp,
    symptoms,
    toggleSymptom,
    todayRecord,
    doneToday,
    submit,
  }
}
