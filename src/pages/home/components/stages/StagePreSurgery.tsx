import { useState, useCallback, useMemo } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { Button } from '@nutui/nutui-react-taro'
import SvgIcon from '@/components/SvgIcon'
import type { UserInfo } from '@/types'
import { useUserStore } from '@/store/user'
import { useAdmissionBooking } from '@/hooks/useAdmissionBooking'
import { useCheckinStore } from '@/store/checkin'
import { createAdmissionAppointment, confirmAppointment } from '@/api/appointment'
import { recoveryPlan } from '@/data/mock'
import { medicationStopData } from '@/data/homeStageStatic'
import type { MedGroup } from '@/data/homeStageStatic'
import { formatDateTimeISO } from '@/utils/format'
import { getMainStageNodes } from '@/data/courseStages'
import { navigateTo } from '@/utils/navigate'
import { guardedNavigate, blockIfStageLocked } from './stageLocked'

interface Props {
  userInfo: UserInfo | null
  locked: boolean
}

function getMedGroupDrugCount(group: MedGroup): number {
  if (group.children) {
    return group.children.reduce((sum, c) => sum + c.drugs.length, 0)
  }
  return group.drugs?.length ?? 0
}

function parseDaysFromStopTime(stopTime: string): number | null {
  const dayMatch = stopTime.match(/(\d+)(?:\s*[-~]\s*(\d+))?\s*天/)
  if (dayMatch) return Number(dayMatch[2] || dayMatch[1])
  const hourMatch = stopTime.match(/(\d+)(?:\s*[-~]\s*(\d+))?\s*小时/)
  if (hourMatch) return Math.ceil(Number(hourMatch[2] || hourMatch[1]) / 24)
  return null
}

