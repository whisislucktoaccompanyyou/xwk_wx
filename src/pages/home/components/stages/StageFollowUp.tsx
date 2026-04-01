import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDidShow } from '@tarojs/taro'
import { View, Text, Input } from '@tarojs/components'
import { Button, Calendar } from '@nutui/nutui-react-taro'
import type { UserInfo } from '@/types'
import SvgIcon from '@/components/SvgIcon'
import { getFollowUpSubNodes, getMainStageNodes } from '@/data/courseStages'
import { useAdmissionBooking } from '@/hooks/useAdmissionBooking'
import { useFuDoctorBooking } from '@/hooks/useFuDoctorBooking'
import { fuSymptomOptions, useFuCheckin } from '@/hooks/useFuCheckin'
import { formatDate, formatDisplayDate, extractCalendarDate } from '@/utils/format'
import { getDischargeDateFromUser, computeCurrentPostOpDay } from '@/utils/recoveryPostOp'
import { buildFollowUpSubNodesWithDates, computeFuSubStatus } from '@/utils/followUpTimeline'
import { computeActiveReviewReminders } from '@/utils/followUpReviewReminders'
import { navigateTo } from '@/utils/navigate'
import { useUserStore } from '@/store/user'
import { blockIfStageLocked } from './stageLocked'

interface Props {
  userInfo: UserInfo | null
  locked: boolean
}

const followUpSubStages = [
  { key: 'follow-up-1m', label: '1个月' },
  { key: 'follow-up-3m', label: '3个月' },
  { key: 'follow-up-6m', label: '6个月' },
  { key: 'follow-up-12m', label: '12个月' },
]

