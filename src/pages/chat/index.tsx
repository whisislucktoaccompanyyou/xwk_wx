import { useState, useEffect, useRef, useMemo } from 'react'
import { View, Text, ScrollView, Input, Image, RichText } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { getApiBaseUrl } from '@/config/apiBase'
import { getPatientAgentHistory, resetPatientAgentContext, patientAgentChat } from '@/api/patient'
import { useUserStore } from '@/store/user'
import SvgIcon from '@/components/SvgIcon'
import styles from './index.module.scss'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface ImageRef {
  thumbUrl: string
  originUrl: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'divider'
  content: string
  thinking?: string
  thinkingCollapsed?: boolean
  images?: ImageRef[]
}

interface PendingImage {
  tempPath: string
  uploading: boolean
  uploadError: string
  streamUrl: string
  thumbUrl: string
}

interface StreamHandlers {
  onToken: (text: string) => void
  onThinking: (text: string) => void
  onSessionId: (id: string) => void
  onDone: () => void
  onError: (msg: string) => void
}

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

function rpx(size: number): React.CSSProperties {
  return {
    width: Taro.pxTransform(size),
    height: Taro.pxTransform(size),
    display: 'block',
  }
}

const AGENT_NAME = 'dialogue'
const MAX_IMAGES = 3
const FLUSH_MS = 60

function getToken(): string {
  return Taro.getStorageSync('token') || ''
}

const STAGE_QUESTIONS: Record<number, string[]> = {
  0: ['肺结节是什么？严重吗？', '线上视频咨询需要准备什么？', 'CT报告怎么看？', '咨询时应该问医生哪些问题？'],
  1: ['线下面诊需要带哪些资料？', '面诊前需要空腹吗？', '增强CT和普通CT有什么区别？', '面诊当天流程是怎样的？'],
  2: ['术前需要做哪些准备？', '手术前需要停哪些药？', '呼吸训练怎么做？', '术前饮食有什么注意事项？'],
  3: ['手术前一天需要注意什么？', '手术大概需要多长时间？', '微创手术和传统手术有什么区别？', '住院期间需要准备什么？'],
  4: ['术后伤口怎么护理？', '术后多久可以正常活动？', '术后饮食有什么禁忌？', '术后出现疼痛正常吗？'],
  5: ['放化疗的副作用有哪些？', '放化疗期间饮食注意什么？', '放化疗需要做几个疗程？', '放化疗期间可以运动吗？'],
  6: ['复查需要做哪些检查项目？', '复查前需要注意什么？', '术后多久可以恢复工作？', '日常生活中需要注意什么？'],
}

/* ------------------------------------------------------------------ */
/*  Helpers – text formatting                                          */
/* ------------------------------------------------------------------ */

function formatMessage(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br/>')
}

function normalizeRole(role: string): 'user' | 'assistant' {
  if (role === 'assistant' || role === 'ai' || role === 'bot') return 'assistant'
  return 'user'
}

function extractTextContent(content: unknown): string {
  if (!content) return ''
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    return content
      .map((p: unknown) => {
        if (typeof p === 'string') return p
        if (p && typeof p === 'object') {
          const o = p as Record<string, unknown>
          if (typeof o.text === 'string') return o.text
          if (typeof o.content === 'string') return o.content
        }
        return ''
      })
      .filter(Boolean)
      .join('\n')
      .trim()
  }
  if (typeof content === 'object' && content !== null) {
    const o = content as Record<string, unknown>
    if (typeof o.text === 'string') return o.text.trim()
    if (typeof o.content === 'string') return o.content.trim()
  }
  return ''
}

/* ------------------------------------------------------------------ */
/*  Helpers – history parsing (robust, mirrors original Vue project)    */
/* ------------------------------------------------------------------ */

function unwrapSource(raw: unknown): Record<string, unknown> {
  let src = (raw || {}) as Record<string, unknown>
  for (let i = 0; i < 3; i++) {
    if (!src || typeof src !== 'object') break
    if (src.data && typeof src.data === 'object') { src = src.data as Record<string, unknown>; continue }
    if (src.result && typeof src.result === 'object') { src = src.result as Record<string, unknown>; continue }
    if (src.payload && typeof src.payload === 'object') { src = src.payload as Record<string, unknown>; continue }
    break
  }
  return src || {}
}

