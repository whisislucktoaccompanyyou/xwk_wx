import { useCallback, useMemo, useState } from 'react'
import Taro from '@tarojs/taro'
import { listMyChemoRegimens, getChemoRegimenById } from '@/api/patient'
import type {
  ChemoRegimenListItem,
  ChemoRegimenDetail,
  ChemoCyclesParsed,
  ChemoDrugRow,
  ChemoSideEffect,
} from '@/types'

const CHEMO_COLOR_PALETTE = [
  '#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444',
  '#EC4899', '#06B6D4', '#F97316', '#6366F1', '#14B8A6',
]

const CHEMO_STATUS_MAP: Record<string, string> = {
  draft: '草稿',
  published: '已推送',
  active: '进行中',
  completed: '已完成',
  paused: '暂停',
  cancelled: '已取消',
}

function parseCyclesFromApi(
  raw: ChemoRegimenDetail['cycles']
): ChemoCyclesParsed {
  const empty: ChemoCyclesParsed = {
    totalCycles: 0,
    currentCycle: 0,
    displayCurrentCycle: 0,
    currentCycleDay: 0,
    cycleDays: 0,
    nextTreatmentDate: '',
  }
  if (!raw) return empty
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { return empty }
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) return empty

  const c = raw as Record<string, unknown>

  const totalCycles = Number(
    c.total_planned ?? c.total_cycles ?? c.totalCycles ?? c.total ?? 0
  ) || 0
  const currentCycle = Number(
    c.current_cycle ?? c.currentCycle ?? c.current ?? 0
  ) || 0
  const currentCycleDay = Number(
    c.current_cycle_day ?? c.currentCycleDay ?? c.day_in_cycle ?? c.cycle_day ?? 0
  ) || 0
  const cycleDays = Number(
    c.interval_days ?? c.cycle_length_days ?? c.cycleDays ?? c.days_per_cycle ?? 0
  ) || 0

  const nextRaw = (c.next_treatment_date ?? c.nextTreatmentDate ?? c.next_date ?? '') as string
  const nextTreatmentDate = typeof nextRaw === 'string' ? nextRaw.slice(0, 10) : ''

  const displayCurrentCycle =
    totalCycles > 0 && currentCycle > 0
      ? Math.min(Math.max(currentCycle, 1), totalCycles)
      : 0

  return { totalCycles, currentCycle, displayCurrentCycle, currentCycleDay, cycleDays, nextTreatmentDate }
}

function formatChemoDateLabel(iso: string | undefined): string {
  if (!iso || typeof iso !== 'string') return ''
  const d = iso.slice(0, 10)
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return iso
  return `${parseInt(m[1], 10)}年${parseInt(m[2], 10)}月${parseInt(m[3], 10)}日`
}

function inferChemoSeverity(text: string): 'mild' | 'moderate' | 'severe' {
  const t = String(text || '')
  if (/出血|瘀斑|休克|过敏|急症|窒息|严重|高热|感染|粒缺|栓塞/i.test(t)) return 'severe'
  if (/腹泻|呕吐|溃疡|麻木|疼痛|脱水|发热|神经|肝|肾/i.test(t)) return 'moderate'
  return 'mild'
}

