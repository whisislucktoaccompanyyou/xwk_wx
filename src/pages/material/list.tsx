import { useState, useCallback, useEffect, useMemo, useRef, FC } from 'react'
import { View, Text, Image, ScrollView } from '@tarojs/components'
import Taro, { usePullDownRefresh } from '@tarojs/taro'
import {
  getStageRecords, getRecord, getRecordAnalysis, fetchRecordImage,
  analyzeRecord, batchAnalyzeRecords, deleteRecord,
} from '@/api/record'
import { useUserStore, getStageIdCache } from '@/store/user'
import SvgIcon from '@/components/SvgIcon'
import styles from './list.module.scss'

interface RecordItem {
  id: number
  record_type: string
  description: string
  file_name: string
  file_size: number
  created_at: string
  file_url: string
  file_access_url: string
  thumbnail_access_url: string
  thumbnail_url: string
  ai_analysis: {
    status: string
    risk_level?: string
    summary_text?: string
    structured_result_json?: string | Record<string, unknown>
    raw_output_text?: string
  } | null
  _stageType: string
  _stageId: number
  _thumbBlob: string
  _origBlob: string
}

const STAGE_META: Record<string, { label: string; ink: string; order: number }> = {
  pre_diagnosis: { label: '诊断前', ink: '#f08c00', order: 0 },
  preoperative_prep: { label: '术前准备', ink: '#d48500', order: 2 },
  surgery: { label: '入院手术', ink: '#c87800', order: 3 },
  postoperative_recovery: { label: '术后康复', ink: '#e88a00', order: 4 },
  chemoradiotherapy: { label: '放化疗', ink: '#d07200', order: 5 },
  follow_up: { label: '康复随访', ink: '#f09500', order: 6 },
}

const TYPE_COLORS: Record<string, string> = {
  ct_scan: '#f08c00', blood_test: '#c45c4a', mri: '#5c6b7a',
  ultrasound: '#e07d00', pathology: '#8b6b7a', other: '#d48500',
}
const TYPE_NAMES: Record<string, string> = {
  ct_scan: 'CT/影像', blood_test: '血液检验', mri: 'MRI',
  ultrasound: '超声', pathology: '病理', other: '其他',
}
const RISK_MAP: Record<string, string> = {
  low: '低风险', medium: '中风险', high: '高风险', critical: '极高风险',
}
const ITEM_STATUS_MAP: Record<string, string> = {
  normal: '正常', abnormal_high: '偏高', abnormal_low: '偏低', abnormal: '异常',
}

function formatTime(dt: string): string {
  if (!dt) return ''
  return dt.replace('T', ' ').slice(0, 16)
}

function formatSize(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return bytes + 'B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB'
  return (bytes / 1024 / 1024).toFixed(1) + 'MB'
}

function getThumbUrl(item: RecordItem): string {
  return item.thumbnail_access_url || item.thumbnail_url || item.file_access_url || item.file_url || item._thumbBlob || ''
}
function getOrigUrl(item: RecordItem | null): string {
  if (!item) return ''
  return item.file_access_url || item.file_url || item._origBlob || item._thumbBlob || ''
}

function getAnalysisTagStyle(item: RecordItem): { text: string; cls: string } {
  const s = item.ai_analysis?.status
  if (!item.ai_analysis) return { text: '未分析', cls: 'aiTagNone' }
  if (s === 'completed') return { text: '已分析', cls: 'aiTagDone' }
  if (s === 'pending') return { text: '分析中', cls: 'aiTagPending' }
  if (s === 'failed') return { text: '分析失败', cls: 'aiTagFailed' }
  return { text: '未分析', cls: 'aiTagNone' }
}

function parseStructuredJson(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) } catch { return null }
  }
  return raw as Record<string, unknown>
}

function getStageInk(type: string): string {
  return (STAGE_META[type] || STAGE_META.pre_diagnosis).ink
}
function getStageName(type: string): string {
  return (STAGE_META[type] || STAGE_META.pre_diagnosis).label
}

