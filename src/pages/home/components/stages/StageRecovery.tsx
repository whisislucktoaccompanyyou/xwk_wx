import { useCallback, useEffect, useMemo, useState } from 'react'
import Taro, { useDidShow } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import { Button, Calendar } from '@nutui/nutui-react-taro'
import type { UserInfo, StageRecord } from '@/types'
import SvgIcon from '@/components/SvgIcon'
import { formatDate, formatDateTimeISO, formatDisplayDate, parseConsultScheduleParts, extractCalendarDate } from '@/utils/format'
import {
  buildRecoveryTimeline,
  dischargeDayToCalendarDate,
  getDischargeDateFromUser,
  computeCurrentPostOpDay,
} from '@/utils/recoveryPostOp'
import { getMainStageNodes } from '@/data/courseStages'
import { usePostOpOfflineReview } from '@/hooks/usePostOpOfflineReview'
import { useRecoveryVideoBooking } from '@/hooks/useRecoveryVideoBooking'
import { blockIfStageLocked, guardedNavigate } from './stageLocked'

interface Props {
  userInfo: UserInfo | null
  locked: boolean
  stageRecords: StageRecord[]
}

const CONSULT_REMAINING_KEY = 'xkw_consult_remaining'

const painReliefTips: { color: string; text: string }[] = [
  { color: '#2E8AE6', text: '冰敷患处15-20分钟，每日2-3次' },
  { color: '#10B981', text: '遵医嘱服用止痛药物（如布洛芬）' },
  { color: '#F59E0B', text: '避免剧烈运动，保持伤口干燥' },
  { color: '#EF4444', text: '若疼痛持续加重，请及时联系医生' },
]