export default function StagePreSurgery({ userInfo, locked }: Props) {
  const currentStageName = useMemo(() => {
    const cs = userInfo?.currentStage ?? 0
    if (cs === 0) return '诊断前'
    const node = getMainStageNodes().find(n => n.stageIndex === cs)
    return node?.label ?? '当前阶段'
  }, [userInfo?.currentStage])

  const patientId = userInfo?.patientProfileId
  const { admissionBookingState, admissionBooking, refresh, refreshing } = useAdmissionBooking(
    typeof patientId === 'number' ? patientId : undefined,
  )
  const fetchCurrentStage = useUserStore(s => s.fetchCurrentStage)

  const [wardType, setWardType] = useState<'normal' | 'vip'>('normal')
  const [admissionSubmitting, setAdmissionSubmitting] = useState(false)
  const [confirmingAdmission, setConfirmingAdmission] = useState(false)

  useDidShow(() => {
    void refresh()
  })

  const checkinStore = useCheckinStore()
  const todayKey = checkinStore.getTodayKey()

  const [preRecoveryExpanded, setPreRecoveryExpanded] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<number[]>([])
  const [expandedSub, setExpandedSub] = useState<string[]>([])

  const toggleGroup = useCallback((gi: number) => {
    setExpandedGroups(prev => (prev.includes(gi) ? prev.filter(x => x !== gi) : [...prev, gi]))
  }, [])

  const toggleSub = useCallback((key: string) => {
    setExpandedSub(prev => (prev.includes(key) ? prev.filter(x => x !== key) : [...prev, key]))
  }, [])

  const toggleCheck = useCallback((id: string) => {
    checkinStore.toggle(todayKey, id)
  }, [checkinStore, todayKey])

  const isItemChecked = useCallback(
    (id: string) => checkinStore.isChecked(todayKey, id),
    [checkinStore, todayKey],
  )

  const doneCount = useMemo(
    () => recoveryPlan.items.filter(i => checkinStore.isChecked(todayKey, i.id)).length,
    [checkinStore, todayKey],
  )

  const medStopReminders = useMemo(() => {
    if (!admissionBooking.scheduledAt) return null
    const admDate = new Date(admissionBooking.scheduledAt)
    if (Number.isNaN(admDate.getTime())) return null
    const now = new Date()
    const daysUntilAdmission = Math.ceil((admDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    if (daysUntilAdmission < 0) return null

    const urgentDrugs: Array<{ name: string; stopTime: string; category: string }> = []
    for (const group of medicationStopData) {
      const sources = group.children || [group]
      for (const sub of sources) {
        for (const drug of sub.drugs || []) {
          const days = parseDaysFromStopTime(drug.stopTime)
          if (days !== null && daysUntilAdmission <= days) {
            urgentDrugs.push({ name: drug.name, stopTime: drug.stopTime, category: sub.category })
          }
        }
      }
    }
    return { daysUntilAdmission, urgentDrugs }
  }, [admissionBooking.scheduledAt])

  const submitAdmission = useCallback(async () => {
    if (blockIfStageLocked(locked)) return
    if (!wardType) {
      Taro.showToast({ title: '请先选择病房类型', icon: 'none' })
      return
    }
    const pid = userInfo?.patientProfileId
    if (!pid) {
      Taro.showToast({ title: '用户信息不完整，请重新登录', icon: 'none' })
      return
    }
    let stageId = userInfo?.backendStageId
    if (!stageId) {
      await fetchCurrentStage()
      stageId = useUserStore.getState().userInfo?.backendStageId ?? null
    }
    if (!stageId) {
      Taro.showToast({ title: '治疗阶段尚未就绪，请稍后再试', icon: 'none' })
      return
    }
    const wardLabel = wardType === 'vip' ? '国疗病房' : '普通病房'
    setAdmissionSubmitting(true)
    try {
      await createAdmissionAppointment({
        patient_id: Number(pid),
        stage_id: Number(stageId),
        ward_type: wardLabel,
        notes: `[ward:${wardType}] 入院申请`,
        admission_purpose: '住院治疗',
      })
      await refresh()
      Taro.showToast({ title: '入院申请已提交', icon: 'success' })
    } catch (e: unknown) {
      const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : '申请失败'
      Taro.showToast({ title: msg, icon: 'none' })
    } finally {
      setAdmissionSubmitting(false)
    }
  }, [locked, wardType, userInfo, refresh, fetchCurrentStage])

  const confirmAdmissionBooking = useCallback(async () => {
    if (blockIfStageLocked(locked)) return
    const aid = admissionBooking.appointmentId
    const pid = userInfo?.patientProfileId
    if (!aid || !pid) {
      Taro.showToast({ title: '预约信息不完整', icon: 'none' })
      return
    }
    setConfirmingAdmission(true)
    try {
      await confirmAppointment(aid, { patient_id: Number(pid) })
      await refresh()
      Taro.showToast({ title: '已确认入院安排', icon: 'success' })
    } catch (e: unknown) {
      const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : '确认失败'
      Taro.showToast({ title: msg, icon: 'none' })
    } finally {
      setConfirmingAdmission(false)
    }
  }, [locked, admissionBooking.appointmentId, userInfo?.patientProfileId, refresh])

  return (
    <View>
      {admissionBookingState === 'select_ward' && (
        <View className="stage-card-wrapper">
          <View className="admission-apply-card">
            <View className="admission-apply-head">
              <View className="admission-apply-head-left">
                <SvgIcon name="hotel" size={18} color="#2F4F4F" />
                <Text className="admission-apply-title">入院申请</Text>
              </View>
              <Text className="admission-apply-status">待申请</Text>
            </View>
            <Text className="admission-apply-desc">请选择病房类型并提交入院申请</Text>
            <View className="ward-options">
              <View
                className={`ward-option ${wardType === 'normal' ? 'ward-option--active' : ''}`}
                onClick={() => setWardType('normal')}
              >
                <Text className="ward-option-name">普通病房</Text>
                <Text className="ward-option-hint">排期约 1 个月</Text>
              </View>
              <View
                className={`ward-option ${wardType === 'vip' ? 'ward-option--active' : ''}`}
                onClick={() => setWardType('vip')}
              >
                <Text className="ward-option-name">国疗病房</Text>
                <Text className="ward-option-hint">排期约 1 周</Text>
              </View>
            </View>
            <Button
              type="primary"
              className="medical-cta-btn"
              loading={admissionSubmitting}
              disabled={locked}
              onClick={() => void submitAdmission()}
            >
              申请入院
            </Button>
          </View>
          {locked ? (
            <View className="stage-card-mask">
              <Text className="stage-card-mask-text">
                请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {admissionBookingState === 'pending_schedule' && (
        <View className="stage-card-wrapper">
          <View className="bp-card bp-card--admission">
            <View className="bp-header">
              <View className="bp-icon-wrap bp-icon--admission">
                <SvgIcon name="hotel" size={14} color="#fff" />
              </View>
              <View className="bp-title-wrap">
                <Text className="bp-title">入院申请</Text>
                <Text className="bp-subtitle">等待安排入院时间</Text>
              </View>
              <View className="bp-badge">
                <View className="bp-badge-dot" />
                <Text>已提交</Text>
              </View>
            </View>
            <View className="bp-progress">
              <View className="bp-step bp-step--done">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">提交申请</Text>
              </View>
              <View className="bp-step-line bp-step-line--done" />
              <View className="bp-step bp-step--active">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">床位安排</Text>
              </View>
              <View className="bp-step-line" />
              <View className="bp-step">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">办理入院</Text>
              </View>
            </View>
            <View className="bp-info">
              <View className="bp-info-row">
                <Text className="bp-info-label">病房类型</Text>
                <Text className="bp-info-value">{admissionBooking.wardType === 'vip' ? '国疗病房' : '普通病房'}</Text>
              </View>
              <View className="bp-info-row">
                <Text className="bp-info-label">预计等候</Text>
                <Text className="bp-info-value">{admissionBooking.wardType === 'vip' ? '约 1 周' : '约 1 个月'}</Text>
              </View>
            </View>
            <View className="bp-tip">
              <SvgIcon name="info" size={14} color="#92908e" />
              <Text>医生排定入院时间后，请点下方刷新；返回本页或从后台回到前台时也会自动同步一次</Text>
            </View>
            <Button
              type="default"
              plain
              size="small"
              className="medical-cta-btn medical-cta-btn--refresh"
              loading={refreshing}
              onClick={() => void refresh()}
            >
              刷新状态
            </Button>
          </View>
          {locked ? (
            <View className="stage-card-mask">
              <Text className="stage-card-mask-text">
                请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {admissionBookingState === 'pending_confirm' && (
        <View className="stage-card-wrapper">
          <View className="video-notice-card">
            <View className="video-notice-header">
              <View className="video-notice-icon">
                <SvgIcon name="bell" size={18} color="#fff" />
              </View>
              <View className="video-notice-title-wrap">
                <Text className="video-notice-title">入院时间通知</Text>
                <Text className="video-notice-badge">待确认</Text>
              </View>
            </View>
            <View className="video-notice-info-list">
              <View className="video-notice-info-row">
                <Text className="video-notice-label">拟定入院时间</Text>
                <Text className="video-notice-value">{formatDateTimeISO(admissionBooking.scheduledAt)}</Text>
              </View>
              <View className="video-notice-info-row">
                <Text className="video-notice-label">病房类型</Text>
                <Text className="video-notice-value">{admissionBooking.wardType === 'vip' ? '国疗病房' : '普通病房'}</Text>
              </View>
            </View>
            <Text className="video-notice-tip">请核对时间，确认即表示同意按该时间安排办理入院</Text>
            <Button
              type="primary"
              className="medical-cta-btn"
              loading={confirmingAdmission}
              onClick={() => void confirmAdmissionBooking()}
            >
              确认入院时间
            </Button>
            <Button
              type="default"
              plain
              size="small"
              className="medical-cta-btn medical-cta-btn--refresh"
              loading={refreshing}
              onClick={() => void refresh()}
            >
              刷新
            </Button>
          </View>
          {locked ? (
            <View className="stage-card-mask">
              <Text className="stage-card-mask-text">
                请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {admissionBookingState === 'confirmed' && (
        <View className="stage-card-wrapper">
          <View className="admission-confirmed-card">
            <View className="admission-apply-head">
              <Text className="admission-apply-title">入院安排</Text>
              <Text className="admission-confirmed-badge">已确认</Text>
            </View>
            <View className="admission-confirmed-info">
              <View className="admission-info-row">
                <Text className="admission-info-label">入院日期</Text>
                <Text className="admission-info-value">{admissionBooking.confirmedDate || formatDateTimeISO(admissionBooking.scheduledAt)}</Text>
              </View>
              <View className="admission-info-row">
                <Text className="admission-info-label">病房类型</Text>
                <Text className="admission-info-value">{admissionBooking.wardType === 'vip' ? '国疗病房' : '普通病房'}</Text>
              </View>
              <View className="admission-info-row">
                <Text className="admission-info-label">所属科室</Text>
                <Text className="admission-info-value">{admissionBooking.department || '胸外科'}</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* <View className="fitness-entry-section">
        <View className="fitness-entry-card">
          <View className="fitness-entry-left">
            <SvgIcon name="video" size={22} color="#2F4F4F" />
            <Text className="fitness-entry-title">体能训练指导</Text>
          </View>
          <View className="fitness-entry-btn medical-cta-btn" onClick={() => navigateTo('/pages/fitness/checkin/index')}>
            <Text className="fitness-entry-btn-label">去观看</Text>
          </View>
        </View>
      </View> */}

      <View className="stage-card-wrapper">
        <View className="upload-materials-card">
          <View
            className="upload-header pre-recovery-toggle"
            onClick={() => setPreRecoveryExpanded(!preRecoveryExpanded)}
          >
            <Text className="upload-title">今日预康复打卡</Text>
            <View className="pre-recovery-header-right">
              <Text className="fitness-badge">
                {doneCount}/{recoveryPlan.items.length}
              </Text>
              <SvgIcon name={preRecoveryExpanded ? 'arrowUp' : 'arrowDown'} size={14} color="#999" />
            </View>
          </View>
          {!preRecoveryExpanded && (
            <View className="pre-recovery-collapsed-action">
              {recoveryPlan.items.map(item => (
                <View
                  key={item.id}
                  className={`pre-recovery-mini-item ${isItemChecked(item.id) ? 'mini-item--done' : ''}`}
                  onClick={() => toggleCheck(item.id)}
                >
                  <View className={`mini-item-dot ${isItemChecked(item.id) ? 'mini-item-dot--done' : ''}`}>
                    {isItemChecked(item.id) ? <SvgIcon name="success" size={12} color="#fff" /> : null}
                  </View>
                  <Text className="mini-item-name">{item.name}</Text>
                </View>
              ))}
            </View>
          )}
          <View className={`pre-recovery-body ${preRecoveryExpanded ? '' : 'pre-recovery-body--collapsed'}`}>
            <View className="upload-task-list">
              {recoveryPlan.items.map(item => (
                <View
                  key={item.id}
                  className={`upload-task-item ${isItemChecked(item.id) ? 'uploaded' : ''}`}
                  onClick={() => toggleCheck(item.id)}
                >
                  <View className={`upload-task-dot ${isItemChecked(item.id) ? 'uploaded' : ''}`}>
                    {isItemChecked(item.id) ? <SvgIcon name="success" size={12} color="#fff" /> : null}
                  </View>
                  <View className="upload-task-info">
                    <Text className="upload-task-name">{item.name}</Text>
                    <Text className="upload-task-status">{item.desc}</Text>
                  </View>
                  {!isItemChecked(item.id) ? (
                    <Text className="fitness-checkin-btn">打卡</Text>
                  ) : (
                    <Text className="fitness-done-tag">已打卡</Text>
                  )}
                </View>
              ))}
            </View>
            <View className="pre-recovery-footer" onClick={() => guardedNavigate(locked, '/pages/recovery/checkin')}>
              <Text className="pre-recovery-link">查看打卡日历与统计</Text>
              <SvgIcon name="arrow" size={14} color="#D97706" />
            </View>
          </View>
        </View>
        {locked ? (
          <View className="stage-card-mask">
            <Text className="stage-card-mask-text">
              请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
            </Text>
          </View>
        ) : null}
      </View>

      <View className="edu-video-card" onClick={() => navigateTo('/pages/education/list?category=admission')}>
        <View className="edu-video-card__inner">
          <View className="edu-video-card__icon">
            <SvgIcon name="playCircle" size={24} color="#fff" />
          </View>
          <View className="edu-video-card__body">
            <Text className="edu-video-card__title">观看宣教视频</Text>
            <Text className="edu-video-card__desc">了解术前注意事项，做好充分准备</Text>
          </View>
          <View className="edu-video-card__action">
            <Text className="edu-video-card__tag">宣教</Text>
            <SvgIcon name="arrow" size={14} color="#D97706" />
          </View>
        </View>
      </View>

      {medStopReminders && medStopReminders.urgentDrugs.length > 0 && (
        <View className="med-stop-reminder-section">
          <View className="med-stop-reminder-card">
            <View className="med-stop-reminder-header">
              <SvgIcon name="warning" size={18} color="#EF4444" />
              <Text className="med-stop-reminder-title">停药提醒</Text>
            </View>
            <Text className="med-stop-reminder-desc">
              距离入院还有 {medStopReminders.daysUntilAdmission} 天，以下药物需注意停药：
            </Text>
            <View className="med-stop-reminder-list">
              {medStopReminders.urgentDrugs.map(drug => (
                <View key={drug.name} className="med-stop-reminder-item">
                  <SvgIcon name="capsule" size={14} color="#EF4444" />
                  <Text className="med-stop-reminder-drug">{drug.name}</Text>
                  <Text className="med-stop-reminder-time">停药 {drug.stopTime}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      <View className="med-stop-section">
        <View className="section-label">
          <SvgIcon name="warning" size={16} color="#F59E0B" />
          <Text>停药须知</Text>
          <Text className="med-stop-hint">系统会在术前对应天数进行提醒</Text>
        </View>
        <View className="med-stop-card">
          {medicationStopData.map((group, gi) => (
            <View key={group.category} className="med-group">
              <View className="med-group-header" onClick={() => toggleGroup(gi)}>
                <View className="med-group-left">
                  <View className="med-group-dot" style={{ background: group.color }} />
                  <Text className="med-group-name">{group.category}</Text>
                  <Text className="med-group-count">{getMedGroupDrugCount(group)}种</Text>
                </View>
                <SvgIcon name={expandedGroups.includes(gi) ? 'arrowUp' : 'arrowDown'} size={14} color="#999" />
              </View>
              {expandedGroups.includes(gi) && (
                <View>
                  {group.children
                    ? group.children.map((sub, si) => {
                        const key = `${gi}-${si}`
                        return (
                          <View key={sub.category} className="med-sub-group">
                            <View className="med-sub-group-header" onClick={() => toggleSub(key)}>
                              <View className="med-group-left">
                                <View className="med-sub-group-dot" style={{ background: sub.color }} />
                                <Text className="med-sub-group-name">{sub.category}</Text>
                                <Text className="med-group-count">{sub.drugs.length}种</Text>
                              </View>
                              <SvgIcon name={expandedSub.includes(key) ? 'arrowUp' : 'arrowDown'} size={14} color="#999" />
                            </View>
                            {expandedSub.includes(key) && (
                              <View className="med-drug-list">
                                {sub.drugs.map(drug => (
                                  <View key={drug.name} className="med-drug-item">
                                    <Text className="med-drug-name">{drug.name}</Text>
                                    <Text className="med-drug-time" style={{ color: sub.color }}>
                                      停药 {drug.stopTime}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            )}
                          </View>
                        )
                      })
                    : (
                        <View className="med-drug-list">
                          {(group.drugs || []).map(drug => (
                            <View key={drug.name} className="med-drug-item">
                              <Text className="med-drug-name">{drug.name}</Text>
                              <Text className="med-drug-time" style={{ color: group.color }}>
                                停药 {drug.stopTime}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                </View>
              )}
            </View>
          ))}
        </View>
      </View>

    </View>
  )
}

