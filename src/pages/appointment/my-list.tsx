import { useState, useCallback, useEffect, useMemo } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { usePullDownRefresh } from '@tarojs/taro'
import { listMyAppointments } from '@/api/appointment'
import { normalizeDiagnosisStageType } from '@/api/patient'
import { useUserStore } from '@/store/user'
import SvgIcon from '@/components/SvgIcon'
import styles from './my-list.module.scss'

interface RawAppointment {
  id: number
  appointment_type?: string
  type?: string
  scheduled_time?: string
  preferred_time?: string
  status: string
  notes?: string | Record<string, string>
  stage_type?: string
  created_at?: string
  conclusion?: unknown
}

interface ParsedAppointment {
  id: number
  appointmentType: string
  scheduledTime: string
  preferredTime: string
  status: string
  notes: string
  stageType: string
  createdAt: string
  hasConclusion: boolean
}

const STAGE_META: Record<string, { label: string; ink: string; order: number }> = {
  pre_diagnosis: { label: '诊断前', ink: '#3d5c55', order: 0 },
  preoperative_prep: { label: '术前准备', ink: '#5a6b5c', order: 2 },
  surgery: { label: '入院手术', ink: '#7a5c4e', order: 3 },
  postoperative_recovery: { label: '术后康复', ink: '#5a6b5c', order: 4 },
  chemoradiotherapy: { label: '放化疗', ink: '#8b5c4e', order: 5 },
  follow_up: { label: '康复随访', ink: '#4a6b63', order: 6 },
}

const STATUS_MAP: Record<string, string> = {
  pending: '待处理',
  accepted: '已接受',
  scheduled: '已排期',
  confirmed: '已确认',
  completed: '已完成',
  cancelled: '已取消',
  no_show: '未到诊',
}

const TYPE_MAP: Record<string, string> = {
  video_call: '视频问诊',
  in_person: '线下面诊',
  admission: '入院手术',
}

function formatTime(iso: string): string {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  } catch { return iso }
}

function formatDate(iso: string): string {
  if (!iso) return ''
  try { return iso.slice(0, 10) } catch { return iso }
}

function displayNotes(notes: string | Record<string, string> | undefined): string {
  if (!notes) return ''
  if (typeof notes === 'object') {
    return ((notes as Record<string, string>).user_notes || '').replace(/\[ward:\w+\]\s*/g, '').trim()
  }
  if (typeof notes === 'string' && notes.startsWith('{')) {
    try {
      const parsed = JSON.parse(notes)
      return (parsed.user_notes || '').replace(/\[ward:\w+\]\s*/g, '').trim()
    } catch { /* fallthrough */ }
  }
  return (notes as string).replace(/\[ward:\w+\]\s*/g, '').trim()
}

function parseList(raw: unknown): ParsedAppointment[] {
  const arr = Array.isArray(raw) ? raw : []
  return (arr as RawAppointment[])
    .map(a => ({
      id: Number(a.id),
      appointmentType: a.appointment_type || a.type || '',
      scheduledTime: a.scheduled_time || '',
      preferredTime: a.preferred_time || '',
      status: a.status || 'pending',
      notes: typeof a.notes === 'string' ? a.notes : JSON.stringify(a.notes || ''),
      stageType: a.stage_type || 'pre_diagnosis',
      createdAt: a.created_at || '',
      hasConclusion: !!a.conclusion,
    }))
    .filter(x => x.id)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
}

interface StageGroup {
  type: string
  label: string
  ink: string
  order: number
  items: ParsedAppointment[]
}