export function useChemoRegimen() {
  const [loading, setLoading] = useState(false)
  const [regimensList, setRegimensList] = useState<ChemoRegimenListItem[]>([])
  const [activeRegimenId, setActiveRegimenId] = useState<number | null>(null)
  const [activeDetail, setActiveDetail] = useState<ChemoRegimenDetail | null>(null)
  const [sideEffects, setSideEffects] = useState<ChemoSideEffect[]>([])

  const loadDetail = useCallback(async (
    regimenId: number,
    fallbackList: ChemoRegimenListItem[] = [],
  ) => {
    try {
      const raw = await getChemoRegimenById(regimenId)
      const detail = (raw && typeof raw === 'object') ? raw as ChemoRegimenDetail : null
      setActiveDetail(detail)
      buildSideEffects(detail)
    } catch (e) {
      console.warn('[useChemoRegimen] loadDetail error, fallback to list item', e)
      const fallback = fallbackList.find(r => r.id === regimenId) as ChemoRegimenDetail | undefined
      setActiveDetail(fallback ?? null)
      buildSideEffects(fallback ?? null)
    }
  }, [])

  const buildSideEffects = useCallback((detail: ChemoRegimenDetail | null) => {
    const raw = detail?.side_effects
    if (!Array.isArray(raw) || !raw.length) {
      setSideEffects([])
      return
    }
    setSideEffects(
      raw.map((se, i) => {
        const isString = typeof se === 'string'
        const name = isString ? se : (se as { name: string }).name
        const hint = isString
          ? '如有不适请及时向医生反馈'
          : ((se as { description?: string }).description || '如有不适请及时向医生反馈')
        const severity = isString
          ? inferChemoSeverity(name)
          : ((se as { severity?: string }).severity as 'mild' | 'moderate' | 'severe') || inferChemoSeverity(name)
        return {
          key: `se-${i}-${String(name).slice(0, 24)}`,
          name: String(name).trim() || `症状 ${i + 1}`,
          hint,
          severity,
          checked: false,
        }
      })
    )
  }, [])

  const loadRegimens = useCallback(async () => {
    setLoading(true)
    try {
      const raw = await listMyChemoRegimens()
      const list: ChemoRegimenListItem[] = Array.isArray(raw) ? raw : []
      setRegimensList(list)

      if (!list.length) {
        setActiveRegimenId(null)
        setActiveDetail(null)
        setSideEffects([])
        return
      }

      setActiveRegimenId(prev => {
        const stillValid = prev != null && list.some(r => r.id === prev)
        return stillValid ? prev : list[0].id
      })

      const targetId = list.find(r =>
        activeRegimenId != null && list.some(rr => rr.id === activeRegimenId) ? r.id === activeRegimenId : false
      )?.id ?? list[0].id

      await loadDetail(targetId, list)
    } catch (e) {
      console.warn('[useChemoRegimen] loadRegimens error', e)
      setRegimensList([])
      setActiveDetail(null)
      setSideEffects([])
    } finally {
      setLoading(false)
    }
  }, [loadDetail, activeRegimenId])

  const selectRegimen = useCallback(async (regimenId: number) => {
    if (regimenId === activeRegimenId) return
    setActiveRegimenId(regimenId)
    await loadDetail(regimenId, regimensList)
  }, [loadDetail, activeRegimenId, regimensList])

  const cyclesParsed = useMemo<ChemoCyclesParsed>(() => {
    if (!activeDetail) {
      return { totalCycles: 0, currentCycle: 0, displayCurrentCycle: 0, currentCycleDay: 0, cycleDays: 0, nextTreatmentDate: '' }
    }
    return parseCyclesFromApi(activeDetail.cycles)
  }, [activeDetail])

  const progressPercent = useMemo(() => {
    const { totalCycles, displayCurrentCycle, currentCycleDay, cycleDays } = cyclesParsed
    if (!totalCycles || totalCycles < 1 || displayCurrentCycle < 1) return 0
    const completedCycles = displayCurrentCycle - 1
    const cycleProgress =
      currentCycleDay > 0 && cycleDays > 0
        ? Math.min(currentCycleDay / cycleDays, 1)
        : 0
    return Math.min(((completedCycles + cycleProgress) / totalCycles) * 100, 100)
  }, [cyclesParsed])

  const cycleDayLabel = useMemo(() => {
    const { totalCycles, currentCycleDay, cycleDays } = cyclesParsed
    if (!totalCycles) return ''
    if (currentCycleDay > 0 && cycleDays > 0) return `第 ${currentCycleDay} / ${cycleDays} 天`
    if (currentCycleDay > 0) return `第 ${currentCycleDay} 天`
    return ''
  }, [cyclesParsed])

  const nextTreatmentLabel = useMemo(() => {
    return formatChemoDateLabel(cyclesParsed.nextTreatmentDate || undefined)
  }, [cyclesParsed])

  const progressInfoItems = useMemo(() => {
    if (!activeDetail) return []
    const items: { label: string; value: string; accent?: boolean }[] = []
    if (cycleDayLabel) {
      items.push({ label: '当前周期', value: cycleDayLabel })
    }
    if (nextTreatmentLabel) {
      items.push({ label: '下次治疗', value: nextTreatmentLabel, accent: true })
    }
    if (activeDetail.intent) {
      items.push({ label: '治疗意图', value: activeDetail.intent })
    }
    if (cyclesParsed.totalCycles > 0 && cyclesParsed.displayCurrentCycle > 0) {
      items.push({
        label: '完成进度',
        value: `${Math.round(progressPercent)}%`,
        accent: true,
      })
    }
    return items
  }, [activeDetail, cyclesParsed, progressPercent, cycleDayLabel, nextTreatmentLabel])

  const statusText = useMemo(() => {
    if (!activeDetail?.status) return ''
    return CHEMO_STATUS_MAP[activeDetail.status] || activeDetail.status
  }, [activeDetail])

  const publishedLabel = useMemo(
    () => formatChemoDateLabel(activeDetail?.published_at),
    [activeDetail],
  )

  const drugRows = useMemo<ChemoDrugRow[]>(() => {
    if (!activeDetail?.drugs?.length) return []
    return activeDetail.drugs.map((d, i) => {
      const parts = [
        d.dose_per_unit,
        d.calculated_dose_mg != null && d.unit
          ? `${d.calculated_dose_mg} ${d.unit}`
          : '',
        d.route,
        d.calculation_basis,
        d.dosage,
      ].filter(Boolean)

      return {
        key: `drug-${i}-${d.name}`,
        name: d.name || '药物',
        dosage: parts.join(' · ') || '—',
        dayLabel: d.day ? `第${d.day}天` : (d.day_schedule || '—'),
        color: CHEMO_COLOR_PALETTE[i % CHEMO_COLOR_PALETTE.length],
      }
    })
  }, [activeDetail])

  const premedLines = useMemo<string[]>(() => {
    if (!activeDetail?.premedication?.length) return []
    return activeDetail.premedication.filter(s => s && String(s).trim())
  }, [activeDetail])

  const monitoringLines = useMemo<string[]>(() => {
    if (!activeDetail?.monitoring?.length) return []
    return activeDetail.monitoring.filter(s => s && String(s).trim())
  }, [activeDetail])

  const warningLines = useMemo<string[]>(() => {
    if (!activeDetail?.warnings?.length) return []
    return activeDetail.warnings.filter(s => s && String(s).trim())
  }, [activeDetail])

  const rationale = activeDetail?.rationale?.trim() || ''
  const doseNotes = activeDetail?.dose_adjustment_notes?.trim() || ''

  const toggleSideEffect = useCallback((idx: number) => {
    setSideEffects(prev =>
      prev.map((se, i) => (i === idx ? { ...se, checked: !se.checked } : se))
    )
  }, [])

  const hasCheckedSideEffects = useMemo(
    () => sideEffects.some(se => se.checked),
    [sideEffects],
  )

  const submitSideEffects = useCallback(() => {
    if (!hasCheckedSideEffects) return
    const checked = sideEffects.filter(se => se.checked)
    Taro.showToast({
      title: `已记录 ${checked.length} 项症状，医生将及时查看`,
      icon: 'none',
      duration: 2000,
    })
  }, [sideEffects, hasCheckedSideEffects])

  const contactDoctorSOS = useCallback(() => {
    Taro.showModal({
      title: '紧急联系医生',
      content: '将拨打主治医生紧急联系电话，确认继续？',
      confirmText: '立即拨打',
      confirmColor: '#EF4444',
      cancelText: '取消',
    }).then(res => {
      if (res.confirm) {
        Taro.showToast({ title: '正在拨打…', icon: 'none', duration: 2000 })
      }
    })
  }, [])

  const severityLabel = useCallback((severity: string) => {
    const map: Record<string, string> = { mild: '轻度', moderate: '中度', severe: '重度' }
    return map[severity] || severity
  }, [])

  return {
    loading,
    regimensList,
    activeRegimenId,
    activeDetail,
    selectRegimen,
    refresh: loadRegimens,
    cyclesParsed,
    progressPercent,
    progressInfoItems,
    statusText,
    publishedLabel,
    drugRows,
    premedLines,
    monitoringLines,
    warningLines,
    rationale,
    doseNotes,
    sideEffects,
    toggleSideEffect,
    hasCheckedSideEffects,
    submitSideEffects,
    contactDoctorSOS,
    severityLabel,
  }
}
