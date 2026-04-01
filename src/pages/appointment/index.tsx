import { useState, useEffect, useCallback, useMemo } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { usePullDownRefresh } from '@tarojs/taro'
import { useUserStore } from '@/store/user'
import { listMyAppointments, getAppointment } from '@/api/appointment'
import { COURSE_NODES } from '@/data/courseStages'
import type { CourseNode, UserInfo, VideoConsultConclusion } from '@/types'
import styles from './index.module.scss'

const MOCK_CONCLUSION = {
  diagnosis: '右肺上叶磨玻璃结节 (GGN)',
  treatmentPlan: 'surgery',
  summary:
    '您的肺部检查发现了一个小的磨玻璃样结节，位于右肺上叶。目前结节尺寸约 8mm，边界较清晰。综合影像学特征来看，建议尽早进行微创手术切除，术后恢复较快，预后良好。手术前需要完成常规的术前检查，包括心肺功能评估和血液检查。',
  suggestion:
    '右肺上叶后段可见约 8mm 纯磨玻璃密度结节 (pGGN)，CT值约 -520HU，边界清楚，内部密度均匀，未见实性成分及胸膜牵拉征。结合三个月前复查影像，结节持续存在且无明显变化。建议行胸腔镜下肺楔形切除术 (VATS wedge resection)，术中送快速冰冻病理，根据病理结果决定是否扩大切除范围。术前完善肺功能检查、心脏超声及常规实验室检查。',
}

const TREATMENT_PLAN_LABELS: Record<string, string> = {
  surgery: '手术治疗',
  regular_followup: '定期随访',
  surgery_and_chemo: '手术+放化疗',
  chemo_only: '放化疗',
}

function applyApptToStore(
  appt: Record<string, unknown>,
  updateProfile: (d: Partial<UserInfo>) => void,
) {
  const co = appt.conclusion as Record<string, unknown> | undefined
  const id = appt.id as number | undefined
  if (!co || !id) return
  const payload: VideoConsultConclusion = {
    appointmentId: id,
    conclusionId: co.id as number | undefined,
    summary: String(co.summary || ''),
    suggestion: String(co.suggestion || ''),
    diagnosis: String(co.diagnosis || ''),
    treatmentPlan: String(co.treatment_plan || ''),
    nextStageType: (co.next_stage_type as string) || null,
    conclusionType: (co.conclusion_type as string) || null,
    updatedAt: String(appt.updated_at || new Date().toISOString()),
  }
  updateProfile({ lastVideoConsultConclusion: payload })
}

