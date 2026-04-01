import { useState, useCallback, useEffect, useMemo } from 'react'
import { View, Text, Input, Picker } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useUserStore } from '@/store/user'
import { listMyAppointments } from '@/api/appointment'
import { getStageRecords } from '@/api/record'
import { getUnreadNotificationCount, parseUnreadCount } from '@/api/notification'
import { resolveEffectiveTier, getEntitlementAction, ACTION_VIDEO, ACTION_IN_PERSON } from '@/utils/entitlements'
import { ENTITLEMENT_TIER_LABELS } from '@/constants/entitlementsCompare'
import type { EntitlementTierKey } from '@/constants/entitlementsCompare'
import SvgIcon from '@/components/SvgIcon'
import EntitlementPopup from '@/components/EntitlementPopup'
import styles from './index.module.scss'

interface MedReminder {
  name: string
  time: string
}

const MED_REMIND_KEY = 'med_reminders'
const CHECKIN_KEY = 'xkw_fitness_checkin_records'

function loadMedReminders(): MedReminder[] {
  try {
    const raw = Taro.getStorageSync(MED_REMIND_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function saveMedReminders(list: MedReminder[]) {
  Taro.setStorageSync(MED_REMIND_KEY, JSON.stringify(list))
}

function loadCheckinDays(): number {
  try {
    const raw = JSON.parse(Taro.getStorageSync(CHECKIN_KEY) || '{}')
    return Object.keys(raw).filter(k => {
      const v = raw[k]
      return v && (Array.isArray(v) ? v.length > 0 : true)
    }).length
  } catch { return 0 }
}

export default function ProfilePage() {
  const { userInfo, logout, fetchProfile, fetchEntitlements } = useUserStore()

  const [unreadCount, setUnreadCount] = useState(0)
  const [appointmentCount, setAppointmentCount] = useState(0)
  const [recordCount, setRecordCount] = useState(0)
  const [checkinDays, setCheckinDays] = useState(0)
  const [showEntitlementPopup, setShowEntitlementPopup] = useState(false)

  const entitlementTier = useMemo(() => resolveEffectiveTier(userInfo), [userInfo])
  const entitlementLabel = useMemo(() => {
    if (!entitlementTier) return '去选择'
    return ENTITLEMENT_TIER_LABELS[entitlementTier as EntitlementTierKey] || '已选'
  }, [entitlementTier])
  const isPremiumTier = entitlementTier === 'premium' || entitlementTier === 'comfort'

  const carePkgDesc = useMemo(() => {
    if (!entitlementTier) return '点击选择您的权益版本'
    const map: Record<string, string> = {
      starter: '基础体验，视频问诊 0 次/月',
      care: '含视频问诊 1 次/月',
      comfort: '含面诊与更多权益',
      premium: '全量权益，尊享服务',
    }
    return map[entitlementTier] || '点击查看权益详情'
  }, [entitlementTier])

  /** 格式化到期日期，仅显示年月日 */
  const formatExpireDate = useCallback((iso: string | null | undefined): string => {
    if (!iso) return ''
    try {
      return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
    } catch { return '' }
  }, [])

  /** 格式化剩余次数，遵循后端规则 */
  const formatQuota = useCallback((
    isUnlimited: boolean | undefined,
    remaining: number | null | undefined,
    total: number | null | undefined,
  ): string => {
    if (isUnlimited) return '不限'
    if (remaining == null || total == null) return '不限'
    return `${remaining} / ${total}`
  }, [])

  const videoAction = useMemo(
    () => getEntitlementAction(userInfo?.entitlementActions, ACTION_VIDEO),
    [userInfo?.entitlementActions],
  )
  const inPersonAction = useMemo(
    () => getEntitlementAction(userInfo?.entitlementActions, ACTION_IN_PERSON),
    [userInfo?.entitlementActions],
  )
  const aiAction = useMemo(
    () => getEntitlementAction(userInfo?.entitlementActions, 'report_ai_analysis'),
    [userInfo?.entitlementActions],
  )

  const [medReminders, setMedReminders] = useState<MedReminder[]>(loadMedReminders)
  const [newMedName, setNewMedName] = useState('')
  const [newMedTime, setNewMedTime] = useState('')

  const maskedPhone = useMemo(() => {
    const p = userInfo?.phone || ''
    return p.length === 11 ? `${p.slice(0, 3)}****${p.slice(7)}` : p
  }, [userInfo?.phone])

  const fetchPageData = useCallback(async () => {
    const pid = userInfo?.patientProfileId
    if (!pid) return

    const stageId = userInfo?.backendStageId

    const jobs: Promise<void>[] = [
      listMyAppointments(pid)
        .then((list: unknown) => { setAppointmentCount(Array.isArray(list) ? list.length : 0) })
        .catch(() => {}),

      stageId
        ? getStageRecords(stageId)
            .then((list: unknown) => { setRecordCount(Array.isArray(list) ? list.length : 0) })
            .catch(() => {})
        : Promise.resolve(),

      getUnreadNotificationCount()
        .then(data => { setUnreadCount(parseUnreadCount(data)) })
        .catch(() => { setUnreadCount(0) }),
    ]

    await Promise.all(jobs)
    setCheckinDays(loadCheckinDays())
  }, [userInfo?.patientProfileId, userInfo?.backendStageId])

  useEffect(() => {
    fetchProfile()
  }, [fetchProfile])

  useDidShow(() => {
    fetchPageData()
    fetchEntitlements().catch(() => {})
  })

  const dataItems = useMemo(() => [
    { value: appointmentCount, label: '预约', route: '/pages/appointment/my-list', icon: 'calendar' as const, color: '#4F6EF7', bg: '#EEF2FF' },
    { value: recordCount, label: '资料', route: '/pages/material/list', icon: 'records' as const, color: '#10B981', bg: '#ECFDF5' },
    { value: checkinDays, label: '打卡', route: '/pages/recovery/checkin', icon: 'todoList' as const, color: '#F59E0B', bg: '#FFFBEB' },
    { value: 0, label: '复查', route: '/pages/review/schedule', icon: 'notepad' as const, color: '#8B5CF6', bg: '#F5F3FF' },
  ], [appointmentCount, recordCount, checkinDays])

  const onStatClick = useCallback((route: string) => {
    Taro.navigateTo({ url: route })
  }, [])

  const onNotification = useCallback(() => {
    Taro.navigateTo({ url: '/pages/notification/index' })
  }, [])

  const onRecovery = useCallback(() => {
    Taro.navigateTo({ url: '/pages/recovery/plan' })
  }, [])

  const addMedReminder = useCallback(() => {
    if (!newMedName.trim()) {
      Taro.showToast({ title: '请输入药品名称', icon: 'none' })
      return
    }
    if (!newMedTime) {
      Taro.showToast({ title: '请选择用药时间', icon: 'none' })
      return
    }
    const updated = [...medReminders, { name: newMedName.trim(), time: newMedTime }]
      .sort((a, b) => a.time.localeCompare(b.time))
    setMedReminders(updated)
    saveMedReminders(updated)
    setNewMedName('')
    setNewMedTime('')
    Taro.showToast({ title: '已添加用药提醒', icon: 'success' })
  }, [newMedName, newMedTime, medReminders])

  const removeMedReminder = useCallback((idx: number) => {
    const updated = medReminders.filter((_, i) => i !== idx)
    setMedReminders(updated)
    saveMedReminders(updated)
    Taro.showToast({ title: '已删除', icon: 'success' })
  }, [medReminders])

  const onTimeChange = useCallback((e: { detail: { value: string } }) => {
    setNewMedTime(e.detail.value)
  }, [])

  const showAbout = useCallback(() => {
    Taro.showModal({
      title: '关于我们',
      content: '北京人民医院胸外科\n肺结节患者服务平台\n\n版本 1.0.0',
      showCancel: false,
      confirmText: '我知道了',
    })
  }, [])

  const showService = useCallback(() => {
    Taro.showModal({
      title: '联系客服',
      content: '客服电话：010-XXXX-XXXX\n服务时间：工作日 8:00-17:00',
      showCancel: false,
      confirmText: '我知道了',
    })
  }, [])

  const onLogout = useCallback(async () => {
    const { confirm } = await Taro.showModal({
      title: '确认退出',
      content: '确定要退出登录吗？',
    })
    if (!confirm) return
    await logout()
    Taro.reLaunch({ url: '/pages/login/index' })
  }, [logout])

  return (
    <View className={styles.page}>
      <View className={styles.safeTop} />

      {/* Header */}
      <View className={styles.headerBar}>
        <View className={styles.headerLeft}>
          <Text className={styles.brandName}>子安随访</Text>
          <View className={styles.brandDivider} />
          <Text className={styles.headerDept}>胸外科</Text>
        </View>
        <View className={styles.notiBtn} onClick={onNotification}>
          <SvgIcon name='bell' size={20} color='#2F4F4F' />
          {unreadCount > 0 && <View className={styles.notiDot} />}
        </View>
      </View>

      {/* User Card */}
      <View className={styles.userCard}>
        <View className={styles.userCardMain}>
          <View className={styles.userAvatar}>
            <SvgIcon name='user' size={28} color='#647676' />
          </View>
          <View className={styles.userInfo}>
            <Text className={styles.userName}>{userInfo?.name || '未设置'}</Text>
            <Text className={styles.userPhone}>{maskedPhone}</Text>
          </View>
          <SvgIcon name='arrow' size={16} color='#D1D5DB' />
        </View>

        <View className={styles.carePkgInner} onClick={() => setShowEntitlementPopup(true)}>
          <View className={styles.carePkgIcon}>
            <SvgIcon name={isPremiumTier ? 'diamond' : 'shield'} size={20} color={isPremiumTier ? '#F59E0B' : '#6B7280'} />
          </View>
          <View className={styles.carePkgText}>
            <Text className={styles.carePkgName}>权益版本</Text>
            <Text className={styles.carePkgDesc}>{carePkgDesc}</Text>
          </View>
          <View className={styles.carePkgRight}>
            <Text className={`${styles.carePkgBadge} ${isPremiumTier ? styles.carePkgBadgePro : ''}`}>{entitlementLabel}</Text>
            <Text className={styles.carePkgUpgrade}>查看/切换</Text>
          </View>
        </View>
      </View>

      {/* Entitlement Services Detail */}
      {userInfo?.entitlementActions && userInfo.entitlementActions.length > 0 && (
        <View className={styles.entitlementSection}>
          <View className={styles.entitlementHeader}>
            <View className={styles.entitlementHeaderIcon}>
              <SvgIcon name='shield' size={16} color='#fff' />
            </View>
            <Text className={styles.entitlementHeaderTitle}>我的权益</Text>
            {userInfo.entitlementExpiresAt && !userInfo.entitlementIsDefaultFree && (
              <Text className={styles.entitlementExpire}>
                到期：{formatExpireDate(userInfo.entitlementExpiresAt)}
              </Text>
            )}
          </View>
          <View className={styles.entitlementCard}>
            {videoAction && (
              <View className={styles.entitlementRow}>
                <View className={styles.entitlementRowLeft}>
                  <View className={styles.entitlementDot} style={{ background: '#4F6EF7' }} />
                  <Text className={styles.entitlementRowLabel}>视频问诊</Text>
                  {videoAction.status && videoAction.status !== 'active' && (
                    <Text className={styles.entitlementStatusTag}>
                      {videoAction.status === 'frozen' ? '已冻结' : '已过期'}
                    </Text>
                  )}
                </View>
                <Text className={styles.entitlementRowValue}>
                  {formatQuota(videoAction.is_unlimited, videoAction.remaining_quota, videoAction.total_quota)}
                  {!videoAction.is_unlimited && videoAction.total_quota != null && (
                    <Text className={styles.entitlementRowUnit}> 次可用</Text>
                  )}
                </Text>
              </View>
            )}
            {inPersonAction && (
              <View className={styles.entitlementRow}>
                <View className={styles.entitlementRowLeft}>
                  <View className={styles.entitlementDot} style={{ background: '#10B981' }} />
                  <Text className={styles.entitlementRowLabel}>面诊预约</Text>
                  {inPersonAction.status && inPersonAction.status !== 'active' && (
                    <Text className={styles.entitlementStatusTag}>
                      {inPersonAction.status === 'frozen' ? '已冻结' : '已过期'}
                    </Text>
                  )}
                </View>
                <Text className={styles.entitlementRowValue}>
                  {formatQuota(inPersonAction.is_unlimited, inPersonAction.remaining_quota, inPersonAction.total_quota)}
                  {!inPersonAction.is_unlimited && inPersonAction.total_quota != null && (
                    <Text className={styles.entitlementRowUnit}> 次可用</Text>
                  )}
                </Text>
              </View>
            )}
            {aiAction && (
              <View className={styles.entitlementRow}>
                <View className={styles.entitlementRowLeft}>
                  <View className={styles.entitlementDot} style={{ background: '#8B5CF6' }} />
                  <Text className={styles.entitlementRowLabel}>AI报告解读</Text>
                  {aiAction.status && aiAction.status !== 'active' && (
                    <Text className={styles.entitlementStatusTag}>
                      {aiAction.status === 'frozen' ? '已冻结' : '已过期'}
                    </Text>
                  )}
                </View>
                <Text className={styles.entitlementRowValue}>
                  {formatQuota(aiAction.is_unlimited, aiAction.remaining_quota, aiAction.total_quota)}
                  {!aiAction.is_unlimited && aiAction.total_quota != null && (
                    <Text className={styles.entitlementRowUnit}> 次可用</Text>
                  )}
                </Text>
              </View>
            )}
          </View>
        </View>
      )}

      {/* Stats Grid */}
      <View className={styles.statsGrid}>
        {dataItems.map(d => (
          <View key={d.label} className={styles.statItem} onClick={() => onStatClick(d.route)}>
            <View className={styles.statIcon} style={{ background: d.bg }}>
              <SvgIcon name={d.icon} size={18} color={d.color} />
            </View>
            <Text className={styles.statNum}>{d.value}</Text>
            <Text className={styles.statLabel}>{d.label}</Text>
          </View>
        ))}
      </View>

      {/* Recovery Entry */}
      <View className={styles.recoveryCard} onClick={onRecovery}>
        <View className={styles.recoveryLeft}>
          <View className={styles.recoveryIcon}>
            <SvgIcon name='heart' size={20} color='#F59E0B' />
          </View>
          <View className={styles.recoveryText}>
            <Text className={styles.recoveryTitle}>康复计划</Text>
            <Text className={styles.recoveryDesc}>查看个性化康复方案与训练计划</Text>
          </View>
        </View>
        <SvgIcon name='arrow' size={14} color='#D1D5DB' />
      </View>

      {/* Medication Reminders */}
      <View className={styles.medSection}>
        <View className={styles.medHeader}>
          <View className={styles.medHeaderIcon}>
            <SvgIcon name='clock' size={16} color='#fff' />
          </View>
          <Text className={styles.medHeaderTitle}>用药提醒</Text>
          {medReminders.length > 0 && (
            <Text className={styles.medBadge}>{medReminders.length}项</Text>
          )}
        </View>

        <View className={styles.medCard}>
          {medReminders.length > 0 ? (
            <View className={styles.medList}>
              {medReminders.map((r, idx) => (
                <View key={`${r.name}-${r.time}`} className={styles.medItem}>
                  <View className={styles.medItemLeft}>
                    <View className={styles.medPillIcon}>
                      <SvgIcon name='capsule' size={14} color='#f08c00' />
                    </View>
                    <View className={styles.medItemInfo}>
                      <Text className={styles.medItemName}>{r.name}</Text>
                      <Text className={styles.medItemTime}>{r.time}</Text>
                    </View>
                  </View>
                  <View className={styles.medItemDel} onClick={() => removeMedReminder(idx)}>
                    <SvgIcon name='trash' size={16} color='#D1D5DB' />
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View className={styles.medEmpty}>
              <SvgIcon name='capsule' size={20} color='#f5a623' />
              <Text className={styles.medEmptyText}>暂未设置用药提醒</Text>
            </View>
          )}

          <View className={styles.medForm}>
            <View className={styles.medFormRow}>
              <View className={styles.medInputWrap}>
                <Input
                  className={styles.medInput}
                  placeholder='药品名称（如：阿司匹林）'
                  maxlength={20}
                  value={newMedName}
                  onInput={e => setNewMedName(e.detail.value)}
                />
              </View>
              <Picker mode='time' onChange={onTimeChange} value={newMedTime || '08:00'}>
                <View className={styles.medTimeTrigger}>
                  <Text className={`${styles.medTimeLabel} ${newMedTime ? styles.medTimeLabelActive : ''}`}>
                    {newMedTime || '--:--'}
                  </Text>
                  <SvgIcon name='clockCircle' size={14} color={newMedTime ? '#f08c00' : '#C4C4C4'} />
                </View>
              </Picker>
            </View>
            <View className={styles.medAddBtn} onClick={addMedReminder}>
              <SvgIcon name='plus' size={14} color='#fff' />
              <Text className={styles.medAddBtnText}>添加提醒</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Service List */}
      <View className={styles.serviceSection}>
        <View className={styles.serviceItem} onClick={showAbout}>
          <View className={styles.serviceLeft}>
            <View className={styles.serviceIcon} style={{ background: '#F3F4F6' }}>
              <SvgIcon name='info' size={18} color='#6B7280' />
            </View>
            <Text className={styles.serviceText}>关于我们</Text>
          </View>
          <SvgIcon name='arrow' size={14} color='#D1D5DB' />
        </View>
        <View className={styles.serviceDivider} />
        <View className={styles.serviceItem} onClick={showService}>
          <View className={styles.serviceLeft}>
            <View className={styles.serviceIcon} style={{ background: '#FFF0F6' }}>
              <SvgIcon name='headset' size={18} color='#F759AB' />
            </View>
            <Text className={styles.serviceText}>联系客服</Text>
          </View>
          <SvgIcon name='arrow' size={14} color='#D1D5DB' />
        </View>
      </View>

      {/* Logout */}
      <View className={styles.logoutBtn} onClick={onLogout}>
        <Text className={styles.logoutText}>退出登录</Text>
      </View>

      <View className={styles.bottomSpacer} />

      <EntitlementPopup
        visible={showEntitlementPopup}
        defaultTier={(entitlementTier as EntitlementTierKey) || 'comfort'}
        onClose={() => setShowEntitlementPopup(false)}
      />
    </View>
  )
}
