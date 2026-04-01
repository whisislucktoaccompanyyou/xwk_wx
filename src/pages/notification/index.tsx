import { useState, useCallback, useEffect, useRef } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { usePullDownRefresh, useReachBottom, useDidShow, useDidHide } from '@tarojs/taro'
import {
  listMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  normalizeNotification,
  normalizeNotificationPage,
  parseUnreadCount,
  parseMarkAllReadOut,
  getUnreadNotificationCount,
  senderStaffTypeLabel,
} from '@/api/notification'
import type { Notification } from '@/types'
import SvgIcon from '@/components/SvgIcon'
import { navigateTo, navigateBack } from '@/utils/navigate'
import { showToast } from '@/store/toast'
import styles from './index.module.scss'

type ReadFilter = 'all' | 'unread' | 'read'

const READ_TABS: { value: ReadFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'unread', label: '未读' },
  { value: 'read', label: '已读' },
]

const PAGE_SIZE = 20
const POLL_INTERVAL_MS = 12000

function getReadParam(filter: ReadFilter): { is_read?: boolean } {
  if (filter === 'unread') return { is_read: false }
  if (filter === 'read') return { is_read: true }
  return {}
}

function senderCardLabel(item: Notification): string {
  const v = senderStaffTypeLabel(item.sender_staff_type)
  return v !== '无' ? v : '系统'
}

