import { useState, useCallback, useEffect, useRef } from 'react'
import { View, Text, Image, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import {
  uploadMedicalRecord,
  getStageRecords,
  getRecord,
  getRecordAnalysis,
  deleteRecord,
  fetchRecordImage,
} from '@/api/record'
import { useUserStore } from '@/store/user'
import SvgIcon from '@/components/SvgIcon'
import { navigateBack } from '@/utils/navigate'
import styles from './upload.module.scss'

interface UploadCategory {
  id: number
  name: string
  icon: 'records' | 'todoList'
  color: string
  backendType: string
}

interface AiAnalysis {
  status: string
  risk_level?: string
  summary_text?: string
  raw_output_text?: string
  structured_result_json?: string | Record<string, unknown>
}

interface RecordItem {
  id: number
  catId: number
  recordType: string
  localUrl: string
  originUrl: string
  fileName: string
  fileSize: number
  createdAt: string
  aiAnalysis: AiAnalysis | null
}

interface StructuredItem {
  name: string
  value: string
  unit?: string
  status?: string
}

interface StructuredResult {
  impression?: string
  findings?: string[]
  items?: StructuredItem[]
}

const CATEGORIES: UploadCategory[] = [
  { id: 1, name: 'CT报告', icon: 'records', color: '#2F80ED', backendType: 'ct_scan' },
  { id: 2, name: '其他报告', icon: 'todoList', color: '#6B7280', backendType: 'other' },
]

const TIPS = [
  '请上传清晰的照片，确保文字和图像清晰可见',
  '支持 JPG、PNG 格式图片，单个文件不超过 20MB',
  '上传后系统将自动进行 AI 分析，分析完成后可查看结果',
]

const TIP_COLORS = ['#2F80ED', '#36C6A5', '#FF9500']

function formatSize(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return bytes + 'B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB'
  return (bytes / 1024 / 1024).toFixed(1) + 'MB'
}

function formatTime(dt: string): string {
  if (!dt) return ''
  return dt.replace('T', ' ').slice(0, 16)
}

function getRiskText(level: string): string {
  const map: Record<string, string> = { low: '低风险', medium: '中风险', high: '高风险', critical: '极高风险' }
  return map[level] || level
}

function getRiskStyleClass(level: string): string {
  if (level === 'low') return styles.riskLow
  if (level === 'medium') return styles.riskMedium
  if (level === 'high' || level === 'critical') return styles.riskHigh
  return ''
}

function getItemStatusText(status?: string): string {
  const map: Record<string, string> = { normal: '正常', abnormal_high: '偏高', abnormal_low: '偏低', abnormal: '异常' }
  return map[status || ''] || status || '正常'
}

function getStatusDotClass(status?: string): string {
  const s = status || 'normal'
  if (s === 'normal') return styles.dotNormal
  if (s === 'abnormal_high') return styles.dotAbnormalHigh
  if (s === 'abnormal_low') return styles.dotAbnormalLow
  if (s === 'abnormal') return styles.dotAbnormal
  return styles.dotNormal
}

function parseStructuredJson(raw: unknown): StructuredResult | null {
  if (!raw) return null
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) } catch { return null }
  }
  return raw as StructuredResult
}

function getBadgeInfo(rec: RecordItem): { icon: 'success' | 'clockCircle' | 'warning' | 'info'; bg: string } {
  const s = rec.aiAnalysis?.status
  if (s === 'completed') return { icon: 'success', bg: '#10B981' }
  if (s === 'pending' || s === 'processing') return { icon: 'clockCircle', bg: '#3B82F6' }
  if (s === 'failed') return { icon: 'warning', bg: '#EF4444' }
  return { icon: 'info', bg: '#94A3B8' }
}

function resolveThumbUrl(rec: Record<string, unknown>): string {
  return (
    (rec.thumbnail_access_url as string) ||
    (rec.thumbnail_url as string) ||
    (rec.file_access_url as string) ||
    (rec.file_url as string) ||
    ''
  )
}

function resolveOriginUrl(rec: Record<string, unknown>): string {
  return (rec.file_access_url as string) || (rec.file_url as string) || resolveThumbUrl(rec)
}

