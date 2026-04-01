import { useEffect, useMemo } from 'react'
import { View, Text } from '@tarojs/components'
import { Button } from '@nutui/nutui-react-taro'
import type { UserInfo } from '@/types'
import SvgIcon from '@/components/SvgIcon'
import { useChemoRegimen } from '@/hooks/useChemoRegimen'
import { getMainStageNodes } from '@/data/courseStages'
import { blockIfStageLocked } from './stageLocked'

interface Props {
  userInfo: UserInfo | null
  locked: boolean
}

export default function StageChemo({ userInfo, locked }: Props) {
  const currentStageName = useMemo(() => {
    const cs = userInfo?.currentStage ?? 0
    if (cs === 0) return '诊断前'
    const node = getMainStageNodes().find(n => n.stageIndex === cs)
    return node?.label ?? '当前阶段'
  }, [userInfo?.currentStage])

  const {
    loading,
    regimensList,
    activeRegimenId,
    activeDetail,
    selectRegimen,
    refresh,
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
  } = useChemoRegimen()

  useEffect(() => {
    if (userInfo?.currentStage === 5) {
      void refresh()
    }
  }, [userInfo?.currentStage, userInfo?.patientProfileId])

  if (loading) {
    return (
      <View className="chemo-state-block">
        <Text style={{ fontSize: 28, color: '#999' }}>加载放化疗方案…</Text>
      </View>
    )
  }

  if (!activeDetail) {
    return (
      <View>
        <View className="stage-card-wrapper">
          <View className="chemo-empty-card">
            <View className="chemo-empty-illustration">
              <View className="chemo-empty-bg-bars">
                <View className="chemo-empty-bar chemo-empty-bar--1" />
                <View className="chemo-empty-bar chemo-empty-bar--2" />
                <View className="chemo-empty-bar chemo-empty-bar--3" />
                <View className="chemo-empty-bar chemo-empty-bar--4" />
                <View className="chemo-empty-bar chemo-empty-bar--5" />
              </View>
              <View className="chemo-empty-search-icon">
                <SvgIcon name="search" size={36} color="#c4c8d0" />
              </View>
            </View>
            <Text className="chemo-empty-title">暂无医生推送的放化疗方案</Text>
            <Text className="chemo-empty-hint">
              医生推送方案后，将在此展示疗程进度、用药与注意事项。
            </Text>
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
    )
  }

  return (
    <View>
      {regimensList.length > 1 ? (
        <View className="chemo-regimen-switch">
          {regimensList.map(r => (
            <View
              key={r.id}
              className={`chemo-regimen-pill ${r.id === activeRegimenId ? 'chemo-regimen-pill--active' : ''}`}
              onClick={() => {
                if (blockIfStageLocked(locked)) return
                void selectRegimen(r.id)
              }}
            >
              <Text>{r.regimen_name}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View className="stage-card-wrapper">
      <View className="chemo-progress-card">
        <View className="chemo-progress-header">
          <View className="chemo-progress-icon-wrap">
            <SvgIcon name="clockCircle" size={20} color="#fff" />
          </View>
          <View className="chemo-progress-title-group">
            <Text className="chemo-progress-title">疗程进度</Text>
            <Text className="chemo-progress-subtitle">{activeDetail.regimen_name}</Text>
          </View>
          {cyclesParsed.totalCycles > 0 ? (
            <Text className="chemo-progress-cycle-badge">
              {cyclesParsed.displayCurrentCycle > 0 ? (
                <>第 <Text style={{ fontWeight: '700' }}>{cyclesParsed.displayCurrentCycle}</Text> / {cyclesParsed.totalCycles} 周期</>
              ) : (
                <>共 {cyclesParsed.totalCycles} 周期</>
              )}
            </Text>
          ) : null}
        </View>

        {cyclesParsed.totalCycles > 0 ? (
          <View className="chemo-progress-bar-wrap">
            <View className="chemo-progress-bar-track">
              <View className="chemo-progress-bar-fill" style={{ width: `${progressPercent}%` }} />
              <View className="chemo-progress-bar-nodes">
                {Array.from({ length: cyclesParsed.totalCycles }, (_, i) => i + 1).map(n => (
                  <View
                    key={n}
                    className={`chemo-progress-node ${
                      n < cyclesParsed.displayCurrentCycle
                        ? 'chemo-progress-node--done'
                        : n === cyclesParsed.displayCurrentCycle
                          ? 'chemo-progress-node--active'
                          : 'chemo-progress-node--future'
                    }`}
                  >
                    <View className="chemo-progress-node-dot" />
                    <Text className="chemo-progress-node-label">C{n}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        ) : null}

        {progressInfoItems.length > 0 ? (
          <View className="chemo-progress-info">
            {progressInfoItems.map((item, idx) => (
              <View key={`${item.label}-${idx}`}>
                {idx > 0 ? <View className="chemo-progress-info-divider" /> : null}
                <View className="chemo-progress-info-item">
                  <Text className="chemo-progress-info-label">{item.label}</Text>
                  <Text className={`chemo-progress-info-value ${item.accent ? 'chemo-progress-info-value--accent' : ''}`}>
                    {item.value}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {statusText || publishedLabel ? (
          <View className="chemo-meta-row">
            {statusText ? <Text className="chemo-meta-tag">状态 · {statusText}</Text> : null}
            {publishedLabel ? <Text className="chemo-meta-tag">推送 · {publishedLabel}</Text> : null}
          </View>
        ) : null}

        {rationale ? (
          <View className="chemo-rationale">
            <Text className="chemo-rationale-label">方案说明</Text>
            <Text className="chemo-rationale-text">{rationale}</Text>
          </View>
        ) : null}

        {doseNotes ? (
          <View className="chemo-rationale">
            <Text className="chemo-rationale-label">剂量调整说明</Text>
            <Text className="chemo-rationale-text">{doseNotes}</Text>
          </View>
        ) : null}

        <View className="chemo-progress-footer">
          <SvgIcon name="info" size={13} color="#9ca3af" />
          <Text>如有调整请以主治医生最新医嘱为准</Text>
        </View>
      </View>

      {monitoringLines.length > 0 || warningLines.length > 0 ? (
        <View className="chemo-extra-card">
          {monitoringLines.length > 0 ? (
            <View className="chemo-extra-block">
              <Text className="chemo-extra-title">监测计划</Text>
              <View className="chemo-extra-list">
                {monitoringLines.map((line, i) => (
                  <View key={`m${i}`} className="chemo-extra-list-item">
                    <Text>• {line}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {warningLines.length > 0 ? (
            <View className="chemo-extra-block">
              <Text className="chemo-extra-title">注意事项</Text>
              <View className="chemo-extra-list chemo-extra-list--warn">
                {warningLines.map((line, i) => (
                  <View key={`w${i}`} className="chemo-extra-list-item">
                    <Text>• {line}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {drugRows.length > 0 || premedLines.length > 0 ? (
        <View className="chemo-med-card">
          <View className="chemo-med-deco" />
          <View className="chemo-med-header">
            <View className="chemo-med-icon">
              <SvgIcon name="capsule" size={18} color="#fff" />
            </View>
            <View className="chemo-med-title-group">
              <Text className="chemo-med-title">方案用药</Text>
              <Text className="chemo-med-subtitle">以医生推送方案为准，请按时复诊与验血</Text>
            </View>
            {drugRows.length > 0 ? (
              <Text className="chemo-med-count">
                <Text className="chemo-med-count-num">{drugRows.length}</Text> 种
              </Text>
            ) : null}
          </View>
          {drugRows.length > 0 ? (
            <View className="chemo-med-list">
              {drugRows.map((med, idx) => (
                <View
                  key={med.key}
                  className="chemo-med-item"
                  style={{ animationDelay: `${idx * 0.06}s` }}
                >
                  <View className="chemo-med-item-left">
                    <View className="chemo-med-pill-dot" style={{ background: med.color }} />
                    <View className="chemo-med-item-info">
                      <Text className="chemo-med-name">{med.name}</Text>
                      <Text className="chemo-med-dosage">{med.dosage}</Text>
                    </View>
                  </View>
                  <View className="chemo-med-item-right">
                    <Text className="chemo-med-time-tag">{med.dayLabel}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {premedLines.length > 0 ? (
            <View className="chemo-premed-block">
              <Text className="chemo-premed-title">预处理 / 辅助用药</Text>
              {premedLines.map((line, pi) => (
                <Text key={`p${pi}`} className="chemo-premed-line">{line}</Text>
              ))}
            </View>
          ) : null}
          <View className="chemo-med-footer">
            <Text className="chemo-med-tip">
              <SvgIcon name="warning" size={12} color="#f08c00" />
              <Text> 如出现严重不适请立即停药并联系医生</Text>
            </Text>
          </View>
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

      {sideEffects.length > 0 ? (
        <View className="stage-card-wrapper">
          <View className="chemo-side-effect-card">
            <View className="chemo-side-effect-header">
              <View className="chemo-side-effect-icon-wrap">
                <SvgIcon name="warning" size={20} color="#fff" />
              </View>
              <View className="chemo-side-effect-title-group">
                <Text className="chemo-side-effect-title">可能出现的副反应</Text>
                <Text className="chemo-side-effect-subtitle">勾选今日出现的症状，便于复诊时与医生沟通</Text>
              </View>
            </View>
            <View className="chemo-side-effect-checklist">
              {sideEffects.map((item, idx) => (
                <View
                  key={item.key}
                  className="chemo-side-effect-item"
                  onClick={() => {
                    if (blockIfStageLocked(locked)) return
                    toggleSideEffect(idx)
                  }}
                >
                  <View className={`chemo-side-effect-check ${item.checked ? 'chemo-side-effect-check--active' : ''}`}>
                    {item.checked ? <SvgIcon name="success" size={12} color="#fff" /> : null}
                  </View>
                  <View className="chemo-side-effect-item-body">
                    <Text className="chemo-side-effect-name">{item.name}</Text>
                    <Text className="chemo-side-effect-hint">{item.hint}</Text>
                  </View>
                  {item.checked ? (
                    <Text className={`chemo-side-effect-severity chemo-side-effect-severity--${item.severity}`}>
                      {severityLabel(item.severity)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
            <View className="chemo-side-effect-actions">
              <Button
                className="chemo-side-effect-submit-btn"
                disabled={!hasCheckedSideEffects}
                onClick={() => {
                  if (blockIfStageLocked(locked)) return
                  submitSideEffects()
                }}
              >
                <SvgIcon name="records" size={14} color={hasCheckedSideEffects ? '#4F6EF7' : '#ccc'} />
                <Text> 提交今日记录</Text>
              </Button>
              <Button
                className="chemo-side-effect-sos-btn"
                onClick={() => {
                  if (blockIfStageLocked(locked)) return
                  contactDoctorSOS()
                }}
              >
                <SvgIcon name="phone" size={14} color="#EF4444" />
                <Text> 紧急联系医生</Text>
              </Button>
            </View>
            <View className="chemo-side-effect-footer">
              <SvgIcon name="bulb" size={13} color="#9ca3af" />
              <Text>轻度副反应属正常现象，重度症状请及时就医</Text>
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