function formatDisplayTime(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (sameDay) return `${hh}:${mm}`
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`
}

function tryNavigateFromNotification(n: Notification): void {
  const id = n.related_id
  if (!id || id < 1) return
  const t = String(n.related_type || '').toLowerCase()
  if (t === 'video_session') {
    navigateTo(`/pages/video-session/detail?id=${id}`)
  } else if (t.includes('appointment') || t.includes('consult')) {
    navigateTo(`/pages/appointment/detail?id=${id}`)
  }
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'data' in err) {
    const data = (err as { data: unknown }).data
    if (data && typeof data === 'object' && 'detail' in data) {
      const detail = (data as { detail: unknown }).detail
      if (typeof detail === 'string') return detail
    }
  }
  return fallback
}

export default function NotificationPage() {
  const [readFilter, setReadFilter] = useState<ReadFilter>('all')
  const [msgList, setMsgList] = useState<Notification[]>([])
  const [loading, setLoading] = useState(false)
  const [finished, setFinished] = useState(false)
  const [unreadTotal, setUnreadTotal] = useState(0)
  const [inboxTotalCount, setInboxTotalCount] = useState(0)
  const [inboxSummaryReady, setInboxSummaryReady] = useState(false)
  const [markAllLoading, setMarkAllLoading] = useState(false)

  const pageRef = useRef(1)
  const refreshLockRef = useRef(false)
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const visibleRef = useRef(true)
  const readFilterRef = useRef<ReadFilter>('all')
  const msgListRef = useRef<Notification[]>([])

  readFilterRef.current = readFilter
  msgListRef.current = msgList

  const fetchUnreadBadge = useCallback(async () => {
    try {
      const data = await getUnreadNotificationCount()
      setUnreadTotal(parseUnreadCount(data))
    } catch {
      setUnreadTotal(0)
    }
  }, [])

  const fetchInboxTotalCount = useCallback(async () => {
    try {
      const raw = await listMyNotifications({ page: 1, page_size: 1 })
      const { total } = normalizeNotificationPage(raw)
      setInboxTotalCount(Number.isFinite(total) && total >= 0 ? total : 0)
    } catch {
      setInboxTotalCount(0)
    } finally {
      setInboxSummaryReady(true)
    }
  }, [])

  const loadPage = useCallback(async (filter: ReadFilter, append: boolean) => {
    const params = {
      page: pageRef.current,
      page_size: PAGE_SIZE,
      ...getReadParam(filter),
    }
    const raw = await listMyNotifications(params)
    const { items } = normalizeNotificationPage(raw)

    if (append) {
      setMsgList(prev => {
        const seen = new Set(prev.map(x => x.id))
        const additions = items.filter(it => !seen.has(it.id))
        return additions.length > 0 ? [...prev, ...additions] : prev
      })
    } else {
      setMsgList(items)
    }

    if (items.length === 0 || items.length < PAGE_SIZE) {
      setFinished(true)
    } else {
      pageRef.current += 1
    }
  }, [])

  useEffect(() => {
    setMsgList([])
    pageRef.current = 1
    setFinished(false)
    setLoading(true)
    loadPage(readFilter, false)
      .catch(() => Taro.showToast({ title: '加载失败', icon: 'none' }))
      .finally(() => setLoading(false))
  }, [readFilter, loadPage])

  useEffect(() => {
    fetchUnreadBadge()
    fetchInboxTotalCount()
  }, [fetchUnreadBadge, fetchInboxTotalCount])

  useReachBottom(() => {
    if (loading || finished || refreshLockRef.current) return
    setLoading(true)
    loadPage(readFilterRef.current, true)
      .catch(() => Taro.showToast({ title: '加载失败', icon: 'none' }))
      .finally(() => setLoading(false))
  })

  usePullDownRefresh(async () => {
    pageRef.current = 1
    setFinished(false)
    refreshLockRef.current = true
    try {
      await Promise.all([fetchUnreadBadge(), fetchInboxTotalCount()])
      await loadPage(readFilterRef.current, false)
    } catch {
      Taro.showToast({ title: '刷新失败', icon: 'none' })
    } finally {
      refreshLockRef.current = false
      Taro.stopPullDownRefresh()
    }
  })

  useEffect(() => {
    const poll = async () => {
      if (refreshLockRef.current || !visibleRef.current) return
      try {
        const params = {
          page: 1,
          page_size: PAGE_SIZE,
          ...getReadParam(readFilterRef.current),
        }
        const raw = await listMyNotifications(params)
        const { items } = normalizeNotificationPage(raw)
        const currentIds = new Set(msgListRef.current.map(x => x.id))
        const fresh = items.filter(x => !currentIds.has(x.id))
        if (fresh.length > 0) {
          setMsgList(prev => [...fresh, ...prev])
          const latest = fresh[0]
          showToast({
            title: latest.title,
            message: latest.content ?? undefined,
            senderLabel: senderStaffTypeLabel(latest.sender_staff_type) !== '无'
              ? senderStaffTypeLabel(latest.sender_staff_type)
              : '系统',
            duration: 5000,
          })
        }
        await fetchUnreadBadge()
        await fetchInboxTotalCount()
      } catch { /* polling failure is silent */ }
    }
    pollTimerRef.current = setInterval(poll, POLL_INTERVAL_MS)
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [fetchUnreadBadge, fetchInboxTotalCount])

  useDidShow(() => {
    visibleRef.current = true
    fetchUnreadBadge()
  })

  useDidHide(() => {
    visibleRef.current = false
  })

  const onTapItem = useCallback(async (item: Notification) => {
    if (!item.is_read) {
      try {
        const out = await markNotificationRead(item.id)
        const next = normalizeNotification(out)
        if (next) {
          setMsgList(prev => prev.map(x => (x.id === item.id ? next : x)))
        } else {
          setMsgList(prev => prev.map(x => (x.id === item.id ? { ...x, is_read: true } : x)))
        }
        await fetchUnreadBadge()
      } catch (err: unknown) {
        Taro.showToast({ title: getApiErrorMessage(err, '标记已读失败'), icon: 'none' })
      }
    }
    tryNavigateFromNotification(item)
  }, [fetchUnreadBadge])

  const onMarkAllRead = useCallback(async () => {
    setMarkAllLoading(true)
    try {
      const out = await markAllNotificationsRead()
      await Promise.all([fetchUnreadBadge(), fetchInboxTotalCount()])
      const n = parseMarkAllReadOut(out)
      Taro.showToast({
        title: n != null ? `已标记 ${n} 条已读` : '已全部标记已读',
        icon: 'success',
      })
      if (readFilterRef.current === 'unread') {
        setReadFilter('all')
      } else {
        pageRef.current = 1
        setFinished(false)
        setLoading(true)
        try {
          await loadPage(readFilterRef.current, false)
        } finally {
          setLoading(false)
        }
      }
    } catch (err: unknown) {
      Taro.showToast({ title: getApiErrorMessage(err, '操作失败'), icon: 'none' })
    } finally {
      setMarkAllLoading(false)
    }
  }, [fetchUnreadBadge, fetchInboxTotalCount, loadPage])

  const heroMetaText = !inboxSummaryReady
    ? '加载中…'
    : inboxTotalCount === 0
      ? '暂无消息'
      : unreadTotal > 0
        ? `${unreadTotal} 条未读`
        : '已全部阅读'

  const heroMetaClass = (!inboxSummaryReady || inboxTotalCount === 0)
    ? styles.heroMetaQuiet
    : unreadTotal > 0
      ? styles.heroMetaUnread
      : styles.heroMetaClear

  return (
    <View className={styles.page}>
      <View className={styles.bg} />

      <View className={styles.safeTop} />
      <View className={styles.navBar}>
        <View className={styles.navBackBtn} onClick={navigateBack}>
          <View className={styles.navArrow} />
          <Text className={styles.navBackText}>返回</Text>
        </View>
        <Text className={styles.navTitle}>消息中心</Text>
        <View className={styles.navRight} />
      </View>

      <View className={styles.hero}>
        <View className={styles.heroContent}>
          <Text className={styles.heroKicker}>随访提醒与系统通知</Text>
          <Text className={styles.heroTitle}>收件箱</Text>
          <Text className={heroMetaClass}>{heroMetaText}</Text>
        </View>
        {unreadTotal > 0 && (
          <View
            className={`${styles.markAllBtn} ${markAllLoading ? styles.markAllDisabled : ''}`}
            onClick={markAllLoading ? undefined : onMarkAllRead}
          >
            <Text className={styles.markAllText}>
              {markAllLoading ? '处理中…' : '全部已读'}
            </Text>
          </View>
        )}
      </View>

      <View className={styles.tabsWrap}>
        <View className={styles.tabs}>
          {READ_TABS.map(t => (
            <View
              key={t.value}
              className={`${styles.tab} ${readFilter === t.value ? styles.tabActive : ''}`}
              onClick={() => setReadFilter(t.value)}
            >
              <Text className={`${styles.tabLabel} ${readFilter === t.value ? styles.tabLabelActive : ''}`}>
                {t.label}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View className={styles.list}>
        {msgList.map(item => (
          <View
            key={item.id}
            className={`${styles.card} ${!item.is_read ? styles.cardUnread : ''}`}
            onClick={() => onTapItem(item)}
          >
            <View className={styles.cardGlow} />
            <View className={styles.iconBox}>
              {!item.is_read && <View className={styles.unreadDot} />}
              <SvgIcon name="bell" size={20} color="#7aae9e" />
            </View>
            <View className={styles.cardBody}>
              <View className={styles.titleRow}>
                <View className={styles.titleLead}>
                  <Text className={styles.cardTitle}>{item.title}</Text>
                  <Text className={styles.senderPill}>{senderCardLabel(item)}</Text>
                </View>
                <Text className={styles.cardTime}>{formatDisplayTime(item.display_time)}</Text>
              </View>
              <Text className={styles.cardPreview}>{item.content ?? '（无正文）'}</Text>
            </View>
          </View>
        ))}

        {!loading && msgList.length === 0 && (
          <View className={styles.empty}>
            <View className={styles.emptyIconWrap}>
              <SvgIcon name="bell" size={36} color="#7aae9e" />
            </View>
            <Text className={styles.emptyTitle}>暂无消息</Text>
            <Text className={styles.emptyDesc}>通知列表由服务端推送，将显示在此</Text>
          </View>
        )}

        {loading && (
          <View className={styles.loadingWrap}>
            <Text className={styles.loadingText}>加载中…</Text>
          </View>
        )}

        {finished && msgList.length > 0 && (
          <View className={styles.finishedWrap}>
            <Text className={styles.finishedText}>没有更多了</Text>
          </View>
        )}
      </View>
    </View>
  )
}