export default function MaterialUploadPage() {
  const { userInfo } = useUserStore()
  const [records, setRecords] = useState<RecordItem[]>([])
  const [uploadingCat, setUploadingCat] = useState<number | null>(null)
  const [showPreview, setShowPreview] = useState(false)
  const [previewRecord, setPreviewRecord] = useState<RecordItem | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const uploadPollTimers = useRef<Record<number, ReturnType<typeof setInterval>>>({})

  const stageId = userInfo?.backendStageId
  const patientId = userInfo?.patientProfileId

  /* ---- Data loading ---- */

  const loadExisting = useCallback(async () => {
    if (!stageId) return
    try {
      const raw = await getStageRecords(stageId)
      const arr = Array.isArray(raw) ? raw : []
      const mapped: RecordItem[] = arr.map((r: Record<string, unknown>) => ({
        id: Number(r.id),
        catId: (r.record_type as string) === 'ct_scan' ? 1 : 2,
        recordType: (r.record_type as string) || 'other',
        localUrl: resolveThumbUrl(r),
        originUrl: resolveOriginUrl(r),
        fileName: (r.file_name as string) || '',
        fileSize: Number(r.file_size) || 0,
        createdAt: (r.created_at as string) || '',
        aiAnalysis: (r.ai_analysis as AiAnalysis) || null,
      }))
      setRecords(mapped)

      mapped.forEach(async (rec) => {
        if (!rec.localUrl) {
          try {
            const url = await fetchRecordImage(rec.id, 'thumbnail')
            if (url) setRecords(prev => prev.map(p => p.id === rec.id ? { ...p, localUrl: url } : p))
          } catch { /* skip */ }
        }
        if (!rec.originUrl) {
          try {
            const url = await fetchRecordImage(rec.id, 'original')
            if (url) setRecords(prev => prev.map(p => p.id === rec.id ? { ...p, originUrl: url } : p))
          } catch { /* skip */ }
        }
        if (rec.aiAnalysis?.status === 'pending') {
          startUploadPoll(rec.id)
        }
      })
    } catch { /* skip */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageId])

  useEffect(() => { loadExisting() }, [loadExisting])
  useDidShow(() => { if (stageId) loadExisting() })

  useEffect(() => {
    return () => {
      stopPreviewPolling()
      stopAllUploadPolls()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ---- Upload AI polling ---- */

  function startUploadPoll(recId: number) {
    if (uploadPollTimers.current[recId]) return
    let attempts = 0
    uploadPollTimers.current[recId] = setInterval(async () => {
      attempts++
      if (attempts > 40) {
        clearInterval(uploadPollTimers.current[recId])
        delete uploadPollTimers.current[recId]
        return
      }
      try {
        const detail = (await getRecord(recId)) as Record<string, unknown>
        const ai = detail.ai_analysis as AiAnalysis | null
        setRecords(prev => prev.map(r => r.id === recId ? { ...r, aiAnalysis: ai } : r))

        const status = ai?.status
        if (status === 'completed' || status === 'failed') {
          clearInterval(uploadPollTimers.current[recId])
          delete uploadPollTimers.current[recId]
          if (status === 'completed') {
            try {
              const analysis = (await getRecordAnalysis(recId)) as Record<string, unknown>
              setRecords(prev => prev.map(r =>
                r.id === recId ? { ...r, aiAnalysis: { ...r.aiAnalysis!, ...analysis } as AiAnalysis } : r
              ))
            } catch { /* skip */ }
          }
        }
      } catch {
        clearInterval(uploadPollTimers.current[recId])
        delete uploadPollTimers.current[recId]
      }
    }, 3000)
  }

  function stopAllUploadPolls() {
    for (const id of Object.keys(uploadPollTimers.current)) {
      clearInterval(uploadPollTimers.current[Number(id)])
    }
    uploadPollTimers.current = {}
  }

  /* ---- Preview polling ---- */

  function startPreviewPolling(rec: RecordItem) {
    stopPreviewPolling()
    pollTimerRef.current = setInterval(async () => {
      try {
        const detail = (await getRecord(rec.id)) as Record<string, unknown>
        let ai = detail.ai_analysis as AiAnalysis | null
        if (ai?.status === 'completed') {
          try {
            const analysis = (await getRecordAnalysis(rec.id)) as Record<string, unknown>
            ai = { ...ai, ...analysis } as AiAnalysis
          } catch { /* skip */ }
        }
        setPreviewRecord(prev => prev ? { ...prev, aiAnalysis: ai } : null)
        setRecords(prev => prev.map(r => r.id === rec.id ? { ...r, aiAnalysis: ai } : r))
        if (ai?.status !== 'pending') stopPreviewPolling()
      } catch {
        stopPreviewPolling()
      }
    }, 3000)
  }

  function stopPreviewPolling() {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }

  /* ---- Upload handler ---- */

  const pickAndUpload = useCallback(async (cat: UploadCategory) => {
    if (!stageId || !patientId) {
      Taro.showToast({ title: '请先完善档案', icon: 'none' })
      return
    }
    try {
      const res = await Taro.chooseImage({ count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'] })
      const filePath = res.tempFilePaths?.[0]
      if (!filePath) return

      setUploadingCat(cat.id)
      Taro.showLoading({ title: `上传${cat.name}…` })

      const result = (await uploadMedicalRecord({
        patientId,
        stageId,
        recordType: cat.backendType,
        description: cat.name,
        filePath,
      })) as Record<string, unknown>

      const newRec: RecordItem = {
        id: Number(result.id),
        catId: cat.id,
        recordType: cat.backendType,
        localUrl: resolveThumbUrl(result) || filePath,
        originUrl: resolveOriginUrl(result) || filePath,
        fileName: (result.file_name as string) || '',
        fileSize: Number(result.file_size) || 0,
        createdAt: (result.created_at as string) || '',
        aiAnalysis: (result.ai_analysis as AiAnalysis) || { status: 'pending' },
      }
      setRecords(prev => [...prev, newRec])
      startUploadPoll(newRec.id)
      Taro.hideLoading()
      Taro.showToast({ title: '上传成功', icon: 'success' })
    } catch (e: unknown) {
      Taro.hideLoading()
      const msg = e instanceof Error ? e.message : '上传失败'
      Taro.showToast({ title: msg, icon: 'none' })
    } finally {
      setUploadingCat(null)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageId, patientId])

  /* ---- Preview handler ---- */

  const openPreview = useCallback(async (rec: RecordItem) => {
    setPreviewRecord(rec)
    setShowPreview(true)
    setPreviewLoading(true)
    try {
      const detail = (await getRecord(rec.id)) as Record<string, unknown>
      let ai = detail.ai_analysis as AiAnalysis | null
      if (ai?.status === 'completed') {
        try {
          const analysis = (await getRecordAnalysis(rec.id)) as Record<string, unknown>
          ai = { ...ai, ...analysis } as AiAnalysis
        } catch { /* skip */ }
      }
      const updated: RecordItem = {
        ...rec,
        fileName: (detail.file_name as string) || rec.fileName,
        fileSize: Number(detail.file_size) || rec.fileSize,
        createdAt: (detail.created_at as string) || rec.createdAt,
        aiAnalysis: ai,
      }
      setPreviewRecord(updated)
      setRecords(prev => prev.map(r => r.id === rec.id ? { ...r, aiAnalysis: ai } : r))
      if (ai?.status === 'pending') startPreviewPolling(updated)
    } catch { /* skip */ } finally {
      setPreviewLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const closePreview = useCallback(() => {
    setShowPreview(false)
    stopPreviewPolling()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const viewFullImage = useCallback((url: string) => {
    if (url) Taro.previewImage({ current: url, urls: [url] })
  }, [])

  /* ---- Delete handler ---- */

  const onDeleteRecord = useCallback(async (rec: RecordItem) => {
    const { confirm } = await Taro.showModal({
      title: '确认删除',
      content: `确定要删除「${rec.fileName || '此报告'}」吗？删除后将无法恢复。`,
      confirmText: '删除',
      confirmColor: '#EF4444',
    })
    if (!confirm) return
    try {
      Taro.showLoading({ title: '删除中…' })
      await deleteRecord(rec.id)
      setRecords(prev => prev.filter(r => r.id !== rec.id))
      if (previewRecord?.id === rec.id) closePreview()
      Taro.hideLoading()
      Taro.showToast({ title: '已删除', icon: 'success' })
    } catch {
      Taro.hideLoading()
      Taro.showToast({ title: '删除失败', icon: 'none' })
    }
  }, [previewRecord, closePreview])

  const goHome = useCallback(() => {
    Taro.switchTab({ url: '/pages/home/index' })
  }, [])

  const catRecords = (catId: number) => records.filter(r => r.catId === catId)

  const structuredResult = previewRecord?.aiAnalysis?.structured_result_json
    ? parseStructuredJson(previewRecord.aiAnalysis.structured_result_json)
    : null

  const abnormalCount = structuredResult?.items
    ? structuredResult.items.filter((it: StructuredItem) => it.status && it.status !== 'normal').length
    : 0

  return (
    <View className={styles.page}>
      {/* Custom NavBar */}
      <View className={styles.safeTop} />
      <View className={styles.navBar}>
        <View className={styles.navBackBtn} onClick={navigateBack}>
          <View className={styles.navArrow} />
          <Text className={styles.navBackText}>返回</Text>
        </View>
        <Text className={styles.navTitle}>上传资料</Text>
        <View className={styles.navRight} />
      </View>

      {/* Page Content */}
      <View className={styles.content}>
        {/* Tips Card */}
        <View className={styles.tipsCard}>
          <Text className={styles.tipsTitle}>上传须知</Text>
          <View className={styles.tipsList}>
            {TIPS.map((tip, i) => (
              <View key={i} className={styles.tipItem}>
                <View className={styles.tipDot} style={{ background: TIP_COLORS[i] }} />
                <Text className={styles.tipText}>{tip}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Category Modules */}
        {CATEGORIES.map(cat => {
          const items = catRecords(cat.id)
          const isUploading = uploadingCat === cat.id
          return (
            <View key={cat.id} className={styles.moduleCard}>
              <View className={styles.moduleHeader}>
                <View className={styles.moduleIcon} style={{ background: cat.color }}>
                  <SvgIcon name={cat.icon} size={16} color='#fff' />
                </View>
                <View className={styles.moduleHeaderText}>
                  <Text className={styles.moduleName}>{cat.name}</Text>
                  {cat.backendType === 'ct_scan' && (
                    <Text className={styles.moduleHint}>请上传清晰的报告页</Text>
                  )}
                </View>
                <Text className={styles.moduleCount}>{items.length} 张</Text>
              </View>

              <View className={styles.moduleBody}>
                {items.length > 0 && (
                  <View className={styles.thumbGrid}>
                    {items.map(rec => {
                      const badge = getBadgeInfo(rec)
                      return (
                        <View key={rec.id} className={styles.imgItem} onClick={() => openPreview(rec)}>
                          <View className={styles.imgThumbWrap}>
                            {rec.localUrl ? (
                              <Image className={styles.imgThumb} src={rec.localUrl} mode='aspectFill' />
                            ) : (
                              <View className={styles.imgThumbPlaceholder}>
                                <SvgIcon name='records' size={18} color='#c0c8c4' />
                              </View>
                            )}
                          </View>
                          <View className={styles.imgBadge} style={{ background: badge.bg }}>
                            <SvgIcon name={badge.icon} size={10} color='#fff' />
                          </View>
                          <View className={styles.imgInfo}>
                            <Text className={styles.imgName}>{rec.fileName || '报告'}</Text>
                            <Text className={styles.imgSize}>{formatSize(rec.fileSize)}</Text>
                          </View>
                        </View>
                      )
                    })}
                  </View>
                )}

                {/* Upload Zone */}
                <View
                  className={`${styles.uploadZone} ${isUploading ? styles.uploadZoneDisabled : ''}`}
                  style={{ borderLeftColor: cat.color }}
                  onClick={isUploading ? undefined : () => pickAndUpload(cat)}
                >
                  {isUploading ? (
                    <View className={styles.uploadZoneLoading}>
                      <SvgIcon name='upload' size={22} color={cat.color} />
                      <Text className={styles.uploadZoneTitle}>上传中…</Text>
                    </View>
                  ) : (
                    <>
                      <View
                        className={styles.uploadZoneLead}
                        style={{ background: `${cat.color}18`, borderColor: `${cat.color}40` }}
                      >
                        <SvgIcon name='plus' size={22} color={cat.color} />
                      </View>
                      <View className={styles.uploadZoneCopy}>
                        <Text className={styles.uploadZoneTitle}>添加文件</Text>
                        <Text className={styles.uploadZoneHint}>拍照或相册 · JPG / PNG，单文件 ≤20MB</Text>
                      </View>
                      <SvgIcon name='arrow' size={16} color='#8a9e9e' />
                    </>
                  )}
                </View>
              </View>
            </View>
          )
        })}

        <View className={styles.bottomSpacer} />
      </View>

      {/* Bottom Action Bar */}
      <View className={styles.bottomBar}>
        <View className={styles.bottomBtn} onClick={goHome}>
          <SvgIcon name='check' size={16} color='#fff' />
          <Text className={styles.bottomBtnText}>完成上传，返回首页</Text>
        </View>
      </View>

      {/* Preview Popup */}
      {showPreview && previewRecord && (
        <View className={styles.previewOverlay} onClick={closePreview}>
          <View className={styles.previewWrap} onClick={(e) => e.stopPropagation()}>
            <ScrollView scrollY className={styles.previewScroll}>
              <View className={styles.previewHead}>
                <Text className={styles.previewTitle}>
                  {previewRecord.fileName || '报告详情'}
                </Text>
                <View className={styles.previewCloseBtn} onClick={closePreview}>
                  <SvgIcon name='close' size={18} color='#999' />
                </View>
              </View>

              <View className={styles.previewImgArea}>
                {(previewRecord.originUrl || previewRecord.localUrl) ? (
                  <Image
                    className={styles.previewFullImg}
                    src={previewRecord.originUrl || previewRecord.localUrl}
                    mode='widthFix'
                    onClick={() => viewFullImage(previewRecord.originUrl || previewRecord.localUrl)}
                  />
                ) : (
                  <View className={styles.previewImgPlaceholder}>
                    <SvgIcon name='records' size={24} color='#c0c8c4' />
                  </View>
                )}
              </View>

              <View className={styles.previewInfoRow}>
                <Text className={styles.previewInfoLabel}>文件名</Text>
                <Text className={styles.previewInfoVal}>{previewRecord.fileName}</Text>
              </View>
              <View className={styles.previewInfoRow}>
                <Text className={styles.previewInfoLabel}>大小</Text>
                <Text className={styles.previewInfoVal}>{formatSize(previewRecord.fileSize)}</Text>
              </View>
              <View className={styles.previewInfoRow}>
                <Text className={styles.previewInfoLabel}>上传时间</Text>
                <Text className={styles.previewInfoVal}>{formatTime(previewRecord.createdAt)}</Text>
              </View>

              {/* AI Analysis Section */}
              {previewLoading ? (
                <View className={styles.aiSection}>
                  <Text className={styles.aiSectionTitle}>AI 分析结果</Text>
                  <View className={styles.aiLoading}>
                    <SvgIcon name='search' size={20} color='#2F80ED' />
                    <Text className={styles.aiLoadingText}>加载中...</Text>
                  </View>
                </View>
              ) : previewRecord.aiAnalysis ? (
                <View className={styles.aiSection}>
                  <Text className={styles.aiSectionTitle}>AI 分析结果</Text>

                  {previewRecord.aiAnalysis.status === 'pending' && (
                    <View className={styles.aiPendingCard}>
                      <SvgIcon name='search' size={22} color='#3B82F6' />
                      <Text className={styles.aiPendingText}>AI 正在分析中...</Text>
                      <View className={styles.aiPendingBarTrack}>
                        <View className={styles.aiPendingBarFill} />
                      </View>
                    </View>
                  )}

                  {previewRecord.aiAnalysis.status === 'completed' && (
                    <View className={styles.aiResult}>
                      {previewRecord.aiAnalysis.risk_level && (
                        <View className={styles.aiRisk}>
                          <Text className={styles.aiRiskLabel}>风险等级</Text>
                          <Text className={`${styles.aiRiskVal} ${getRiskStyleClass(previewRecord.aiAnalysis.risk_level)}`}>
                            {getRiskText(previewRecord.aiAnalysis.risk_level)}
                          </Text>
                        </View>
                      )}

                      {previewRecord.aiAnalysis.summary_text && (
                        <View>
                          <Text className={styles.aiSummaryLabel}>分析摘要</Text>
                          <Text className={styles.aiSummaryText}>{previewRecord.aiAnalysis.summary_text}</Text>
                        </View>
                      )}

                      {structuredResult?.impression && (
                        <View className={styles.aiImpressionWrap}>
                          <View className={styles.aiBlockLabel}>
                            <SvgIcon name='info' size={14} color='#3B82F6' />
                            <Text className={styles.aiBlockLabelText}>综合印象</Text>
                          </View>
                          <View className={styles.aiImpression}>
                            <Text className={styles.aiImpressionText}>{structuredResult.impression}</Text>
                          </View>
                        </View>
                      )}

                      {structuredResult?.findings && structuredResult.findings.length > 0 && (
                        <View className={styles.aiFindings}>
                          <View className={styles.aiBlockLabel}>
                            <SvgIcon name='search' size={14} color='#8B5CF6' />
                            <Text className={styles.aiBlockLabelText}>关键发现</Text>
                          </View>
                          <View className={styles.aiFindingsList}>
                            {structuredResult.findings.map((f: string, i: number) => (
                              <View key={i} className={styles.aiFindingItem}>
                                <View className={styles.aiFindingDot} />
                                <Text className={styles.aiFindingText}>{f}</Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      )}

                      {structuredResult?.items && structuredResult.items.length > 0 && (
                        <View className={styles.aiItemsSection}>
                          <View className={styles.aiBlockLabel}>
                            <SvgIcon name='notepad' size={14} color='#F59E0B' />
                            <Text className={styles.aiBlockLabelText}>检查指标</Text>
                            {abnormalCount > 0 && (
                              <Text className={styles.aiItemsAbnormalHint}>{abnormalCount} 项异常</Text>
                            )}
                          </View>
                          <View className={styles.aiItemsTable}>
                            {structuredResult.items.map((it: StructuredItem, i: number) => (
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
                                  <View className={`${styles.aiStatusDot} ${getStatusDotClass(it.status)}`} />
                                  <Text className={styles.aiItemStatusText}>{getItemStatusText(it.status)}</Text>
                                </View>
                              </View>
                            ))}
                          </View>
                        </View>
                      )}

                      {previewRecord.aiAnalysis.raw_output_text &&
                        !previewRecord.aiAnalysis.summary_text &&
                        !structuredResult && (
                        <View>
                          <Text className={styles.aiSummaryLabel}>分析详情</Text>
                          <Text className={styles.aiSummaryText}>{previewRecord.aiAnalysis.raw_output_text}</Text>
                        </View>
                      )}
                    </View>
                  )}

                  {previewRecord.aiAnalysis.status === 'failed' && (
                    <View className={styles.aiFailedCard}>
                      <View className={styles.aiFailedIcon}>
                        <SvgIcon name='warning' size={20} color='#EF4444' />
                      </View>
                      <Text className={styles.aiFailedText}>自动分析未成功，请重新上传</Text>
                    </View>
                  )}
                </View>
              ) : (
                <View className={`${styles.aiSection} ${styles.aiSectionEmpty}`}>
                  <View className={styles.aiEmptyPrompt}>
                    <View className={styles.aiEmptyIcon}>
                      <SvgIcon name='search' size={28} color='#94A3B8' />
                    </View>
                    <Text className={styles.aiEmptyText}>等待自动分析中...</Text>
                  </View>
                </View>
              )}

              <View className={styles.previewDeleteBar}>
                <View className={styles.previewDeleteBtn} onClick={() => onDeleteRecord(previewRecord)}>
                  <SvgIcon name='trash' size={15} color='#EF4444' />
                  <Text className={styles.previewDeleteText}>删除此报告</Text>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  )
}
