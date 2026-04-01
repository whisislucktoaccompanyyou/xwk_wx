import { useCallback, useEffect, useMemo, useState } from 'react'
import Taro, { useDidShow } from '@tarojs/taro'
import { View, Text, Video } from '@tarojs/components'
import { Button } from '@nutui/nutui-react-taro'
import SvgIcon from '@/components/SvgIcon'
import type { UserInfo } from '@/types'
import { useUserStore } from '@/store/user'
import { useAdmissionBooking } from '@/hooks/useAdmissionBooking'
import { formatDateTimeISO } from '@/utils/format'
import { computeDischargePromptAtMs, formatDischargePromptLabel } from '@/utils/dischargeGate'
import { admissionVideos } from '@/data/homeStageStatic'
import { getMainStageNodes } from '@/data/courseStages'
import { blockIfStageLocked, guardedNavigate } from './stageLocked'

interface Props {
  userInfo: UserInfo | null
  locked: boolean
}

export default function StageSurgery({ userInfo, locked }: Props) {
  const patientId = userInfo?.patientProfileId
  const { admissionBookingState, admissionBooking, refresh } = useAdmissionBooking(
    typeof patientId === 'number' ? patientId : undefined
  )
  const syncStage = useUserStore(state => state.syncStage)

  const currentStageName = useMemo(() => {
    const cs = userInfo?.currentStage ?? 0
    if (cs === 0) return '诊断前'
    const node = getMainStageNodes().find(n => n.stageIndex === cs)
    return node?.label ?? '当前阶段'
  }, [userInfo?.currentStage])

  const [gateTick, setGateTick] = useState(0)
  const [dischargeLoading, setDischargeLoading] = useState(false)

  useDidShow(() => {
    void refresh()
  })

  const dischargePromptAtMs = useMemo(() => {
    if (admissionBookingState !== 'confirmed') return null
    const iso = admissionBooking.scheduledAt
    if (!iso) return null
    return computeDischargePromptAtMs(iso)
  }, [admissionBookingState, admissionBooking.scheduledAt])

  const dischargeChoiceAvailable = useMemo(() => {
    void gateTick
    if (admissionBookingState !== 'confirmed') return false
    if (dischargePromptAtMs == null) return false
    return Date.now() >= dischargePromptAtMs
  }, [admissionBookingState, dischargePromptAtMs, gateTick])

  const dischargePromptLabel = useMemo(() => {
    if (dischargePromptAtMs == null) return ''
    return formatDischargePromptLabel(dischargePromptAtMs)
  }, [dischargePromptAtMs])

  useEffect(() => {
    if (admissionBookingState !== 'confirmed' || !admissionBooking.scheduledAt) return
    const ms = computeDischargePromptAtMs(admissionBooking.scheduledAt)
    if (ms == null || Date.now() >= ms) return
    const id = setInterval(() => {
      setGateTick(Date.now())
    }, 60_000)
    return () => clearInterval(id)
  }, [admissionBookingState, admissionBooking.scheduledAt])

  const confirmDischarge = useCallback(async () => {
    if (blockIfStageLocked(locked)) return
    try {
      const res = await Taro.showModal({
        title: '确认出院',
        content: '确认后将进入术后康复阶段，此操作不可撤销。',
        confirmText: '确认出院',
        cancelText: '取消',
      })
      if (!res.confirm) return
    } catch {
      return
    }
    setDischargeLoading(true)
    try {
      const result = await syncStage(4)
      if (result && typeof result === 'object' && 'success' in result && !(result as { success: boolean }).success) {
        Taro.showToast({ title: '操作失败，请重试', icon: 'none' })
        return
      }
      Taro.showToast({ title: '已进入术后康复阶段', icon: 'success' })
    } catch (e) {
      console.warn('[confirmDischarge] 阶段切换失败:', e)
      Taro.showToast({ title: '操作失败，请重试', icon: 'none' })
    } finally {
      setDischargeLoading(false)
    }
  }, [locked, syncStage])

  const declineDischargeStay = useCallback(() => {
    if (blockIfStageLocked(locked)) return
    Taro.showToast({
      title: '已了解。出院后请点击「是，已出院」进入术后康复阶段；本卡片将保留在此方便您随时确认。',
      icon: 'none',
      duration: 3500,
    })
  }, [locked])

  const openEducationVideo = useCallback(
    (id: number) => {
      guardedNavigate(locked, `/pages/education/detail?id=${id}`)
    },
    [locked]
  )

  const scheduled = Boolean(admissionBooking.scheduledAt)

  return (
    <View>
      <View className="stage-card-wrapper surgery-time-section">
        <View className="surgery-time-card">
          <View className="st-header">
            <View className="st-icon-wrap">
              <SvgIcon name="hotel" size={20} color="#fff" />
            </View>
            <View className="st-title-wrap">
              <Text className="st-title">手术安排</Text>
              <View className={`st-badge ${scheduled ? 'st-badge--confirmed' : ''}`}>
                <View className="st-badge-dot" />
                <Text>{scheduled ? '已确认' : '待安排'}</Text>
              </View>
            </View>
          </View>
          {scheduled ? (
            <View className="st-info-list">
              <View className="st-info-row">
                <SvgIcon name="clockCircle" size={16} color="#f08c00" />
                <Text className="st-info-label">入院时间</Text>
                <Text className="st-info-value">{formatDateTimeISO(admissionBooking.scheduledAt)}</Text>
              </View>
              <View className="st-info-row">
                <SvgIcon name="hotel" size={16} color="#10b981" />
                <Text className="st-info-label">病房类型</Text>
                <Text className="st-info-value">
                  {admissionBooking.wardType === 'vip' ? '国疗病房' : '普通病房'}
                </Text>
              </View>
            </View>
          ) : null}
          {scheduled ? (
            <View className="st-tip">
              <SvgIcon name="info" size={14} color="#f08c00" />
              <Text>请按时办理入院手续，如有变动请联系医护人员</Text>
            </View>
          ) : (
            <View className="st-tip st-tip--muted">
              <SvgIcon name="info" size={14} color="#a8a29e" />
              <Text>手术时间将由医生团队安排，请耐心等待通知</Text>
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

      {admissionBookingState === 'confirmed' && dischargePromptAtMs != null && !dischargeChoiceAvailable ? (
        <View className="discharge-wait-tip-section">
          <View className="discharge-wait-tip-card">
            <SvgIcon name="clockCircle" size={18} color="#f08c00" />
            <View className="discharge-wait-tip-text-row">
              <Text>出院登记将于 </Text>
              <Text className="discharge-wait-tip-strong">{dischargePromptLabel}</Text>
              <Text>
                {' '}
                开放（入院日第三天 18:00）。届时可选择是否已出院；在此之前请按当前页面继续查看宣教与任务。
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      <View className="edu-panel">
        <Text className="edu-panel__heading">宣教内容</Text>
        <View className="edu-panel__cards">
          <View className="edu-card nutrition-card">
            <View className="edu-card-header">
              <View className="edu-card-icon" style={{ background: '#ECFDF5' }}>
                <SvgIcon name="coupon" size={22} color="#10B981" />
              </View>
              <View className="edu-card-title-wrap">
                <Text className="edu-card-title">营养支持</Text>
                <Text className="edu-card-badge" style={{ color: '#10B981', background: '#ECFDF5' }}>
                  营养指导
                </Text>
              </View>
            </View>
            <View className="edu-card-body">
              <View className="edu-card-group">
                <Text className="edu-card-group-label">日常饮食</Text>
                <View className="edu-card-list">
                  <Text className="edu-card-li-item">1个鸡蛋</Text>
                  <Text className="edu-card-li-item">100g鸡胸肉/鱼肉</Text>
                  <Text className="edu-card-li-item">200ml酸奶</Text>
                  <Text className="edu-card-li-item">多吃西兰花、菠菜等富含维生素的蔬菜</Text>
                </View>
              </View>
              <View className="edu-card-group">
                <Text className="edu-card-group-label">额外补充</Text>
                <View className="edu-card-list">
                  <Text className="edu-card-li-item">每天1次蛋白粉10g</Text>
                  <Text className="edu-card-li-item">维生素D补剂（遵医嘱）</Text>
                </View>
              </View>
            </View>
          </View>

          <View className="edu-card psych-card">
            <View className="edu-card-header">
              <View className="edu-card-icon" style={{ background: '#F5F3FF' }}>
                <SvgIcon name="music" size={22} color="#8B5CF6" />
              </View>
              <View className="edu-card-title-wrap">
                <Text className="edu-card-title">心理调节</Text>
                <Text className="edu-card-badge" style={{ color: '#8B5CF6', background: '#F5F3FF' }}>
                  心理关怀
                </Text>
              </View>
            </View>
            <View className="edu-card-body">
              <Text className="edu-card-text">睡前10分钟音乐放松，缓解术前焦虑</Text>
            </View>
          </View>

          <View className="edu-card video-edu-inline-card">
            <View className="edu-card-header">
              <View className="edu-card-icon" style={{ background: '#EBF4FF' }}>
                <SvgIcon name="playCircle" size={22} color="#2F80ED" />
              </View>
              <View className="edu-card-title-wrap">
                <Text className="edu-card-title">入院宣教视频</Text>
                <Text className="edu-card-badge" style={{ color: '#2F80ED', background: '#EBF4FF' }}>
                  视频学习
                </Text>
              </View>
            </View>
            <View className="edu-card-body">
              <View className="video-edu-grid">
                {admissionVideos.map(video => (
                  <View
                    key={video.id}
                    className="video-edu-card"
                    onClick={() => openEducationVideo(video.id)}
                  >
                    <View className="video-edu-cover">
                      {video.src ? (
                        <Video
                          className="video-edu-img"
                          src={video.src}
                          muted
                          showCenterPlayBtn={false}
                          controls={false}
                          objectFit="cover"
                        />
                      ) : (
                        <View className="video-edu-img video-edu-img--placeholder" />
                      )}
                      <View className="video-edu-overlay">
                        <SvgIcon name="playCircle" size={28} color="#fff" />
                      </View>
                      <Text className="video-edu-dur">{video.duration}</Text>
                    </View>
                    <Text className="video-edu-title">{video.title}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </View>
      </View>

      {dischargeChoiceAvailable ? (
        <View className="stage-card-wrapper">
          <View className="discharge-section">
            <View className="discharge-card">
              <View className="discharge-icon-wrap">
                <SvgIcon name="hotel" size={24} color="#2F4F4F" />
              </View>
              <View className="discharge-body">
                <Text className="discharge-title">您是否已出院？</Text>
                <Text className="discharge-desc">
                  出院后将进入术后康复阶段，系统将为您提供康复指导与随访提醒。若仍在住院，可点「否」保留在本阶段，卡片会一直显示直到您出院并确认。
                </Text>
              </View>
              <View className="discharge-actions">
                <Button
                  type="primary"
                  size="small"
                  className="discharge-btn discharge-btn--yes"
                  loading={dischargeLoading}
                  onClick={() => void confirmDischarge()}
                >
                  是，已出院
                </Button>
                <Button
                  type="default"
                  plain
                  size="small"
                  className="discharge-btn discharge-btn--no"
                  onClick={declineDischargeStay}
                >
                  否，仍在住院
                </Button>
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
      ) : null}
    </View>
  )
}