function extractImageUrls(item: Record<string, unknown>): ImageRef[] {
  if (!item) return []
  const urls: ImageRef[] = []

  const cj = item.content_json as Record<string, unknown> | undefined
  const parts = (cj?.content as unknown[]) || (Array.isArray(item.content) ? item.content as unknown[] : null)
  if (Array.isArray(parts)) {
    for (const part of parts) {
      if (!part || typeof part !== 'object') continue
      const p = part as Record<string, unknown>
      if (p.type === 'image_url' && p.image_url) {
        if (typeof p.image_url === 'string') { urls.push({ thumbUrl: p.image_url, originUrl: p.image_url }); continue }
        const iu = p.image_url as Record<string, string>
        const thumb = iu.thumb_url || iu.url || ''
        const origin = iu.url || iu.thumb_url || ''
        if (thumb || origin) urls.push({ thumbUrl: thumb, originUrl: origin })
      }
    }
    if (urls.length) return urls
  }

  if (Array.isArray(item.images)) {
    for (const entry of item.images as unknown[]) {
      if (typeof entry === 'string' && entry.startsWith('http')) {
        urls.push({ thumbUrl: entry, originUrl: entry })
      } else if (entry && typeof entry === 'object') {
        const e = entry as Record<string, string>
        const thumb = e.thumb_url || e.thumbnail_access_url || e.thumb_access_url || e.access_url || e.url || ''
        const origin = e.url || e.access_url || e.file_access_url || thumb || ''
        if (thumb || origin) urls.push({ thumbUrl: thumb, originUrl: origin })
      }
    }
  }
  return urls
}

function parseHistoryMessages(data: unknown): ChatMessage[] {
  const source = unwrapSource(data)
  const rows = (
    (Array.isArray(source) ? source : null) ||
    source?.messages || source?.items || source?.history ||
    source?.records || source?.list || source?.dialogues || []
  ) as Record<string, unknown>[]

  const result: ChatMessage[] = []
  let seq = 0

  const push = (role: 'user' | 'assistant', text: string, images: ImageRef[] = []) => {
    if (!text && !images.length) return
    result.push({ id: `h-${seq++}`, role, content: text, images: images.length ? images : undefined })
  }

  for (const item of rows) {
    if (!item) continue
    if (item.role === 'system' || item.message_type === 'summary') continue

    const itemImages = extractImageUrls(item)
    const cj = item.content_json as Record<string, unknown> | undefined

    if (item.role || item.content || item.message || item.text || item.content_text || cj) {
      const raw = item.content || item.message || item.text || item.content_text || cj?.content || cj
      const text = extractTextContent(raw)
      if (!text && !itemImages.length) continue
      const role = normalizeRole(String(item.role || 'assistant'))
      const msg: ChatMessage = { id: `h-${seq++}`, role, content: text, images: itemImages.length ? itemImages : undefined }
      if (role === 'assistant' && cj?.reasoning_content) {
        msg.thinking = String(cj.reasoning_content)
        msg.thinkingCollapsed = true
      }
      result.push(msg)
      continue
    }

    const qField = item.question || item.user_question || item.ask || item.user_message
    if (qField) push('user', extractTextContent(qField), itemImages)
    const aField = item.answer || item.assistant_answer || item.reply || item.response || item.assistant_message
    if (aField) push('assistant', extractTextContent(aField))
  }

  if (!result.length) {
    push('user', extractTextContent(source?.question || source?.user_question || source?.ask), extractImageUrls(source))
    push('assistant', extractTextContent(source?.answer || source?.assistant_answer || source?.reply))
  }
  return result
}

function resolveSessionId(data: unknown): string {
  const s = unwrapSource(data)
  return String(s?.session_id || s?.sessionId || (s?.session as Record<string, unknown>)?.id || (s?.meta as Record<string, unknown>)?.session_id || '')
}

function resolveShowNewTopicHint(data: unknown): boolean {
  const s = unwrapSource(data)
  const raw = s?.show_new_topic_hint ?? (s?.meta as Record<string, unknown>)?.show_new_topic_hint
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') return raw === 1
  if (typeof raw === 'string') return raw.trim().toLowerCase() === 'true'
  return false
}

/* ------------------------------------------------------------------ */
/*  SSE streaming – WeChat uses wx.request + enableChunkedTransfer     */
/* ------------------------------------------------------------------ */