export default function ConditionPage() {
  const { userInfo, updateProfile, syncStage } = useUserStore()
  const [selectedStage, setSelectedStage] = useState(userInfo?.currentStage ?? 0)
  const [switchingIdx, setSwitchingIdx] = useState<number | null>(null)
  const [showMedical, setShowMedical] = useState(false)

  useEffect(() => {
    if (userInfo?.currentStage != null) setSelectedStage(userInfo.currentStage)
  }, [userInfo?.currentStage])

  const conclusion = userInfo?.lastVideoConsultConclusion

  const realHasConclusion = useMemo(() => {
    const c = conclusion
    return !!(c?.summary?.trim() || c?.suggestion?.trim())
  }, [conclusion])

  const hasConclusion = realHasConclusion || true

  const diagSummaryText = conclusion?.summary?.trim() || MOCK_CONCLUSION.summary
  const diagSuggestionText = conclusion?.suggestion?.trim() || MOCK_CONCLUSION.suggestion
  const diagnosisText = conclusion?.diagnosis?.trim() || MOCK_CONCLUSION.diagnosis
  const treatmentPlanText = useMemo(() => {
    const plan = conclusion?.treatmentPlan || ''
    return TREATMENT_PLAN_LABELS[plan] || TREATMENT_PLAN_LABELS[MOCK_CONCLUSION.treatmentPlan]
  }, [conclusion?.treatmentPlan])

  const loadConclusion = useCallback(async () => {
    const pid = userInfo?.patientProfileId
    if (!pid) return
    try {
      const list = await listMyAppointments(pid)
      const arr = Array.isArray(list) ? list : []
      const videoAppts = arr.filter((a: { appointment_type?: string }) => {
        const t = String(a.appointment_type || '').toLowerCase()
        return t === 'video_call' || t === 'online_video'
      })
      if (!videoAppts.length) return
      const last = videoAppts[videoAppts.length - 1] as Record<string, unknown>
      if (last.conclusion) {
        applyApptToStore(last, updateProfile)
        return
      }
      const detail = (await getAppointment(last.id as number)) as Record<string, unknown>
      applyApptToStore(detail, updateProfile)
    } catch {
      /* ignore */
    }
  }, [userInfo?.patientProfileId, updateProfile])

  useEffect(() => {
    loadConclusion()
  }, [loadConclusion])

  usePullDownRefresh(() => {
    loadConclusion().finally(() => Taro.stopPullDownRefresh())
  })

  const onPathStepClick = useCallback(
    async (node: CourseNode) => {
      const targetIdx = node.stageIndex
      if (switchingIdx !== null) return

      if (node.parentKey) {
        updateProfile({ currentStage: targetIdx, currentCourseNode: node.key })
        setSelectedStage(targetIdx)
        Taro.showToast({ title: `已切换至「${node.label}」`, icon: 'none' })
        return
      }

      if (targetIdx === selectedStage && node.key === 'follow-up') {
        updateProfile({ currentCourseNode: 'follow-up-1m' })
        setSelectedStage(targetIdx)
        Taro.showToast({ title: '已显示「1个月线下复查」内容', icon: 'none' })
        return
      }

      if (targetIdx === selectedStage) return

      setSwitchingIdx(targetIdx)
      Taro.showLoading({ title: '正在切换阶段...', mask: true })
      try {
        const res = await syncStage(targetIdx)
        Taro.hideLoading()
        if (res && typeof res === 'object' && 'success' in res && res.success === false) {
          Taro.showToast({ title: '阶段切换失败，请稍后重试', icon: 'none' })
        } else {
          setSelectedStage(targetIdx)
          Taro.showToast({ title: `已切换至「${node.label}」`, icon: 'none' })
        }
      } catch {
        Taro.hideLoading()
        Taro.showToast({ title: '阶段切换失败，请稍后重试', icon: 'none' })
      } finally {
        setSwitchingIdx(null)
      }
    },
    [selectedStage, switchingIdx, syncStage, updateProfile],
  )

  const visibleNodes = COURSE_NODES

  return (
    <View className={styles.page}>
      <View className={styles.pageBg} />
      <View className={styles.shell}>
        <View className={styles.header}>
          <Text className={styles.title}>我的病情</Text>
        </View>

        <View className={styles.card}>
          <View className={styles.cardHead}>
            <View className={styles.cardIcon}>
              <Text>诊</Text>
            </View>
            <Text className={styles.cardTitle}>诊断信息</Text>
          </View>
          <View className={styles.diagBody}>
            <View className={styles.diagField}>
              <Text className={styles.diagLabel}>主诊断</Text>
              <Text className={styles.diagValue}>{diagnosisText || '暂无'}</Text>
            </View>
            <View className={styles.diagField}>
              <Text className={styles.diagLabel}>当前治疗方案</Text>
              <Text className={styles.diagValue}>{treatmentPlanText || '待定'}</Text>
            </View>
          </View>
        </View>

        <View className={styles.card}>
          <View className={styles.cardHead}>
            <View className={styles.cardIcon}>
              <Text>述</Text>
            </View>
            <Text className={styles.cardTitle}>医生结论解释</Text>
          </View>
          {hasConclusion ? (
            <>
              <View className={styles.conclusionBlock}>
                <Text className={styles.diagLabel}>通俗版</Text>
                <Text className={styles.conclusionText}>{diagSummaryText}</Text>
              </View>
              <View className={styles.conclusionToggle} onClick={() => setShowMedical(v => !v)}>
                <Text>
                  医疗专业版 ({showMedical ? '点击收起' : '点击展开'})
                </Text>
                <Text>{showMedical ? '∧' : '∨'}</Text>
              </View>
              {showMedical ? (
                <Text className={styles.conclusionText}>{diagSuggestionText || '暂无专业版说明'}</Text>
              ) : null}
            </>
          ) : (
            <View className={styles.conclusionEmpty}>
              <Text>完成一次视频问诊后，医生的结论将显示在这里。</Text>
            </View>
          )}
        </View>

        <View className={styles.card}>
          <View className={styles.cardHead}>
            <View className={styles.cardIcon}>
              <Text>径</Text>
            </View>
            <Text className={styles.cardTitle}>我的治疗路径</Text>
          </View>
          <View className={styles.pathSteps}>
            {visibleNodes.map((node, index) => {
              const isDone = node.stageIndex < selectedStage
              const isActive =
                (!node.parentKey && node.stageIndex === selectedStage) ||
                (!!node.parentKey &&
                  node.stageIndex === selectedStage &&
                  node.key === userInfo?.currentCourseNode)
              const showSpine = index < visibleNodes.length - 1
              return (
                <View
                  key={node.key}
                  className={`${styles.pathStep} ${node.parentKey ? styles.pathStepSub : ''}`}
                  onClick={() => onPathStepClick(node)}
                >
                  <View className={styles.pathMarker}>
                    <View
                      className={`${styles.dot} ${
                        isDone ? styles.dotDone : isActive ? styles.dotActive : styles.dotFuture
                      }`}
                    >
                      {switchingIdx === node.stageIndex ? (
                        <Text style={{ fontSize: 10, color: '#fff' }}>…</Text>
                      ) : isDone ? (
                        <Text style={{ fontSize: 12, color: '#fff' }}>✓</Text>
                      ) : null}
                    </View>
                    {showSpine ? (
                      <View className={`${styles.spine} ${isDone ? styles.spineDone : ''}`} />
                    ) : null}
                  </View>
                  <View className={styles.pathCard}>
                    <View className={styles.pathTop}>
                      <Text className={styles.pathName}>{node.label}</Text>
                      {!node.parentKey && node.stageIndex === selectedStage ? (
                        <Text className={styles.pill}>进行中</Text>
                      ) : null}
                      {!!node.parentKey &&
                      node.stageIndex === selectedStage &&
                      node.key === userInfo?.currentCourseNode ? (
                        <Text className={styles.pill}>当前</Text>
                      ) : null}
                    </View>
                    {node.stageIndex <= selectedStage ? (
                      <Text className={styles.pathDate}>{node.date || '—'}</Text>
                    ) : null}
                  </View>
                </View>
              )
            })}
          </View>
        </View>

        <View className={styles.foot}>
          <Text>康复节奏因人而异，具体请以主治团队指导为准。</Text>
        </View>
      </View>
    </View>
  )
}