export default function MyAppointmentListPage() {
  const { userInfo } = useUserStore()
  const [list, setList] = useState<ParsedAppointment[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedStages, setExpandedStages] = useState<Set<string>>(new Set())

  const load = useCallback(async () => {
    const pid = userInfo?.patientProfileId
    if (!pid) { setList([]); setLoading(false); return }
    setLoading(true)
    try {
      const raw = await listMyAppointments(pid)
      const parsed = parseList(raw)
      setList(parsed)
    } catch {
      setList([])
    } finally {
      setLoading(false)
    }
  }, [userInfo?.patientProfileId])

  useEffect(() => { load() }, [load])

  usePullDownRefresh(() => {
    load().finally(() => Taro.stopPullDownRefresh())
  })

  const stageGroups = useMemo<StageGroup[]>(() => {
    const map = new Map<string, ParsedAppointment[]>()
    for (const item of list) {
      const key = item.stageType
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(item)
    }
    return Array.from(map.entries())
      .map(([type, items]) => {
        const meta = STAGE_META[type] || STAGE_META.pre_diagnosis
        return { type, label: meta.label, ink: meta.ink, order: meta.order, items }
      })
      .sort((a, b) => a.order - b.order)
  }, [list])

  useEffect(() => {
    if (!stageGroups.length) return
    const cur = userInfo?.backendStageType || 'pre_diagnosis'
    const match = stageGroups.find(
      g => normalizeDiagnosisStageType(g.type) === normalizeDiagnosisStageType(cur)
    )
    if (match) {
      setExpandedStages(new Set([match.type]))
    } else {
      setExpandedStages(new Set(stageGroups.map(g => g.type)))
    }
  }, [stageGroups, userInfo?.backendStageType])

  const toggleStage = useCallback((type: string) => {
    setExpandedStages(prev => {
      const next = new Set(prev)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }, [])

  const goDetail = useCallback((id: number) => {
    Taro.navigateTo({ url: `/pages/appointment/detail?id=${id}` })
  }, [])

  const goBack = useCallback(() => {
    const pages = Taro.getCurrentPages()
    if (pages.length > 1) {
      Taro.navigateBack()
    } else {
      Taro.switchTab({ url: '/pages/home/index' })
    }
  }, [])

  return (
    <View className={styles.page}>
      <View className={styles.pageBg} />

      <View className={styles.pageHeader}>
        <View className={styles.headerBack} onClick={goBack}>
          <SvgIcon name='arrow' size={18} color='#2f4f4f' style={{ transform: 'rotate(180deg)' }} />
        </View>
        <View className={styles.headerTitles}>
          <Text className={styles.headerTitle}>我的预约</Text>
          <Text className={styles.headerSub}>按治疗阶段整理，便于回顾</Text>
        </View>
        <View className={styles.headerPlaceholder} />
      </View>

      <View className={styles.pageBody}>
        {loading ? (
          <View className={styles.loadingWrap}>
            <Text className={styles.loadingText}>加载中...</Text>
          </View>
        ) : list.length === 0 ? (
          <View className={styles.emptyState}>
            <View className={styles.emptyGlow} />
            <SvgIcon name='calendar' size={48} color='#a8bdb5' />
            <Text className={styles.emptyTitle}>暂无预约</Text>
            <Text className={styles.emptyDesc}>创建预约后，会按阶段出现在这里</Text>
          </View>
        ) : (
          <View className={styles.stageList}>
            {stageGroups.map(group => {
              const expanded = expandedStages.has(group.type)
              return (
                <View key={group.type} className={styles.stageItem}>
                  <View className={styles.stageTitleRow} onClick={() => toggleStage(group.type)}>
                    <View className={styles.stageRail} style={{ background: group.ink }} />
                    <View className={styles.stageTitleText}>
                      <Text className={styles.stageName}>{group.label}</Text>
                      <Text className={styles.stageMeta}>{group.items.length} 条</Text>
                    </View>
                    <SvgIcon name={expanded ? 'arrowUp' : 'arrowDown'} size={14} color='#9CA3AF' />
                  </View>

                  {expanded && (
                    <View className={styles.stageSheet}>
                      {group.items.map((appt, i) => {
                        const timeStr = appt.scheduledTime || appt.preferredTime
                        const timePrefix = appt.scheduledTime ? '确认' : '期望'
                        const notesText = displayNotes(appt.notes)
                        return (
                          <View
                            key={appt.id}
                            className={`${styles.apptItem} ${i < group.items.length - 1 ? styles.apptItemDiv : ''}`}
                            onClick={() => goDetail(appt.id)}
                          >
                            <View className={styles.apptLineTop}>
                              <Text className={styles.apptKind}>
                                {TYPE_MAP[appt.appointmentType] || appt.appointmentType}
                              </Text>
                              <Text className={`${styles.apptStatus} ${styles['status_' + appt.status] || ''}`}>
                                {STATUS_MAP[appt.status] || appt.status}
                              </Text>
                            </View>

                            {timeStr ? (
                              <View className={styles.apptTime}>
                                <SvgIcon name='clockCircle' size={14} color='#5a6e6e' />
                                <Text className={styles.apptTimeText}>
                                  {timePrefix} · {formatTime(timeStr)}
                                </Text>
                              </View>
                            ) : null}

                            {notesText ? (
                              <Text className={styles.apptNote}>{notesText}</Text>
                            ) : null}

                            <View className={styles.apptLineFoot}>
                              <Text className={styles.apptCreated}>{formatDate(appt.createdAt)}</Text>
                              {appt.hasConclusion ? (
                                <View className={styles.apptDoneTag}>
                                  <SvgIcon name='check' size={12} color='#2f6f4f' />
                                  <Text className={styles.apptDoneTagText}>已有结论</Text>
                                </View>
                              ) : (
                                <SvgIcon name='arrow' size={14} color='#c5d4cf' />
                              )}
                            </View>
                          </View>
                        )
                      })}
                    </View>
                  )}
                </View>
              )
            })}
          </View>
        )}
      </View>
    </View>
  )
}