function startStreamChat(
  payload: Record<string, unknown>,
  handlers: StreamHandlers,
): () => void {
  const baseUrl = getApiBaseUrl()
  const token = getToken()
  const url = `${baseUrl}/patient/qa/chat/stream`
  let buffer = ''
  let aborted = false
  let finished = false

  function markDone() {
    if (aborted || finished) return
    finished = true
    handlers.onDone()
  }

  function parseLine(line: string) {
    const trimmed = line.trim()
    if (!trimmed || !trimmed.startsWith('data:')) return
    const raw = trimmed.slice(5).trim()
    if (!raw) return
    if (raw === '[DONE]') { markDone(); return }

    let evt: Record<string, unknown>
    try { evt = JSON.parse(raw) } catch {
      handlers.onToken(raw)
      return
    }

    if (evt.session_id) handlers.onSessionId(String(evt.session_id))

    const t = String(evt.type || evt.event || '').toLowerCase()
    if (t === 'error') { handlers.onError(String(evt.message || evt.error || 'stream error')); return }
    if (['done', 'complete', 'completed', 'finished', 'stream_finished'].includes(t)) { markDone(); return }

    // thinking
    if (t === 'thinking' && typeof evt.content === 'string') { handlers.onThinking(evt.content); return }

    // answer token – accept various field/type naming conventions
    const tokenText =
      (t === 'answer_token' || t === 'token' || t === 'text' || t === 'delta' || t === 'chunk' || t === 'message')
        ? (typeof evt.content === 'string' ? evt.content : typeof evt.text === 'string' ? evt.text : typeof evt.delta === 'string' ? evt.delta : null)
        : null

    if (tokenText !== null) { handlers.onToken(tokenText); return }

    // fallback: if evt has a content/text/delta field but unknown type, treat as token
    const fallbackText =
      typeof evt.content === 'string' ? evt.content
      : typeof evt.text === 'string' ? evt.text
      : typeof evt.delta === 'string' ? evt.delta
      : null
    if (fallbackText !== null && fallbackText !== '') handlers.onToken(fallbackText)
  }

  function processChunk(text: string) {
    if (aborted || finished) return
    buffer += text
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const ln of lines) parseLine(ln)
  }

  if (process.env.TARO_ENV === 'weapp') {
    type WxTask = { abort: () => void; onChunkReceived: (cb: (r: { data: ArrayBuffer }) => void) => void }
    // @ts-expect-error enableChunkedTransfer is WeChat-specific
    const task: WxTask = wx.request({
      url,
      method: 'POST',
      data: payload,
      enableChunkedTransfer: true,
      header: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      success() { if (buffer.trim()) parseLine(buffer); markDone() },
      fail(err: { errMsg: string }) { if (!aborted && !finished) { finished = true; handlers.onError(err.errMsg || '请求失败') } },
    })

    task.onChunkReceived((res: { data: ArrayBuffer }) => {
      try {
        const chunk = new TextDecoder('utf-8').decode(new Uint8Array(res.data))
        processChunk(chunk)
      } catch { /* decode error */ }
    })

    return () => { aborted = true; task.abort() }
  }

  // H5 – native fetch
  const ctrl = new AbortController()
  fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal: ctrl.signal,
  })
    .then(async (resp) => {
      if (!resp.ok || !resp.body) { handlers.onError(`HTTP ${resp.status}`); return }
      const reader = resp.body.getReader()
      const dec = new TextDecoder()
      for (;;) {
        const { done, value } = await reader.read()
        if (done || aborted) break
        processChunk(dec.decode(value, { stream: true }))
      }
      if (buffer.trim()) parseLine(buffer)
      markDone()
    })
    .catch((e: Error) => { if (!aborted && !finished) { finished = true; handlers.onError(e?.message || '请求失败') } })

  return () => { aborted = true; ctrl.abort() }
}

/* ------------------------------------------------------------------ */
/*  Image upload via Taro.uploadFile                                   */
/* ------------------------------------------------------------------ */