function fuCurrentSubLabel(currentCourseNode: string): string {
  if (currentCourseNode === 'follow-up-1m') return '1个月线下复查+出院第30天'
  const sub = followUpSubStages.find(s => s.key === currentCourseNode)
  return sub ? `${sub.label}随访` : '康复随访'
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

function normalizeFuCourseNode(raw: string | undefined | null): string {
  if (!raw || raw === 'follow-up') return 'follow-up-1m'
  return raw
}

export default function StageFollowUp({ userInfo, locked }: Props) {
  const updateProfile = useUserStore(s => s.updateProfile)
  const patientId = userInfo?.patientProfileId
  const { admissionBooking, refresh: refreshAdmission } = useAdmissionBooking(
    typeof patientId === 'number' ? patientId : undefined
  )

  const currentStage = userInfo?.currentStage ?? 0
  const rawCourse = userInfo?.currentCourseNode
  const currentCourseNode = normalizeFuCourseNode(rawCourse)

  const [previewSubKey, setPreviewSubKey] = useState<string | null>(null)

  useEffect(() => {
    if (!locked) setPreviewSubKey(null)
  }, [locked])

  const [expandedFuSubKey, setExpandedFuSubKey] = useState<string | null>(() => {
    const c = userInfo?.currentCourseNode
    if (!c || c === 'follow-up') return 'follow-up-1m'
    return c
  })

  /** 时间轴进度点仍用 store 的 currentCourseNode；下方卡片/提醒/打卡与展开行或锁定预览一致 */
  const effectiveCourseNode = useMemo(() => {
    if (locked && previewSubKey) return previewSubKey
    if (expandedFuSubKey) return expandedFuSubKey
    return currentCourseNode
  }, [locked, previewSubKey, currentCourseNode, expandedFuSubKey])

  const prevCourseNodeRef = useRef<string | null>(null)
  useEffect(() => {
    const n = currentCourseNode
    const prev = prevCourseNodeRef.current
    prevCourseNodeRef.current = n
    if (prev !== null && prev !== n) {
      setExpandedFuSubKey(n)
    }
  }, [currentCourseNode])

  const dischargeDate = useMemo(() => getDischargeDateFromUser(userInfo?.backendStageStartDate), [
    userInfo?.backendStageStartDate,
  ])
  const currentPostOpDay = useMemo(() => computeCurrentPostOpDay(dischargeDate), [dischargeDate])

  const isRecoveryLikeStage =
    currentStage === 4 || (currentStage === 6 && effectiveCourseNode === 'follow-up-1m')

  const activeReviewReminders = useMemo(
    () =>
      computeActiveReviewReminders({
        currentPostOpDay,
        currentCourseNode: effectiveCourseNode,
        isRecoveryLikeStage,
      }),
    [currentPostOpDay, effectiveCourseNode, isRecoveryLikeStage]
  )

  const followUpSubNodes = useMemo(
    () => buildFollowUpSubNodesWithDates(getFollowUpSubNodes(), admissionBooking.scheduledAt),
    [admissionBooking.scheduledAt]
  )

  const currentStageName = useMemo(() => {
    const cs = currentStage
    if (cs === 0) return '诊断前'
    const node = getMainStageNodes().find(n => n.stageIndex === cs)
    return node?.label ?? '当前阶段'
  }, [currentStage])

  const {
    showForm: showFuCheckin,
    setShowForm: setShowFuCheckin,
    temp: fuCheckinTemp,
    setTemp: setFuCheckinTemp,
    symptoms: fuCheckinSymptoms,
    toggleSymptom: toggleFuSymptom,
    todayRecord: fuCheckinTodayRecord,
    doneToday: fuCheckinDoneToday,
    submit: submitFuCheckin,
  } = useFuCheckin(effectiveCourseNode)

  const onFuSubStepClick = useCallback(
    (subKey: string) => {
      if (expandedFuSubKey === subKey) {
        setExpandedFuSubKey(null)
        return
      }
      setExpandedFuSubKey(subKey)
      if (locked) {
        setPreviewSubKey(subKey)
        return
      }
      updateProfile({ currentCourseNode: subKey })
    },
    [expandedFuSubKey, locked, updateProfile]
  )

  const backendStageId = userInfo?.backendStageId ?? null

  const {
    state: fuDoctorState,
    booking: fuDoctorBooking,
    setRequestDate: setFuDoctorDate,
    submitting: fuDoctorSubmitting,
    consultRemaining,
    submit: submitFuDoctor,
    enterCall: enterFuDoctorCall,
    refresh: refreshFuDoctor,
  } = useFuDoctorBooking(
    typeof patientId === 'number' ? patientId : undefined,
    backendStageId
  )

  const [showFuDoctorCal, setShowFuDoctorCal] = useState(false)
  const [fuUploadDone] = useState(false)

  useDidShow(() => {
    void refreshAdmission()
    void refreshFuDoctor()
  })

  const pickerMax = useMemo(() => formatDate(addDays(new Date(), 365)), [])
  const fuDoctorMinStr = useMemo(() => formatDate(addDays(new Date(), 3)), [])

  const subLabel = fuCurrentSubLabel(effectiveCourseNode)

  const onSubmitFuDoctor = useCallback(() => {
    if (blockIfStageLocked(locked)) return
    void submitFuDoctor()
  }, [locked, submitFuDoctor])

  const onEnterFuDoctorCall = useCallback(() => {
    if (blockIfStageLocked(locked)) return
    enterFuDoctorCall()
  }, [locked, enterFuDoctorCall])

  const goToUploadMaterial = useCallback(() => {
    if (blockIfStageLocked(locked)) return
    navigateTo('/pages/material/upload')
  }, [locked])

  const onSubmitFuCheckinClick = useCallback(() => {
    if (blockIfStageLocked(locked)) return
    submitFuCheckin()
  }, [locked, submitFuCheckin])

  return (
    <View>

      <View className="fu-sub-timeline">
        {followUpSubNodes.map((subNode, subIdx) => {
          const st = computeFuSubStatus(subNode.key, currentCourseNode, currentStage)
          const isSelected = effectiveCourseNode === subNode.key
          const isExpandedRow = expandedFuSubKey === subNode.key
          return (
            <View
              key={subNode.key}
              className={`fu-sub-step fu-sub-step--${st}${isSelected ? ' fu-sub-step--selected' : ''}${
                isExpandedRow ? ' fu-sub-step--expanded' : ''
              }`}
            >
              <View className="fu-sub-rail">
                <View className="fu-sub-dot">
                  {st === 'done' ? (
                    <SvgIcon name="success" size={10} color="#fff" />
                  ) : (
                    <View className="fu-sub-dot-inner" />
                  )}
                </View>
                {subIdx < followUpSubNodes.length - 1 ? <View className="fu-sub-spine" /> : null}
              </View>
              <View className="fu-sub-body">
                <View className="fu-sub-head" onClick={() => onFuSubStepClick(subNode.key)}>
                  <Text className="fu-sub-name">{subNode.label}</Text>
                  {subNode.date ? <Text className="fu-sub-date">{subNode.date}</Text> : null}
                  <View className="fu-sub-chevron">
                    <SvgIcon
                      name={expandedFuSubKey === subNode.key ? 'arrowUp' : 'arrowDown'}
                      size={12}
                      color="#9ca3af"
                    />
                  </View>
                </View>
                {expandedFuSubKey !== subNode.key ? (
                  <Text className="fu-sub-summary">{subNode.summary}</Text>
                ) : null}
              </View>
            </View>
          )
        })}
      </View>

      {expandedFuSubKey ? (
        <View className="fu-sub-content">
          <View className="stage-card-wrapper">
            {fuDoctorState === 'idle' ? (
              <View className="video-apply-card fu-apply-card">
                <View className="video-apply-head">
                  <Text className="video-apply-title">医生复诊视频预约</Text>
                  <Text className="fu-remaining-badge">剩余 {consultRemaining} 次</Text>
                </View>
                <Text className="video-apply-desc">
                  预约主治医生进行{subLabel}
                  视频复诊，评估恢复情况。全程共有 4 次视频咨询机会，请合理使用。
                </Text>
                <View className="video-apply-form">
                  <View className="date-picker-trigger" onClick={() => setShowFuDoctorCal(true)}>
                    <View className="date-picker-trigger-left">
                      <View className="date-picker-icon-wrap">
                        <SvgIcon name="calendar" size={20} color="#fff" />
                      </View>
                      <View className="date-picker-trigger-text">
                        <Text className="date-picker-label">预约日期</Text>
                        <Text
                          className={`date-picker-value ${fuDoctorBooking.requestDate ? '' : 'placeholder'}`}
                        >
                          {fuDoctorBooking.requestDate
                            ? formatDisplayDate(fuDoctorBooking.requestDate)
                            : '点击选择日期'}
                        </Text>
                      </View>
                    </View>
                    <SvgIcon name="arrow" size={14} color="#D0D5DD" />
                  </View>
                  <Button
                    type="primary"
                    block
                    className="medical-cta-btn"
                    disabled={!fuDoctorBooking.requestDate || consultRemaining <= 0}
                    loading={fuDoctorSubmitting}
                    onClick={() => void onSubmitFuDoctor()}
                  >
                    {consultRemaining <= 0 ? '咨询次数已用完' : '申请预约'}
                  </Button>
                </View>
              </View>
            ) : null}

            {fuDoctorState === 'pending' ? (
              <View className="bp-card bp-card--video">
                <View className="bp-header">
                  <View className="bp-icon-wrap bp-icon--video">
                    <SvgIcon name="video" size={18} color="#fff" />
                  </View>
                  <View className="bp-title-wrap">
                    <Text className="bp-title">医生复诊视频预约</Text>
                    <Text className="bp-subtitle">
                      {subLabel} · 在线复诊
                    </Text>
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
                    <Text className="bp-step-label">医生确认</Text>
                  </View>
                  <View className="bp-step-line" />
                  <View className="bp-step">
                    <View className="bp-step-dot" />
                    <Text className="bp-step-label">视频咨询</Text>
                  </View>
                </View>
                <View className="bp-info">
                  <View className="bp-info-row">
                    <SvgIcon name="calendar" size={15} />
                    <Text className="bp-info-label">申请日期</Text>
                    <Text className="bp-info-value">{fuDoctorBooking.requestDate}</Text>
                  </View>
                  <View className="bp-info-row">
                    <SvgIcon name="doctor" size={15} />
                    <Text className="bp-info-label">预约医生</Text>
                    <Text className="bp-info-value bp-info-value--muted">一周内确认</Text>
                  </View>
                </View>
                <View className="bp-tip">
                  <SvgIcon name="info" size={13} />
                  <Text>预约已提交，系统将在一周内安排医生并通知您</Text>
                </View>
                <View className="fu-remaining-inline">
                  <SvgIcon name="coupon" size={13} color="#7C3AED" />
                  <Text>
                    剩余 <Text style={{ fontWeight: '700' }}>{consultRemaining}</Text> 次视频咨询机会
                  </Text>
                </View>
              </View>
            ) : null}

            {fuDoctorState === 'confirmed' ? (
              <View className="video-notice-card">
                <View className="video-notice-header">
                  <View className="video-notice-icon">
                    <SvgIcon name="check" size={18} color="#fff" />
                  </View>
                  <View className="video-notice-title-wrap">
                    <Text className="video-notice-title">复诊咨询已确认</Text>
                    <Text className="video-notice-badge video-notice-badge--success">已确认</Text>
                  </View>
                </View>
                <View className="video-notice-info-list">
                  <View className="video-notice-info-row">
                    <SvgIcon name="clock" size={15} color="#f08c00" />
                    <Text className="video-notice-label">咨询时间</Text>
                    <Text className="video-notice-value">{fuDoctorBooking.scheduledAt || '待确认'}</Text>
                  </View>
                  <View className="video-notice-info-row">
                    <SvgIcon name="doctor" size={15} color="#10b981" />
                    <Text className="video-notice-label">预约医生</Text>
                    <Text className="video-notice-value">{fuDoctorBooking.doctorName}</Text>
                  </View>
                </View>
                <Button
                  type="primary"
                  block
                  className="medical-cta-btn"
                  onClick={() => void onEnterFuDoctorCall()}
                >
                  进入视频咨询
                </Button>
              </View>
            ) : null}

            {locked ? (
              <View className="stage-card-mask">
                <Text className="stage-card-mask-text">
                  请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
                </Text>
              </View>
            ) : null}
          </View>

          <View className="stage-card-wrapper">
            <View className="upload-report-card" onClick={goToUploadMaterial}>
              <View className="upload-report-top">
                <View className={`upload-report-check ${fuUploadDone ? 'checked' : ''}`}>
                  {fuUploadDone ? <SvgIcon name="success" size={14} color="#fff" /> : null}
                </View>
                <View className="upload-report-body">
                  <Text className="upload-report-title">上传复查资料</Text>
                  <Text className="upload-report-desc">
                    上传{subLabel}的复查报告、影像资料
                  </Text>
                </View>
              </View>
              <View className="upload-report-bottom">
                <Text className="upload-report-tag">
                  <SvgIcon name="clock" size={12} />
                  <Text> {subLabel}</Text>
                </Text>
                <View
                  className="upload-report-btn"
                  onClick={e => {
                    e.stopPropagation()
                    goToUploadMaterial()
                  }}
                >
                  <SvgIcon name="upload" size={14} color="#fff" />
                  <Text style={{ color: '#fff' }}> 去上传</Text>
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

          <View className="stage-card-wrapper">
            <View className="fu-checkin-card">
              <View className="fu-checkin-header">
                <View className="fu-checkin-header-left">
                  <View className="fu-checkin-icon-wrap">
                    <SvgIcon name="todoList" size={18} color="#fff" />
                  </View>
                  <Text className="fu-checkin-title">今日康复打卡</Text>
                </View>
                {!fuCheckinDoneToday && !showFuCheckin ? (
                  <View
                    className="fu-checkin-go-btn"
                    onClick={() => {
                      if (blockIfStageLocked(locked)) return
                      setShowFuCheckin(true)
                    }}
                  >
                    <Text>去打卡</Text>
                  </View>
                ) : null}
                {fuCheckinDoneToday ? (
                  <Text className="fu-checkin-done-badge">
                    <SvgIcon name="check" size={14} /> 已完成
                  </Text>
                ) : null}
              </View>
              {fuCheckinDoneToday && !showFuCheckin && fuCheckinTodayRecord ? (
                <View className="fu-checkin-done-summary">
                  <View className="fu-checkin-done-row">
                    <Text className="fu-checkin-done-label">体温</Text>
                    <Text className="fu-checkin-done-value">
                      {fuCheckinTodayRecord.temperature || '--'} ℃
                    </Text>
                  </View>
                  <View className="fu-checkin-done-row">
                    <Text className="fu-checkin-done-label">异常症状</Text>
                    <Text className="fu-checkin-done-value">
                      {fuCheckinTodayRecord.symptoms?.length
                        ? fuCheckinTodayRecord.symptoms.join('、')
                        : '无'}
                    </Text>
                  </View>
                </View>
              ) : null}
              {showFuCheckin ? (
                <View className="fu-checkin-form">
                  <View className="fu-checkin-field">
                    <Text className="fu-checkin-label">今日体温 (℃)</Text>
                    <Input
                      className="fu-checkin-input"
                      type="digit"
                      placeholder="例如: 36.5"
                      value={fuCheckinTemp}
                      onInput={e => setFuCheckinTemp(e.detail.value)}
                    />
                  </View>
                  <View className="fu-checkin-field">
                    <Text className="fu-checkin-label">是否有以下异常症状？(多选)</Text>
                    <View className="fu-checkin-symptom-grid">
                      {fuSymptomOptions.map(sym => (
                        <View
                          key={sym}
                          className={`fu-checkin-symptom-tag ${
                            fuCheckinSymptoms.includes(sym) ? 'fu-checkin-symptom-tag--active' : ''
                          }`}
                          onClick={() => {
                            if (blockIfStageLocked(locked)) return
                            toggleFuSymptom(sym)
                          }}
                        >
                          <Text>{sym}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                  <View className="fu-checkin-actions">
                    <View
                      className="fu-checkin-cancel-btn"
                      onClick={() => setShowFuCheckin(false)}
                    >
                      <Text>取消</Text>
                    </View>
                    <View className="fu-checkin-submit-btn" onClick={() => void onSubmitFuCheckinClick()}>
                      <Text>提交今日打卡</Text>
                    </View>
                  </View>
                </View>
              ) : null}
            </View>
            {locked ? (
              <View className="stage-card-mask">
                <Text className="stage-card-mask-text">
                  请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {activeReviewReminders.length > 0 ? (
        <View className="review-remind-section">
          {activeReviewReminders.map((r, ri) => (
            <View key={ri} className={`review-remind-card review-remind--${r.urgency}`}>
              <View className="review-remind-left">
                <View className={`review-remind-icon review-remind-icon--${r.urgency}`}>
                  <SvgIcon
                    name={r.urgency === 'urgent' ? 'bell' : r.urgency === 'soon' ? 'clock' : 'calendar'}
                    size={20}
                    color="#fff"
                  />
                </View>
                <View className="review-remind-info">
                  <Text className="review-remind-title">{r.title}</Text>
                  <Text className="review-remind-desc">{r.desc}</Text>
                  <View className="review-remind-tags">
                    {r.tags.map((t, ti) => (
                      <Text key={ti} className="review-remind-tag">
                        <SvgIcon name="check" size={10} /> {t}
                      </Text>
                    ))}
                  </View>
                </View>
              </View>
              {r.daysLeft >= 0 ? (
                <View className="review-remind-countdown">
                  <Text className="review-remind-days">{r.daysLeft}</Text>
                  <Text className="review-remind-unit">天后</Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <Calendar
        popup
        visible={showFuDoctorCal}
        viewMode="day"
        firstDayOfWeek={0}
        disableDate={() => false}
        startDate={fuDoctorMinStr}
        endDate={pickerMax}
        defaultValue={fuDoctorBooking.requestDate}
        onClose={() => setShowFuDoctorCal(false)}
        onConfirm={v => {
          setFuDoctorDate(extractCalendarDate(v))
          setShowFuDoctorCal(false)
        }}
        title="选择预约日期"
        confirmText="确认选择"
      />
    </View>
  )
}