export default function MaterialListPage() {
  const { userInfo } = useUserStore()
  const [loading, setLoading] = useState(true)
  const [allRecords, setAllRecords] = useState<RecordItem[]>([])
  const [showPreview, setShowPreview] = useState(false)
  const [currentRecord, setCurrentRecord] = useState<RecordItem | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stageGroups = useMemo(() => {
    const grouped: Record<string, RecordItem[]> = {}
    for (const rec of allRecords) {
      const t = rec._stageType || 'pre_diagnosis'
      if (!grouped[t]) grouped[t] = []
      grouped[t].push(rec)
    }
    return Object.entries(grouped)
      .map(([type, items]) => {
        const meta = STAGE_META[type] || STAGE_META.pre_diagnosis
        return { type, items, ...meta }
      })
      .sort((a, b) => a.order - b.order)
  }, [allRecords])

  const sortedRecords = useMemo(() =>
    [...allRecords].sort((a, b) => {
      const da = a.created_at ? new Date(a.created_at).getTime() : 0
      const db = b.created_at ? new Date(b.created_at).getTime() : 0
      return db - da
    })
  , [allRecords])

  const structuredResult = useMemo(() =>
    parseStructuredJson(currentRecord?.ai_analysis?.structured_result_json)
  , [currentRecord])

  const abnormalCount = useMemo(() => {
    const items = (structuredResult?.items as Array<{ status?: string }>) || []
    return items.filter(it => it.status && it.status !== 'normal').length
  }, [structuredResult])

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }, [])

  const startPolling = useCallback((item: RecordItem) => {
    stopPolling()
    pollTimerRef.current = setInterval(async () => {
      try {
        const detail = await getRecord(item.id) as Record<string, unknown>
        const merged = { ...item, ...detail } as RecordItem
        setCurrentRecord({ ...merged })
        setAllRecords(prev => prev.map(r => r.id === item.id ? { ...r, ...detail } as RecordItem : r))
        const aiStatus = (detail.ai_analysis as RecordItem['ai_analysis'])?.status
        if (aiStatus !== 'pending') stopPolling()
      } catch { stopPolling() }
    }, 5000)
  }, [stopPolling])

  const loadAllRecords = useCallback(async () => {
    const stageCache = getStageIdCache()
    const currentStageId = userInfo?.backendStageId
    const currentStageType = userInfo?.backendStageType

    const stageEntries: [string, number][] = Object.entries(stageCache) as [string, number][]
    if (currentStageId && currentStageType && !stageCache[currentStageType]) {
      stageEntries.push([currentStageType, currentStageId])
    }
    if (stageEntries.length === 0 && currentStageId) {
      stageEntries.push([currentStageType || 'pre_diagnosis', currentStageId])
    }
    if (stageEntries.length === 0) { setLoading(false); return }

    const results = await Promise.allSettled(
      stageEntries.map(async ([stageType, stageId]) => {
        const records = await getStageRecords(stageId)
        return { stageType, stageId, records: (records || []) as Record<string, unknown>[] }
      })
    )

    const all: RecordItem[] = []
    for (const r of results) {
      if (r.status === 'fulfilled') {
        for (const rec of r.value.records) {
          all.push({
            id: Number(rec.id),
            record_type: (rec.record_type as string) || '',
            description: (rec.description as string) || '',
            file_name: (rec.file_name as string) || '',
            file_size: Number(rec.file_size) || 0,
            created_at: (rec.created_at as string) || '',
            file_url: (rec.file_url as string) || '',
            file_access_url: (rec.file_access_url as string) || '',
            thumbnail_access_url: (rec.thumbnail_access_url as string) || '',
            thumbnail_url: (rec.thumbnail_url as string) || '',
            ai_analysis: rec.ai_analysis as RecordItem['ai_analysis'],
            _stageType: r.value.stageType,
            _stageId: r.value.stageId,
            _thumbBlob: '',
            _origBlob: '',
          })
        }
      }
    }

    setAllRecords(all)

    for (const rec of all) {
      if (!getThumbUrl(rec)) {
        fetchRecordImage(rec.id, 'thumbnail').then(url => {
          if (url) setAllRecords(prev => prev.map(r => r.id === rec.id ? { ...r, _thumbBlob: url } : r))
        }).catch(() => {})
      }
      if (!getOrigUrl(rec)) {
        fetchRecordImage(rec.id, 'original').then(url => {
          if (url) setAllRecords(prev => prev.map(r => r.id === rec.id ? { ...r, _origBlob: url } : r))
        }).catch(() => {})
      }
    }

    const unanalyzedIds = all.filter(r => !r.ai_analysis).map(r => r.id).slice(0, 20)
    if (unanalyzedIds.length > 0) {
      batchAnalyzeRecords(unanalyzedIds).catch(() => {})
    }

    setLoading(false)
  }, [userInfo?.backendStageId, userInfo?.backendStageType])

  useEffect(() => { loadAllRecords() }, [loadAllRecords])
  useEffect(() => () => stopPolling(), [stopPolling])

  usePullDownRefresh(() => {
    loadAllRecords().finally(() => Taro.stopPullDownRefresh())
  })

  const previewReport = useCallback(async (item: RecordItem) => {
    setCurrentRecord({ ...item })
    setShowPreview(true)
    setDetailLoading(true)
    try {
      const detail = await getRecord(item.id) as Record<string, unknown>
      const merged = { ...item, ...detail } as RecordItem
      setAllRecords(prev => prev.map(r => r.id === item.id ? { ...r, ...detail } as RecordItem : r))

      if (merged.ai_analysis?.status === 'completed') {
        try {
          const analysis = await getRecordAnalysis(merged.id) as Record<string, unknown>
          if (analysis) {
            merged.ai_analysis = { ...merged.ai_analysis, ...analysis }
          }
        } catch { /* optional */ }
      }

      setCurrentRecord({ ...merged })

      if (!getOrigUrl(merged) && !merged._origBlob) {
        const url = await fetchRecordImage(merged.id, 'original').catch(() => '')
        if (url) {
          merged._origBlob = url
          setAllRecords(prev => prev.map(r => r.id === item.id ? { ...r, _origBlob: url } : r))
          setCurrentRecord({ ...merged })
        }
      }

      if (merged.ai_analysis?.status === 'pending') {
        startPolling(merged)
      }
    } catch { /* skip */ } finally {
      setDetailLoading(false)
    }
  }, [startPolling])

  const closePreview = useCallback(() => {
    setShowPreview(false)
    stopPolling()
  }, [stopPolling])

  const retryAnalysis = useCallback(async () => {
    if (!currentRecord) return
    Taro.showLoading({ title: '正在触发分析...' })
    try {
      const analysis = await analyzeRecord(currentRecord.id, true) as Record<string, unknown>
      const updated = { ...currentRecord }
      if (!updated.ai_analysis) {
        updated.ai_analysis = analysis as RecordItem['ai_analysis']
      } else {
        updated.ai_analysis = { ...updated.ai_analysis, ...analysis }
      }
      setCurrentRecord(updated)
      setAllRecords(prev => prev.map(r => r.id === updated.id ? { ...r, ai_analysis: updated.ai_analysis } : r))
      Taro.hideLoading()
      if (updated.ai_analysis?.status === 'pending') {
        Taro.showToast({ title: '已触发分析，请稍候', icon: 'none' })
        startPolling(updated)
      } else {
        Taro.showToast({ title: '分析完成', icon: 'success' })
      }
    } catch {
      Taro.hideLoading()
      Taro.showToast({ title: '触发分析失败，请重试', icon: 'none' })
    }
  }, [currentRecord, startPolling])

  const confirmDelete = useCallback(async (item: RecordItem) => {
    const { confirm } = await Taro.showModal({
      title: '确认删除',
      content: `确定要删除「${item.description || item.file_name}」吗？\n删除后将无法恢复。`,
      confirmText: '删除',
      confirmColor: '#EF4444',
    })
    if (!confirm) return
    Taro.showLoading({ title: '删除中...' })
    try {
      await deleteRecord(item.id)
      setAllRecords(prev => prev.filter(r => r.id !== item.id))
      if (showPreview && currentRecord?.id === item.id) {
        setShowPreview(false)
        stopPolling()
      }
      Taro.hideLoading()
      Taro.showToast({ title: '已删除', icon: 'success' })
    } catch {
      Taro.hideLoading()
      Taro.showToast({ title: '删除失败，请重试', icon: 'none' })
    }
  }, [showPreview, currentRecord, stopPolling])

  const openFullScreen = useCallback(() => {
    const url = currentRecord ? getOrigUrl(currentRecord) : ''
    if (url) {
      Taro.previewImage({ current: url, urls: [url] })
    }
  }, [currentRecord])

  const goUpload = useCallback(() => {
    Taro.navigateTo({ url: '/pages/material/upload' })
  }, [])

  const goBack = useCallback(() => {
    const pages = Taro.getCurrentPages()
    if (pages.length > 1) {
      Taro.navigateBack()
    } else {
      Taro.switchTab({ url: '/pages/home/index' })
    }
  }, [])

  return (
    <View className={styles.page}>
      <View className={styles.pageBg} />

      <View className={styles.pageHeader}>
        <View className={styles.headerBack} onClick={goBack}>
          <SvgIcon name='arrow' size={18} color='#2f4f4f' style={{ transform: 'rotate(180deg)' }} />
        </View>
        <View className={styles.headerTitles}>
          <Text className={styles.headerTitle}>我的资料</Text>
          <Text className={styles.headerSub}>各阶段上传的报告，集中在此查看</Text>
        </View>
        <View className={styles.headerPlaceholder} />
      </View>

      <View className={styles.pageBody}>
        {loading ? (
          <View className={styles.loadingWrap}>
            <Text className={styles.loadingText}>加载中...</Text>
          </View>
        ) : allRecords.length > 0 ? (
          <>
            <View className={styles.timelineHeader}>
              <Text className={styles.timelineMainTitle}>检查报告时间轴</Text>
              <Text className={styles.timelineMainDesc}>
                共 {allRecords.length} 份 · 分布在 {stageGroups.length} 个阶段
              </Text>
            </View>

            <View className={styles.timelineContainer}>
              <View className={styles.timelineLine} />
              {sortedRecords.map(item => {
                const tag = getAnalysisTagStyle(item)
                const typeColor = TYPE_COLORS[item.record_type] || '#d48500'
                return (
                  <View key={item.id} className={styles.timelineItem}>
                    <View className={styles.timelineDot} style={{ background: typeColor }} />
                    <View className={styles.timelineCard} onClick={() => previewReport(item)}>
                      <View className={styles.tcardTop}>
                        <View className={styles.tcardDateRow}>
                          <SvgIcon name='clockCircle' size={12} color='#e0a050' />
                          <Text className={styles.tcardDate}>{formatTime(item.created_at)}</Text>
                        </View>
                        <View
                          className={styles.tcardTypeBadge}
                          style={{ background: typeColor + '18', color: typeColor }}
                        >
                          <Text className={styles.tcardTypeBadgeText} style={{ color: typeColor }}>
                            {TYPE_NAMES[item.record_type] || item.record_type}
                          </Text>
                        </View>
                      </View>
                      <Text className={styles.tcardTitle}>
                        {item.description || item.file_name}
                      </Text>
                      {getThumbUrl(item) ? (
                        <View className={styles.tcardPreviewRow}>
                          <Image
                            className={styles.tcardThumb}
                            src={getThumbUrl(item)}
                            mode='aspectFill'
                          />
                          <View className={styles.tcardFileInfo}>
                            <Text className={styles.tcardFilename}>{item.file_name}</Text>
                            <Text className={styles.tcardFilesize}>{formatSize(item.file_size)}</Text>
                          </View>
                        </View>
                      ) : null}
                      <View className={styles.tcardBottom}>
                        <View className={styles.tcardStage}>
                          <View className={styles.tcardStageDot} style={{ background: getStageInk(item._stageType) }} />
                          <Text className={styles.tcardStageName}>{getStageName(item._stageType)}</Text>
                        </View>
                        <Text className={`${styles.aiTag} ${styles[tag.cls]}`}>{tag.text}</Text>
                      </View>
                    </View>
                  </View>
                )
              })}
            </View>
          </>
        ) : (
          <View className={styles.emptyState}>
            <View className={styles.emptyGlow} />
            <View className={styles.emptyIconCircle}>
              <SvgIcon name='records' size={36} color='#f08c00' />
            </View>
            <Text className={styles.emptyTitle}>还没有资料</Text>
            <Text className={styles.emptyDesc}>上传检查报告，方便医生按阶段查看</Text>
            <View className={styles.emptyAction} onClick={goUpload}>
              <Text className={styles.emptyActionText}>+ 上传资料</Text>
            </View>
          </View>
        )}
      </View>

      {/* FAB */}
      {allRecords.length > 0 && (
        <View className={styles.fabUpload} onClick={goUpload}>
          <Text className={styles.fabIcon}>+</Text>
        </View>
      )}

      {/* Preview Popup */}
      {showPreview && currentRecord && (
        <View className={styles.previewOverlay} onClick={closePreview}>
          <View className={styles.previewPopup} onClick={e => e.stopPropagation()}>
            <ScrollView scrollY className={styles.previewScroll}>
              <View className={styles.previewContainer}>
                <View className={styles.previewHeader}>
                  <Text className={styles.previewTitle}>
                    {currentRecord.description || currentRecord.file_name}
                  </Text>
                  <View onClick={closePreview} className={styles.previewClose}>
                    <Text className={styles.previewCloseText}>✕</Text>
                  </View>
                </View>

                <View className={styles.previewImage}>
                  {getOrigUrl(currentRecord) ? (
                    <Image
                      src={getOrigUrl(currentRecord)}
                      className={styles.fullImage}
                      mode='widthFix'
                      onClick={openFullScreen}
                    />
                  ) : (
                    <View className={styles.previewImagePlaceholder}>
                      <Text className={styles.loadingText}>加载中...</Text>
                    </View>
                  )}
                </View>

                <View className={styles.previewDetails}>
                  <DetailRow label='文件名' value={currentRecord.file_name} />
                  <DetailRow label='类型' value={TYPE_NAMES[currentRecord.record_type] || currentRecord.record_type} />
                  <DetailRow label='大小' value={formatSize(currentRecord.file_size)} />
                  <DetailRow label='上传时间' value={formatTime(currentRecord.created_at)} />
                </View>

                {detailLoading ? (
                  <View className={styles.aiSection}>
                    <Text className={styles.aiSectionTitle}>AI 分析结果</Text>
                    <View className={styles.aiLoading}>
                      <Text className={styles.aiLoadingText}>加载中...</Text>
                    </View>
                  </View>
                ) : currentRecord.ai_analysis ? (
                  <View className={styles.aiSection}>
                    <Text className={styles.aiSectionTitle}>AI 分析结果</Text>
                    {currentRecord.ai_analysis.status === 'pending' ? (
                      <View className={styles.aiPending}>
                        <Text className={styles.aiPendingText}>AI 正在分析中，请稍候...</Text>
                      </View>
                    ) : currentRecord.ai_analysis.status === 'completed' ? (
                      <View className={styles.aiResult}>
                        {currentRecord.ai_analysis.risk_level && (
                          <View className={styles.aiRisk}>
                            <Text className={styles.aiRiskLabel}>风险等级</Text>
                            <Text className={`${styles.aiRiskVal} ${styles['risk_' + currentRecord.ai_analysis.risk_level]}`}>
                              {RISK_MAP[currentRecord.ai_analysis.risk_level] || currentRecord.ai_analysis.risk_level}
                            </Text>
                          </View>
                        )}
                        {currentRecord.ai_analysis.summary_text && (
                          <View className={styles.aiSummary}>
                            <Text className={styles.aiSummaryLabel}>分析摘要</Text>
                            <Text className={styles.aiSummaryText}>{currentRecord.ai_analysis.summary_text}</Text>
                          </View>
                        )}
                        {(structuredResult?.impression as string) && (
                          <View className={styles.aiImpression}>
                            <View className={styles.aiBlockLabel}>
                              <Text className={styles.aiBlockLabelText}>综合印象</Text>
                            </View>
                            <Text className={styles.aiImpressionText}>{structuredResult!.impression as string}</Text>
                          </View>
                        )}
                        {((structuredResult?.findings as string[])?.length ?? 0) > 0 && (
                          <View className={styles.aiFindings}>
                            <View className={styles.aiBlockLabel}>
                              <Text className={styles.aiBlockLabelText}>关键发现</Text>
                            </View>
                            {(structuredResult!.findings as string[]).map((f, i) => (
                              <View key={i} className={styles.aiFindingItem}>
                                <View className={styles.aiFindingDot} />
                                <Text className={styles.aiFindingText}>{f}</Text>
                              </View>
                            ))}
                          </View>
                        )}
                        {((structuredResult?.items as unknown[])?.length ?? 0) > 0 && (
                          <View className={styles.aiItems}>
                            <View className={styles.aiBlockLabel}>
                              <Text className={styles.aiBlockLabelText}>检查指标</Text>
                              {abnormalCount > 0 && (
                                <Text className={styles.aiItemsAbnormalHint}>{abnormalCount} 项异常</Text>
                              )}
                            </View>
                            <View className={styles.aiItemsTable}>
                              {(structuredResult!.items as Array<{ name: string; value: string; unit?: string; status?: string }>).map((it, i) => (
                                <View
                                  key={i}
                                  className={`${styles.aiItemRow} ${it.status && it.status !== 'normal' ? styles.aiItemAbnormal : ''}`}
                                >
                                  <Text className={styles.aiItemName}>{it.name}</Text>
                                  <View className={styles.aiItemValue}>
                                    <Text className={styles.aiItemNum}>{it.value}</Text>
                                    {it.unit && <Text className={styles.aiItemUnit}>{it.unit}</Text>}
                                  </View>
                                  <View className={styles.aiItemStatus}>
                                    <View className={`${styles.statusDot} ${styles['dot_' + (it.status || 'normal')]}`} />
                                    <Text className={styles.aiItemStatusText}>
                                      {ITEM_STATUS_MAP[it.status || 'normal'] || it.status || '正常'}
                                    </Text>
                                  </View>
                                </View>
                              ))}
                            </View>
                          </View>
                        )}
                        {currentRecord.ai_analysis.raw_output_text && !currentRecord.ai_analysis.summary_text && !structuredResult && (
                          <View className={styles.aiSummary}>
                            <Text className={styles.aiSummaryLabel}>分析详情</Text>
                            <Text className={styles.aiSummaryText}>{currentRecord.ai_analysis.raw_output_text}</Text>
                          </View>
                        )}
                      </View>
                    ) : currentRecord.ai_analysis.status === 'failed' ? (
                      <View className={styles.aiFailed}>
                        <Text className={styles.aiFailedText}>分析失败</Text>
                        <View className={styles.aiRetryBtn} onClick={retryAnalysis}>
                          <Text className={styles.aiRetryBtnText}>重新分析</Text>
                        </View>
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View className={styles.aiSection}>
                    <Text className={styles.aiSectionTitle}>AI 分析结果</Text>
                    <View className={styles.aiNone}>
                      <Text className={styles.aiNoneText}>暂无分析结果</Text>
                      <View className={styles.aiRetryBtn} onClick={retryAnalysis}>
                        <Text className={styles.aiRetryBtnText}>触发分析</Text>
                      </View>
                    </View>
                  </View>
                )}

                <View className={styles.previewDeleteBar}>
                  <View className={styles.previewDeleteBtn} onClick={() => confirmDelete(currentRecord)}>
                    <Text className={styles.previewDeleteBtnText}>删除此报告</Text>
                  </View>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  )
}

const DetailRow: FC<{ label: string; value: string }> = ({ label, value }) => (
  <View className={styles.detailRow}>
    <Text className={styles.detailLabel}>{label}</Text>
    <Text className={styles.detailVal}>{value}</Text>
  </View>
)