async function uploadChatImages(
  paths: string[],
  sessionId: string,
  patientId: number | null,
): Promise<{ thumbUrl: string; streamUrl: string }[]> {
  const base = getApiBaseUrl()
  const token = getToken()
  const results: { thumbUrl: string; streamUrl: string }[] = []

  for (const filePath of paths) {
    const formData: Record<string, string> = {}
    if (sessionId) formData.session_id = sessionId
    if (patientId) formData.patient_id = String(patientId)

    try {
      const res = await Taro.uploadFile({
        url: `${base}/patient/qa/images/upload`,
        filePath,
        name: 'files',
        header: token ? { Authorization: `Bearer ${token}` } : {},
        formData,
      })

      if (res.statusCode === 200) {
        const body = JSON.parse(res.data) as Record<string, unknown>
        const src = unwrapSource(body)
        const items = (src?.items || src?.files || []) as Record<string, string>[]
        for (const it of items) {
          results.push({
            thumbUrl: it.thumb_access_url || it.access_url || it.thumb_url || it.url || '',
            streamUrl: it.access_url || it.url || it.thumb_access_url || it.thumb_url || '',
          })
        }
      }
    } catch { /* upload error – skip */ }
  }
  return results
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function ChatPage() {
  const { userInfo } = useUserStore()

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([])
  const [scrollIntoId, setScrollIntoId] = useState('')

  const sessionIdRef = useRef('')
  const messagesRef = useRef<ChatMessage[]>([])
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scrollToggle = useRef(false)
  const abortStreamRef = useRef<(() => void) | null>(null)
  const initRef = useRef(false)

  const stage = userInfo?.currentStage ?? 0
  const quickQuestions = useMemo(() => STAGE_QUESTIONS[stage] || STAGE_QUESTIONS[0], [stage])
  const canSend = !isLoading && (!!inputText.trim() || pendingImages.length > 0)

  /* ---------- scroll ---------- */

  function scrollToBottom() {
    scrollToggle.current = !scrollToggle.current
    setScrollIntoId(scrollToggle.current ? 'anchor-a' : 'anchor-b')
  }

  function syncMessages() { setMessages([...messagesRef.current]) }

  function scheduleFlush() {
    // immediately update the message content so streaming is visible
    syncMessages()
    // throttle scrollToBottom to avoid excessive scroll calls
    if (flushTimer.current) return
    flushTimer.current = setTimeout(() => {
      flushTimer.current = null
      scrollToBottom()
    }, FLUSH_MS)
  }

  /* ---------- history ---------- */

  useEffect(() => {
    if (initRef.current) return
    initRef.current = true
    loadHistory()
  }, [])

  async function loadHistory() {
    const pid = Number(userInfo?.patientProfileId)
    if (!Number.isFinite(pid) || pid < 1) return
    try {
      const resp = await getPatientAgentHistory({
        patient_id: pid,
        agent_name: AGENT_NAME,
        include_compacted: false,
        limit: 100,
      })
      const sid = resolveSessionId(resp)
      if (sid) sessionIdRef.current = sid

      const history = parseHistoryMessages(resp)
      if (history.length) {
        if (resolveShowNewTopicHint(resp)) {
          history.push({ id: `div-${Date.now()}`, role: 'divider', content: '以上为历史对话' })
          resetPatientAgentContext({ session_id: sid || undefined, agent_name: AGENT_NAME })
            .then(() => { sessionIdRef.current = '' })
            .catch(() => {})
        }
        messagesRef.current = history
        syncMessages()
        setTimeout(scrollToBottom, 100)
      } else if (resolveShowNewTopicHint(resp)) {
        resetPatientAgentContext({ session_id: sid || undefined, agent_name: AGENT_NAME })
          .then(() => { sessionIdRef.current = '' })
          .catch(() => {})
      }
    } catch { /* ignore */ }
  }

  /* ---------- new topic ---------- */

  async function startNewTopic() {
    if (isLoading) return
    try {
      await resetPatientAgentContext({ session_id: sessionIdRef.current || undefined, agent_name: AGENT_NAME })
      sessionIdRef.current = ''
      messagesRef.current = []
      syncMessages()
      Taro.showToast({ title: '已开启新话题', icon: 'none' })
    } catch {
      Taro.showToast({ title: '操作失败，请稍后重试', icon: 'none' })
    }
  }

  /* ---------- send ---------- */

  async function sendMessage(overrideText?: string) {
    const text = (overrideText ?? inputText).trim()
    const images = [...pendingImages]
    if ((!text && !images.length) || isLoading) return

    const pid = Number(userInfo?.patientProfileId)
    if (!Number.isFinite(pid) || pid < 1) {
      Taro.showToast({ title: '请先完善档案', icon: 'none' })
      return
    }

    // user message
    const displayImages: ImageRef[] = images.map(i => ({ thumbUrl: i.tempPath, originUrl: i.tempPath }))
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      images: displayImages.length ? displayImages : undefined,
    }
    messagesRef.current = [...messagesRef.current, userMsg]
    syncMessages()
    setInputText('')
    setPendingImages([])
    setIsLoading(true)
    scrollToBottom()

    // upload images first
    let streamUrls: string[] = []
    if (images.length) {
      const uploaded = await uploadChatImages(
        images.map(i => i.tempPath),
        sessionIdRef.current,
        pid,
      )
      streamUrls = uploaded.map(u => u.streamUrl).filter(Boolean)
      if (streamUrls.length < images.length) {
        Taro.showToast({ title: '部分图片上传失败', icon: 'none' })
      }
    }

    // ai placeholder
    const aiMsg: ChatMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content: '',
      thinking: '',
      thinkingCollapsed: false,
    }
    messagesRef.current = [...messagesRef.current, aiMsg]
    const aiIdx = messagesRef.current.length - 1

    const payload: Record<string, unknown> = {
      agent_name: AGENT_NAME,
      session_id: sessionIdRef.current || undefined,
      patient_id: pid,
      question: text,
      new_topic: false,
      auto_new_topic_intent: true,
      context_window_messages: 20,
      thinking_enabled: false,
      images: streamUrls.map(u => ({ url: u })),
    }

    let hasAnswer = false

    async function fallbackRegularChat() {
      try {
        const res = await patientAgentChat({
          agent_name: AGENT_NAME,
          patient_id: pid,
          question: text,
          message: text,
          session_id: sessionIdRef.current || undefined,
        }) as Record<string, unknown>
        const inner = (res?.data ?? res) as Record<string, unknown>
        const reply = String(inner?.reply || inner?.content || inner?.answer || '已收到，请稍后再试。')
        if (inner?.session_id) sessionIdRef.current = String(inner.session_id)
        const msgs = messagesRef.current
        if (msgs[aiIdx]) msgs[aiIdx].content = reply
      } catch {
        const msgs = messagesRef.current
        if (msgs[aiIdx]) msgs[aiIdx].content = '抱歉，网络出现问题，请稍后再试。'
      } finally {
        if (flushTimer.current) { clearTimeout(flushTimer.current); flushTimer.current = null }
        setIsLoading(false)
        syncMessages()
        scrollToBottom()
      }
    }

    const abort = startStreamChat(payload, {
      onToken(tk) {
        if (!hasAnswer) hasAnswer = true
        const msgs = messagesRef.current
        if (msgs[aiIdx]) msgs[aiIdx].content += tk
        scheduleFlush()
      },
      onThinking(tk) {
        const msgs = messagesRef.current
        if (msgs[aiIdx]) msgs[aiIdx].thinking = (msgs[aiIdx].thinking || '') + tk
        scheduleFlush()
      },
      onSessionId(sid) { sessionIdRef.current = sid },
      onDone() {
        const msgs = messagesRef.current
        if (msgs[aiIdx]?.thinking) msgs[aiIdx].thinkingCollapsed = true
        if (flushTimer.current) { clearTimeout(flushTimer.current); flushTimer.current = null }
        setIsLoading(false)
        syncMessages()
        scrollToBottom()
      },
      onError(errMsg) {
        const msgs = messagesRef.current
        if (!hasAnswer && msgs[aiIdx] && !msgs[aiIdx].content) {
          fallbackRegularChat()
          return
        }
        if (msgs[aiIdx]) msgs[aiIdx].content = msgs[aiIdx].content || '抱歉，网络出现问题，请稍后再试。'
        if (flushTimer.current) { clearTimeout(flushTimer.current); flushTimer.current = null }
        setIsLoading(false)
        syncMessages()
        scrollToBottom()
        Taro.showToast({ title: errMsg || '请求失败', icon: 'none' })
      },
    })

    abortStreamRef.current = abort
  }

  /* ---------- thinking toggle ---------- */

  function toggleThinking(idx: number) {
    const msgs = [...messagesRef.current]
    const msg = msgs[idx]
    if (!msg?.thinking) return
    msgs[idx] = { ...msg, thinkingCollapsed: !msg.thinkingCollapsed }
    messagesRef.current = msgs
    syncMessages()
  }

  /* ---------- images ---------- */

  function chooseImage() {
    if (isLoading) return
    const remaining = MAX_IMAGES - pendingImages.length
    if (remaining <= 0) {
      Taro.showToast({ title: `最多上传${MAX_IMAGES}张图片`, icon: 'none' })
      return
    }
    Taro.chooseImage({
      count: remaining,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success(res) {
        const added: PendingImage[] = res.tempFilePaths.map(p => ({
          tempPath: p,
          uploading: false,
          uploadError: '',
          streamUrl: '',
          thumbUrl: p,
        }))
        setPendingImages(prev => [...prev, ...added])
      },
    })
  }

  function removePendingImage(idx: number) {
    setPendingImages(prev => prev.filter((_, i) => i !== idx))
  }

  /* ---------- quick question ---------- */

  function handleQuickQuestion(q: string) {
    sendMessage(q)
  }

  /* ---------- render ---------- */

  return (
    <View className={styles.page}>
      {/* ===== Top bar ===== */}
      <View className={styles.topbar}>
        <View className={styles.topbarMain}>
          <View className={styles.brand}>
            <View className={styles.brandMark}>
              <SvgIcon name="headset" size={40} color="#fff" className={styles.iconCenter} style={rpx(40)} />
            </View>
            <View className={styles.titleGroup}>
              <Text className={styles.chatTitle}>子安助手</Text>
              <View className={styles.subline}>
                <View className={styles.statusDot} />
                <Text className={styles.statusText}>在线</Text>
              </View>
            </View>
          </View>
          <View
            className={`${styles.newTopicBtn} ${isLoading ? styles.disabled : ''}`}
            onClick={startNewTopic}
          >
            <SvgIcon name="plus" size={24} color="#f08c00" style={rpx(24)} />
            <Text className={styles.newTopicLabel}>新话题</Text>
          </View>
        </View>
      </View>

      {/* ===== Chat body ===== */}
      <ScrollView
        scrollY
        className={styles.chatBody}
        scrollIntoView={scrollIntoId}
        scrollWithAnimation
      >
        {messages.length === 0 ? (
          <View className={styles.welcome}>
            <View className={styles.welcomeAvatar}>
              <SvgIcon name="chatBot" size={64} color="#fff" className={styles.iconCenter} style={rpx(64)} />
            </View>
            <Text className={styles.welcomeTitle}>你好，我是子安助手</Text>
            <Text className={styles.welcomeDesc}>
              AI 智能助手，可以为您解答术前准备、康复锻炼、检查报告等相关问题。
            </Text>
            <View className={styles.quickQuestions}>
              {quickQuestions.map((q, i) => (
                <View key={`qq-${i}`} className={styles.quickQ} onClick={() => handleQuickQuestion(q)}>
                  <View className={styles.quickQIcon}>
                    <SvgIcon name="questionCircle" size={36} color="#f08c00" className={styles.iconCenter} style={rpx(36)} />
                  </View>
                  <Text className={styles.quickQText}>{q}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View className={styles.msgList}>
            {messages.map((msg, idx) => {
              if (msg.role === 'divider') {
                return (
                  <View key={msg.id} className={styles.divider}>
                    <View className={styles.dividerLine} />
                    <Text className={styles.dividerText}>{msg.content}</Text>
                    <View className={styles.dividerLine} />
                  </View>
                )
              }

              const isUser = msg.role === 'user'
              const isHidden = msg.role === 'assistant' && !msg.content && !msg.thinking && isLoading && idx === messages.length - 1

              if (isHidden) return null

              return (
                <View key={msg.id} className={`${styles.msgRow} ${isUser ? styles.msgRowUser : styles.msgRowAi}`}>
                  {!isUser && (
                    <View className={styles.avatarAi}>
                      <SvgIcon name="chatBot" size={36} color="#fff" className={styles.iconCenter} style={rpx(36)} />
                    </View>
                  )}
                  <View className={`${styles.bubble} ${isUser ? styles.bubbleUser : styles.bubbleAi}`}>
                    {msg.images && msg.images.length > 0 && (
                      <View className={styles.msgImages}>
                        {msg.images.map((img, ii) => (
                          <Image
                            key={`img-${ii}`}
                            src={img.thumbUrl}
                            className={styles.msgImg}
                            mode="aspectFill"
                            onClick={() =>
                              Taro.previewImage({
                                current: img.originUrl,
                                urls: msg.images!.map(i => i.originUrl),
                              })
                            }
                          />
                        ))}
                      </View>
                    )}
                    {!isUser && msg.thinking && (
                      <View className={styles.thinking}>
                        <View className={styles.thinkingHeader} onClick={() => toggleThinking(idx)}>
                          <Text className={styles.thinkingTitle}>思考过程</Text>
                          <Text className={styles.thinkingToggle}>
                            {msg.thinkingCollapsed ? '展开' : '收起'}
                          </Text>
                        </View>
                        {!msg.thinkingCollapsed && (
                          <RichText nodes={formatMessage(msg.thinking)} className={styles.thinkingBody} />
                        )}
                      </View>
                    )}
                    {msg.content ? (
                      isUser
                        ? <Text className={styles.msgText}>{msg.content}</Text>
                        : <RichText nodes={formatMessage(msg.content)} className={styles.msgRich} />
                    ) : null}
                  </View>
                  {isUser && (
                    <View className={styles.avatarUser}>
                      <SvgIcon name="user" size={36} color="#fff" className={styles.iconCenter} style={rpx(36)} />
                    </View>
                  )}
                </View>
              )
            })}

            {isLoading && (() => {
              const last = messages[messages.length - 1]
              const waitingFirstToken = !last || last.role !== 'assistant' || (!last.content && !last.thinking)
              if (!waitingFirstToken) return null
              return (
                <View className={`${styles.msgRow} ${styles.msgRowAi}`}>
                  <View className={styles.avatarAi}>
                    <SvgIcon name="chatBot" size={36} color="#fff" className={styles.iconCenter} style={rpx(36)} />
                  </View>
                  <View className={`${styles.bubble} ${styles.bubbleAi} ${styles.bubbleLoading}`}>
                    <View className={styles.typingDots}>
                      <View className={`${styles.dot} ${styles.dot1}`} />
                      <View className={`${styles.dot} ${styles.dot2}`} />
                      <View className={`${styles.dot} ${styles.dot3}`} />
                    </View>
                  </View>
                </View>
              )
            })()}
          </View>
        )}
        <View id="anchor-a" />
        <View id="anchor-b" />
      </ScrollView>

      {/* ===== Input bar ===== */}
      <View className={styles.inputBar}>
        {pendingImages.length > 0 && (
          <View className={styles.previewBar}>
            {pendingImages.map((img, i) => (
              <View key={`pi-${i}`} className={styles.previewItem}>
                <Image src={img.tempPath} className={styles.previewThumb} mode="aspectFill" />
                {img.uploading && <Text className={styles.uploadMask}>上传中</Text>}
                {img.uploadError && !img.uploading && <Text className={styles.failMask}>失败</Text>}
                <View className={styles.previewDel} onClick={() => removePendingImage(i)}>
                  <SvgIcon name="close" size={28} color="#fff" className={styles.iconCenter} style={rpx(28)} />
                </View>
              </View>
            ))}
          </View>
        )}
        <View className={styles.inputWrap}>
          <View
            className={`${styles.photoBtn} ${isLoading ? styles.photoBtnOff : ''}`}
            onClick={chooseImage}
          >
            <SvgIcon name="photo" size={36} color="#fff" className={styles.iconCenter} style={rpx(36)} />
          </View>
          <Input
            className={styles.chatInput}
            value={inputText}
            placeholder="请输入您的问题..."
            confirmType="send"
            onConfirm={() => sendMessage()}
            onInput={e => setInputText(e.detail.value)}
            disabled={isLoading}
          />
          <View
            className={`${styles.sendBtn} ${!canSend ? styles.sendBtnOff : ''}`}
            onClick={() => sendMessage()}
          >
            <SvgIcon name="send" size={36} color="#fff" className={styles.iconCenter} style={rpx(36)} />
          </View>
        </View>
        <View className={styles.inputTipWrap}>
          <Text className={styles.inputTipText}>AI 回答仅供参考，具体诊疗请遵医嘱</Text>
        </View>
      </View>
    </View>
  )
}
