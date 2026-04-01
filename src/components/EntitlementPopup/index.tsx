import { FC, useState, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useUserStore } from '@/store/user'
import {
  ENTITLEMENT_TIER_OPTIONS,
  ENTITLEMENT_TIER_HINTS,
  type EntitlementTierKey,
} from '@/constants/entitlementsCompare'
import { setEntitlementAfterProfileDone } from '@/utils/entitlements'
import EntitlementCompareTable from '@/components/EntitlementCompareTable'
import styles from './index.module.scss'

interface EntitlementPopupProps {
  visible: boolean
  mandatory?: boolean
  defaultTier?: EntitlementTierKey
  onClose: () => void
  onConfirm?: (tier: EntitlementTierKey) => void
}

const EntitlementPopup: FC<EntitlementPopupProps> = ({
  visible,
  mandatory = false,
  defaultTier = 'starter',
  onClose,
  onConfirm,
}) => {
  const { purchaseEntitlementTier, fetchEntitlements, userInfo } = useUserStore()
  const [tierChoice, setTierChoice] = useState<EntitlementTierKey>(defaultTier)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (visible) {
      setTierChoice(defaultTier)
    }
  }, [visible, defaultTier])

  const priceMain = ENTITLEMENT_TIER_HINTS[tierChoice]?.main || ''
  const priceSub = ENTITLEMENT_TIER_HINTS[tierChoice]?.sub || ''
  const confirmText = tierChoice === 'starter' ? '使用体验版（免费）' : '购买'
  const isPro = tierChoice === 'comfort' || tierChoice === 'premium'

  const handleClose = useCallback(() => {
    if (mandatory) {
      Taro.showToast({ title: '请先选择权益版本并点击底部按钮购买', icon: 'none' })
      return
    }
    onClose()
  }, [mandatory, onClose])

  const handleConfirm = useCallback(async () => {
    setLoading(true)
    try {
      await purchaseEntitlementTier(tierChoice, 1)
      const pid = userInfo?.patientProfileId
      if (pid) setEntitlementAfterProfileDone(pid)
      Taro.showToast({ title: '权益已更新', icon: 'success' })
      await fetchEntitlements()
      onConfirm?.(tierChoice)
      onClose()
    } catch (e: unknown) {
      const err = e as { data?: { detail?: string | { msg: string }[] }; message?: string }
      const detail = err?.data?.detail
      let msg = '开通失败'
      if (typeof detail === 'string') {
        msg = detail
      } else if (Array.isArray(detail)) {
        msg = detail.map(d => d.msg).filter(Boolean).join('；') || msg
      } else if (err?.message) {
        msg = err.message
      }
      Taro.showToast({ title: msg, icon: 'none' })
    } finally {
      setLoading(false)
    }
  }, [tierChoice, purchaseEntitlementTier, fetchEntitlements, userInfo, onConfirm, onClose])

  if (!visible) return null

  const popup = (
    <View className={styles.overlay} onClick={handleClose}>
      <View className={styles.wrapper}>
        <View className={styles.card} onClick={e => e.stopPropagation()}>
          <View className={styles.header}>
            <Text className={styles.title}>选择权益版本</Text>
            <Text className={styles.subtitle}>以下为全量权益对比；开通后视频/面诊预约以实际额度为准</Text>
            {!mandatory && (
              <View className={styles.closeBtn} onClick={handleClose}>
                <Text className={styles.closeIcon}>✕</Text>
              </View>
            )}
          </View>

          <View className={styles.tierBar}>
            {ENTITLEMENT_TIER_OPTIONS.map(opt => (
              <View
                key={opt.key}
                className={`${styles.tierChip} ${tierChoice === opt.key ? styles.tierChipActive : ''} ${opt.recommend ? styles.tierChipRec : ''}`}
                onClick={() => setTierChoice(opt.key)}
              >
                <Text className={styles.tierChipText}>{opt.label}</Text>
                {opt.recommend && <Text className={styles.tierRecBadge}>荐</Text>}
              </View>
            ))}
          </View>

          <View className={`${styles.priceBox} ${isPro ? styles.priceBoxPro : ''}`}>
            <Text className={`${styles.priceMain} ${tierChoice === 'premium' ? styles.priceMainGold : ''}`}>
              {priceMain}
            </Text>
            <Text className={styles.priceHint}>{priceSub}</Text>
          </View>

          <EntitlementCompareTable highlightTier={tierChoice} />

          <View className={styles.actions}>
            <View
              className={`${styles.confirmBtn} ${tierChoice !== 'starter' ? styles.confirmBtnPro : ''} ${loading ? styles.confirmBtnLoading : ''}`}
              onClick={() => !loading && void handleConfirm()}
            >
              <Text className={styles.confirmBtnText}>{loading ? '处理中…' : confirmText}</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  )

  /* H5：弹窗若在 Tab 页节点内，fixed 可能只相对「内容区」，底栏仍在更外层，z-index 无法压住；挂到 body 才能盖住整屏含 TabBar */
  if (process.env.TARO_ENV === 'h5' && typeof document !== 'undefined') {
    return createPortal(popup, document.body)
  }

  return popup
}

export default EntitlementPopup