function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export default function StageRecovery({ userInfo, locked, stageRecords }: Props) {
  const patientId = userInfo?.patientProfileId ?? undefined
  const backendStageId = userInfo?.backendStageId ?? undefined

  const dischargeDate = useMemo(() => getDischargeDateFromUser(userInfo?.backendStageStartDate), [
    userInfo?.backendStageStartDate,
  ])
  const currentPostOpDay = useMemo(() => computeCurrentPostOpDay(dischargeDate), [dischargeDate])
  const recoveryTimeline = useMemo(
    () => buildRecoveryTimeline(dischargeDate, true),
    [dischargeDate]
  )

  const currentStageName = useMemo(() => {
    const cs = userInfo?.currentStage ?? 0
    if (cs === 0) return '诊断前'
    const node = getMainStageNodes().find(n => n.stageIndex === cs)
    return node?.label ?? '当前阶段'
  }, [userInfo?.currentStage])

  const [consultRemaining, setConsultRemaining] = useState(4)
  const [painConfirmed, setPainConfirmed] = useState(false)

  const [showPostOpReviewCal, setShowPostOpReviewCal] = useState(false)
  const [showRecoveryCal, setShowRecoveryCal] = useState(false)

  const {
    uiState: postOpUi,
    booking: postOpBooking,
    requestDateDraft,
    setRequestDateDraft,
    loading: postOpLoading,
    submit: submitPostOpOffline,
    refresh: refreshPostOpOffline,
  } = usePostOpOfflineReview(patientId, backendStageId ?? null)

  const {
    videoState,
    booking: recoveryBooking,
    setRequestDate: setRecoveryRequestDate,
    submit: submitRecoveryVideo,
    confirmNotice: confirmRecoveryNotice,
    refresh: refreshRecoveryVideo,
  } = useRecoveryVideoBooking(patientId, backendStageId ?? null)

  useEffect(() => {
    try {
      const v = Taro.getStorageSync(CONSULT_REMAINING_KEY)
      if (v !== '' && v != null) {
        const n = parseInt(String(v), 10)
        if (!Number.isNaN(n)) setConsultRemaining(n)
      }
    } catch {
      /* ignore */
    }
  }, [])

  useDidShow(() => {
    void refreshPostOpOffline()
    void refreshRecoveryVideo()
  })

  const pickerMinToday = useMemo(() => formatDate(new Date()), [])
  const pickerMax = useMemo(() => formatDate(addDays(new Date(), 365)), [])
  const recoveryPickerMin = useMemo(() => formatDate(addDays(new Date(), 3)), [])

  const postOpDate = useCallback(
    (day: number) => dischargeDayToCalendarDate(dischargeDate, day),
    [dischargeDate]
  )

  const recoveryScheduleParts = useMemo(
    () => (recoveryBooking.scheduledAt ? parseConsultScheduleParts(recoveryBooking.scheduledAt) : null),
    [recoveryBooking.scheduledAt]
  )

  const uploadedRecordCount = useMemo(
    () => stageRecords.filter(r => r.record_type === 'ct_scan' || r.record_type === 'blood_test').length,
    [stageRecords],
  )

  const consultCardTitle = '康复视频咨询预约'
  const consultCardDesc = '预约护理团队康复视频咨询，请选择 3 日后的日期'

  const onSubmitPostOp = useCallback(() => {
    if (blockIfStageLocked(locked)) return
    void submitPostOpOffline()
  }, [locked, submitPostOpOffline])

  const onSubmitRecovery = useCallback(() => {
    if (blockIfStageLocked(locked)) return
    submitRecoveryVideo({ isDoctorReview: false })
  }, [locked, submitRecoveryVideo])

  const onConfirmRecoveryNotice = useCallback(() => {
    if (blockIfStageLocked(locked)) return
    confirmRecoveryNotice()
  }, [locked, confirmRecoveryNotice])

  const postOpDisplayDate = postOpBooking.requestDate || requestDateDraft

  return (
    <View>

      <View className="stage-card-wrapper">
        <View className="recovery-tl-section">
          <Text className="section-label">术后康复 · 出院第{currentPostOpDay}天</Text>
          <View className="tl-cards">
            {recoveryTimeline.map((rcNode, ni) => {
              const clickable = Boolean(rcNode.route)
              return (
                <View key={`${rcNode.day}-${ni}`} className="tl-card-wrap">
                  <View
                    className={`tl-card ${
                      rcNode.done ? 'tl-card--done' : ''
                    } ${!rcNode.done && rcNode.day > currentPostOpDay ? 'tl-card--upcoming' : ''} ${
                      rcNode.type === 'review' ? 'tl-card--review' : ''
                    } ${clickable ? 'tl-card--clickable' : ''}`}
                    onClick={() => {
                      if (rcNode.route) guardedNavigate(locked, rcNode.route)
                    }}
                  >
                    <View className="tl-card-icon">
                      {rcNode.done ? (
                        <SvgIcon name="success" size={14} color="#fff" />
                      ) : rcNode.type === 'review' ? (
                        <SvgIcon name="calendar" size={14} color="#fff" />
                      ) : (
                        <SvgIcon name="clock" size={14} color="#fff" />
                      )}
                    </View>
                    <Text className="tl-card-day">
                      {rcNode.fixedDate || postOpDate(rcNode.day)}
                      {!rcNode.fixedDate ? (
                        <Text className="tl-card-date">第{rcNode.day}天</Text>
                      ) : null}
                    </Text>
                    <Text className="tl-card-label">{rcNode.label}</Text>
                    {rcNode.done ? (
                      <Text className="tl-card-badge tl-card-badge--done">已完成</Text>
                    ) : rcNode.type === 'review' ? (
                      <Text className="tl-card-badge tl-card-badge--review">待预约</Text>
                    ) : !rcNode.done && rcNode.day > currentPostOpDay ? (
                      <Text className="tl-card-badge tl-card-badge--pending">待完成</Text>
                    ) : null}
                  </View>
                </View>
              )
            })}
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
        <View
          className="upload-report-card"
          onClick={() => guardedNavigate(locked, '/pages/material/upload')}
        >
          <View className="upload-report-top">
            <View className={`upload-report-check ${uploadedRecordCount > 0 ? 'checked' : ''}`}>
              {uploadedRecordCount > 0 ? <SvgIcon name="success" size={14} color="#fff" /> : null}
            </View>
            <View className="upload-report-body">
              <Text className="upload-report-title">上传检查报告</Text>
              <Text className="upload-report-desc">
                {uploadedRecordCount > 0 ? `已上传 ${uploadedRecordCount} 份资料` : 'CT、验血等资料'}
              </Text>
            </View>
          </View>
          <View className="upload-report-bottom">
            <View className="upload-report-tag">
              <Text>术后康复</Text>
            </View>
            <View
              className="upload-report-btn"
              onClick={e => {
                e.stopPropagation()
                guardedNavigate(locked, '/pages/material/upload')
              }}
            >
              <Text className="upload-report-btn-inner">去完成</Text>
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
        <View className="offline-appt-card-section post-op-offline-review-section">
          {postOpUi === 'request_form' ? (
            <View className="video-apply-card">
              <View className="video-apply-head">
                <Text className="video-apply-title">术后复查预约申请</Text>
                <Text className="video-apply-status">待申请</Text>
              </View>
              <Text className="video-apply-desc">
                请选择期望到院复查日期并提交申请，医院将在一周内确认具体到院时间。
              </Text>
              <View className="video-apply-form">
                <View className="date-picker-trigger" onClick={() => setShowPostOpReviewCal(true)}>
                  <View className="date-picker-trigger-left">
                    <View className="date-picker-icon-wrap">
                      <SvgIcon name="calendar" size={20} color="#fff" />
                    </View>
                    <View className="date-picker-trigger-text">
                      <Text className="date-picker-label">期望时间</Text>
                      <Text
                        className={`date-picker-value ${postOpDisplayDate ? '' : 'placeholder'}`}
                      >
                        {postOpDisplayDate ? formatDisplayDate(postOpDisplayDate) : '点击选择复查时间'}
                      </Text>
                    </View>
                  </View>
                  <SvgIcon name="arrow" size={14} color="#D0D5DD" />
                </View>
                <Button
                  type="primary"
                  block
                  className="medical-cta-btn"
                  loading={postOpLoading}
                  onClick={() => void onSubmitPostOp()}
                >
                  提交预约申请
                </Button>
              </View>
            </View>
          ) : postOpUi === 'pending_confirm' ? (
            <View className="bp-card bp-card--video">
              <View className="bp-header">
                <View className="bp-icon-wrap bp-icon--video">
                  <SvgIcon name="location" size={18} color="#fff" />
                </View>
                <View className="bp-title-wrap">
                  <Text className="bp-title">术后复查预约</Text>
                  <Text className="bp-subtitle">医院到院复查</Text>
                </View>
                <View className="bp-badge">
                  <View className="bp-badge-dot" />
                  <Text>待确认</Text>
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
                  <Text className="bp-step-label">医院确认</Text>
                </View>
                <View className="bp-step-line" />
                <View className="bp-step">
                  <View className="bp-step-dot" />
                  <Text className="bp-step-label">到院复查</Text>
                </View>
              </View>
              <View className="bp-info">
                <View className="bp-info-row">
                  <SvgIcon name="calendar" size={15} />
                  <Text className="bp-info-label">期望时间</Text>
                  <Text className="bp-info-value">
                    {postOpBooking.requestDate ? formatDisplayDate(postOpBooking.requestDate) : '—'}
                  </Text>
                </View>
                <View className="bp-info-row">
                  <SvgIcon name="doctor" size={15} />
                  <Text className="bp-info-label">预约医生</Text>
                  <Text className="bp-info-value bp-info-value--muted">待医院分配</Text>
                </View>
              </View>
              <View className="bp-tip">
                <SvgIcon name="info" size={13} />
                <Text>预约申请已提交，医院将尽快确认并安排时间</Text>
              </View>
            </View>
          ) : (
            <View className="video-notice-card">
              <View className="video-notice-header">
                <View className="video-notice-icon">
                  <SvgIcon name="location" size={18} color="#fff" />
                </View>
                <View className="video-notice-title-wrap">
                  <Text className="video-notice-title">复查时间通知</Text>
                  <Text
                    className={`video-notice-badge ${
                      String(postOpBooking.status).toLowerCase() === 'completed'
                        ? 'video-notice-badge--success'
                        : ''
                    }`}
                  >
                    {String(postOpBooking.status).toLowerCase() === 'completed' ? '已完成' : '已确认'}
                  </Text>
                </View>
              </View>
              <View className="video-notice-info-list">
                <View className="video-notice-info-row">
                  <SvgIcon name="clock" size={15} color="#f08c00" />
                  <Text className="video-notice-label">复查时间</Text>
                  <Text className="video-notice-value">
                    {postOpBooking.scheduledAt
                      ? formatDateTimeISO(postOpBooking.scheduledAt)
                      : postOpBooking.requestDate
                        ? formatDisplayDate(postOpBooking.requestDate)
                        : '—'}
                  </Text>
                </View>
                <View className="video-notice-info-row">
                  <SvgIcon name="doctor" size={15} color="#10b981" />
                  <Text className="video-notice-label">预约医生</Text>
                  <Text className="video-notice-value">
                    {postOpBooking.assignedDoctorId ? '已分配主治医生' : '已分配'}
                  </Text>
                </View>
              </View>
              <Text className="video-notice-tip">请按预约时间到院参加复查，如有变动请联系医院</Text>
            </View>
          )}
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
        <View className="recovery-video-section">
          {videoState === 'booking_open' ? (
            <View className="rv-consult-remaining-pill">
              <Text className="rv-consult-badge">剩余 {consultRemaining} 次</Text>
            </View>
          ) : null}

          {videoState === 'booking_open' ? (
              <View className="video-apply-card">
              <View className="video-apply-head">
                <Text className="video-apply-title">{consultCardTitle}</Text>
                <Text className="video-apply-status">待申请</Text>
              </View>
              <Text className="video-apply-desc">{consultCardDesc}</Text>
              <View className="video-apply-form">
                <View className="date-picker-trigger" onClick={() => setShowRecoveryCal(true)}>
                  <View className="date-picker-trigger-left">
                    <View className="date-picker-icon-wrap">
                      <SvgIcon name="calendar" size={20} color="#fff" />
                    </View>
                    <View className="date-picker-trigger-text">
                      <Text className="date-picker-label">预约日期</Text>
                      <Text
                        className={`date-picker-value ${recoveryBooking.requestDate ? '' : 'placeholder'}`}
                      >
                        {recoveryBooking.requestDate
                          ? formatDisplayDate(recoveryBooking.requestDate)
                          : '点击选择日期'}
                      </Text>
                    </View>
                  </View>
                  <SvgIcon name="arrow" size={14} color="#D0D5DD" />
                </View>
                <Button type="primary" block className="medical-cta-btn" onClick={() => onSubmitRecovery()}>
                  申请预约
                </Button>
              </View>
            </View>
          ) : null}

          {videoState === 'notice_pending_confirm' && !recoveryBooking.scheduledAt ? (
            <View className="bp-card bp-card--video">
              <View className="bp-header">
                <View className="bp-icon-wrap bp-icon--video">
                  <SvgIcon name="video" size={18} color="#fff" />
                </View>
                <View className="bp-title-wrap">
                  <Text className="bp-title">康复视频预约</Text>
                  <Text className="bp-subtitle">护理团队远程视频</Text>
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
                  <Text className="bp-step-label">团队确认</Text>
                </View>
                <View className="bp-step-line" />
                <View className="bp-step">
                  <View className="bp-step-dot" />
                  <Text className="bp-step-label">开始咨询</Text>
                </View>
              </View>
              <View className="bp-info">
                <View className="bp-info-row">
                  <SvgIcon name="calendar" size={15} />
                  <Text className="bp-info-label">申请日期</Text>
                  <Text className="bp-info-value">{recoveryBooking.requestDate}</Text>
                </View>
                <View className="bp-info-row">
                  <SvgIcon name="doctor" size={15} />
                  <Text className="bp-info-label">预约团队</Text>
                  <Text className="bp-info-value bp-info-value--muted">三日内确认</Text>
                </View>
              </View>
              <View className="bp-tip">
                <SvgIcon name="info" size={13} />
                <Text>申请已提交，三日内将确认时间并通知您</Text>
              </View>
            </View>
          ) : null}

          {videoState === 'notice_pending_confirm' && recoveryBooking.scheduledAt ? (
            <View className="video-notice-card">
              <View className="video-notice-header">
                <View className="video-notice-icon">
                  <SvgIcon name="bell" size={18} color="#fff" />
                </View>
                <View className="video-notice-title-wrap">
                  <Text className="video-notice-title">康复视频咨询时间通知</Text>
                  <Text className="video-notice-badge">待确认</Text>
                </View>
              </View>
              <View className="video-notice-info-list">
                <View className="video-notice-info-row">
                  <SvgIcon name="clock" size={15} color="#f08c00" />
                  <Text className="video-notice-label">咨询时间</Text>
                  <Text className="video-notice-value">
                    {formatDateTimeISO(recoveryBooking.scheduledAt)}
                  </Text>
                </View>
                <View className="video-notice-info-row">
                  <SvgIcon name="doctor" size={15} color="#10b981" />
                  <Text className="video-notice-label">护理团队</Text>
                  <Text className="video-notice-value">
                    {recoveryBooking.doctorName} · {recoveryBooking.doctorTitle}
                  </Text>
                </View>
              </View>
              <Text className="video-notice-tip">请确认收到通知，并准时参加视频咨询</Text>
              <Button
                type="primary"
                block
                className="medical-cta-btn"
                onClick={() => void onConfirmRecoveryNotice()}
              >
                确认并准时参加
              </Button>
            </View>
          ) : null}

          {videoState === 'session_ready' ? (
            <View className="video-session-card">
              <View className="vs-header">
                <View className="vs-icon-wrap">
                  <SvgIcon name="phone" size={18} color="#fff" />
                </View>
                <View className="vs-title-wrap vs-title-wrap--recovery">
                  <Text className="vs-title">康复视频咨询会话</Text>
                  <Text className="rv-consult-badge vs-recovery-remaining">剩余 {consultRemaining} 次</Text>
                </View>
              </View>
              {recoveryScheduleParts ? (
                <View className="vs-time-showcase">
                  <Text className="vs-time-lead">您的康复视频咨询时间</Text>
                  <View className="vs-time-core">
                    <Text className="vs-time-clock">{recoveryScheduleParts.time}</Text>
                    <View className="vs-time-divider" />
                    <View className="vs-time-meta">
                      <Text className="vs-time-date">{recoveryScheduleParts.date}</Text>
                      <Text className="vs-time-weekday">{recoveryScheduleParts.weekday}</Text>
                    </View>
                  </View>
                </View>
              ) : (
                <View className="vs-time-showcase vs-time-showcase--empty">
                  <Text className="vs-time-lead">您的康复视频咨询时间</Text>
                  <Text className="vs-time-clock" style={{ fontSize: 30, color: '#a8a29e' }}>
                    等待排期
                  </Text>
                </View>
              )}
              <View className="vs-tip vs-tip--remind">
                <SvgIcon name="info" size={14} />
                <Text>请提前 10 分钟打开此页面，保持网络畅通，准备接听</Text>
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

      <View className="stage-card-wrapper">
        <View className="pain-card-section">
          <Text className="section-label">术后不适症状确认</Text>
          <View className={`pain-card ${painConfirmed ? 'pain-confirmed' : ''}`}>
            <View className="pain-card-header">
              <View className="pain-card-icon">
                <SvgIcon name="warning" size={20} color="#F59E0B" />
              </View>
              <View className="pain-card-info">
                <Text className="pain-card-title">是否出现间歇性疼痛</Text>
              </View>
            </View>
            <View
              className="pain-check-row"
              onClick={() => {
                if (blockIfStageLocked(locked)) return
                setPainConfirmed(p => !p)
              }}
            >
              <View className={`pain-checkbox ${painConfirmed ? 'checked' : ''}`}>
                {painConfirmed ? <SvgIcon name="success" size={12} color="#fff" /> : null}
              </View>
              <Text className="pain-check-text">
                {painConfirmed ? '已确认此症状' : '我有此症状'}
              </Text>
            </View>
            {painConfirmed ? (
              <View className="pain-relief">
                <Text className="pain-relief-title">缓解方式</Text>
                {painReliefTips.map((tip, i) => (
                  <View key={i} className="pain-relief-item">
                    <Text style={{ color: tip.color, fontSize: 24 }}>•</Text>
                    <Text>{tip.text}</Text>
                  </View>
                ))}
              </View>
            ) : null}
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

      <View className="wound-care-section">
        <View className="wound-care-card">
          <View className="wound-care-head">
            <View className="wound-care-icon-wrap">
              <SvgIcon name="medal" size={20} color="#F59E0B" />
            </View>
            <View className="wound-care-title-area">
              <Text className="wound-care-title">换药拆线提醒</Text>
              <Text className="wound-care-time">建议术后 2~3 周内完成</Text>
            </View>
          </View>
          <View className="wound-care-tips">
            <View className="wound-care-tip-item">
              <SvgIcon name="check" size={14} color="#10B981" />
              <Text>保持伤口清洁干燥，避免沾水</Text>
            </View>
            <View className="wound-care-tip-item">
              <SvgIcon name="eye" size={14} color="#2E8AE6" />
              <Text>观察伤口愈合情况，有无红肿渗液</Text>
            </View>
            <View className="wound-care-tip-item">
              <SvgIcon name="phoneCircle" size={14} color="#EF4444" />
              <Text>如有异常及时联系医生或就诊</Text>
            </View>
          </View>
        </View>
      </View>

      <Calendar
        popup
        visible={showPostOpReviewCal}
        viewMode="day"
        firstDayOfWeek={0}
        disableDate={() => false}
        startDate={pickerMinToday}
        endDate={pickerMax}
        defaultValue={postOpDisplayDate}
        onClose={() => setShowPostOpReviewCal(false)}
        onConfirm={v => {
          setRequestDateDraft(extractCalendarDate(v))
          setShowPostOpReviewCal(false)
        }}
        title="选择复查时间"
        confirmText="确认选择"
      />

      <Calendar
        popup
        visible={showRecoveryCal}
        viewMode="day"
        firstDayOfWeek={0}
        disableDate={() => false}
        startDate={recoveryPickerMin}
        endDate={pickerMax}
        defaultValue={recoveryBooking.requestDate}
        onClose={() => setShowRecoveryCal(false)}
        onConfirm={v => {
          setRecoveryRequestDate(extractCalendarDate(v))
          setShowRecoveryCal(false)
        }}
        title="选择预约日期"
        confirmText="确认选择"
      />
    </View>
  )
}
