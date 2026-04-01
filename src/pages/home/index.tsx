import { useState, useEffect, useMemo, useCallback } from 'react'
import { View } from '@tarojs/components'
import Taro, { usePullDownRefresh, useDidShow } from '@tarojs/taro'
import { useUserStore } from '@/store/user'
import { getMainStageNodes } from '@/data/courseStages'
import { getUnreadNotificationCount, parseUnreadCount } from '@/api/notification'
import { getStageRecords } from '@/api/record'
import { normalizeDiagnosisStageType, stageIndexToType } from '@/api/patient'
import type { StageRecord } from '@/types'
import TreatmentTimeline from '@/components/TreatmentTimeline'
import EntitlementPopup from '@/components/EntitlementPopup'
import HomeHeader from './components/HomeHeader'
import MedRemindersHome from './components/MedRemindersHome'
import StageContent from './components/StageContent'
import styles from './index.module.scss'
import './homeLegacyStages.scss'

export default function HomePage() {
  const {
    userInfo, isLoggedIn,
    fetchCurrentStage, ensurePreDiagnosisStage, fetchProfile,
  } = useUserStore()

  const currentStage = userInfo?.currentStage ?? 0
  const [expandedStage, setExpandedStage] = useState<number | null>(currentStage)
  const [unreadCount, setUnreadCount] = useState(0)
  const [stageRecords, setStageRecords] = useState<StageRecord[]>([])
  const [inited, setInited] = useState(false)
  const [showEntitlementPopup, setShowEntitlementPopup] = useState(false)

  const mainNodes = useMemo(() => getMainStageNodes(), [])

  useEffect(() => {
    setExpandedStage(currentStage)
  }, [currentStage])

  const loadUnread = useCallback(async () => {
    try {
      const data = await getUnreadNotificationCount()
      setUnreadCount(parseUnreadCount(data))
    } catch {}
  }, [])

  const loadStageRecords = useCallback(async () => {
    const stageId = useUserStore.getState().userInfo?.backendStageId
    if (!stageId) return
    try {
      const records = await getStageRecords(stageId)
      setStageRecords(Array.isArray(records) ? (records as StageRecord[]) : [])
    } catch {}
  }, [])

  const initHomePage = useCallback(async () => {
    if (!isLoggedIn || !userInfo?.id) return

    if (!userInfo.hasProfile) {
      try {
        const profile = await fetchProfile()
        if (!profile || profile.status === 'unfilled') {
          Taro.navigateTo({ url: '/pages/health-profile/index' })
          return
        }
      } catch {
        return
      }
    }

    await fetchCurrentStage()
    const u = useUserStore.getState().userInfo
    if (
      u?.hasProfile &&
      !u?.backendStageId &&
      normalizeDiagnosisStageType(stageIndexToType(u?.currentStage ?? 0)) === 'pre_diagnosis'
    ) {
      await ensurePreDiagnosisStage()
    }

    await loadStageRecords()
    await loadUnread()
    setInited(true)
  }, [isLoggedIn, userInfo?.id, userInfo?.hasProfile])

  useEffect(() => {
    initHomePage()
  }, [])

  useDidShow(() => {
    if (inited) {
      loadUnread()
      loadStageRecords()
    }
  })

  usePullDownRefresh(async () => {
    await fetchCurrentStage()
    await loadStageRecords()
    await loadUnread()
    Taro.stopPullDownRefresh()
  })

  useEffect(() => {
    if (userInfo?.backendStageId) {
      loadStageRecords()
    }
  }, [userInfo?.backendStageId])

  const hasCTReport = useMemo(() => {
    return stageRecords.some(r => {
      const t = String(r.record_type || '').toLowerCase()
      return t === 'ct_scan' || t === 'ct' || t.includes('ct')
    })
  }, [stageRecords])

  const toggleExpand = useCallback((stageIndex: number) => {
    setExpandedStage(prev => (prev === stageIndex ? null : stageIndex))
  }, [])

  const openEntitlementPopup = useCallback(() => {
    setShowEntitlementPopup(true)
  }, [])

  return (
    <View className={`${styles.page} home-page`}>
      <View className={styles.bgGradient} />
      <View className={styles.pageContent}>
        <View className={styles.safeTop} />
        <HomeHeader userName={userInfo?.name || ''} unreadCount={unreadCount} />
        <MedRemindersHome />
        <TreatmentTimeline
          nodes={mainNodes}
          currentStage={currentStage}
          expandedStage={expandedStage}
          onToggleExpand={toggleExpand}
          renderExpanded={stageIndex => (
            <StageContent
              stageIndex={stageIndex}
              currentStage={currentStage}
              userInfo={userInfo}
              stageRecords={stageRecords}
              hasCTReport={hasCTReport}
              onOpenEntitlementPopup={openEntitlementPopup}
            />
          )}
        />
      </View>
      <EntitlementPopup
        visible={showEntitlementPopup}
        defaultTier='comfort'
        onClose={() => setShowEntitlementPopup(false)}
      />
    </View>
  )
}
