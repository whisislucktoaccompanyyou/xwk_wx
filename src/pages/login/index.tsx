import { useState, useCallback, useEffect, useRef } from 'react'
import { View, Text, Input, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { Phone, ShieldCheck } from '@nutui/icons-react-taro'
import { useUserStore } from '@/store/user'
import { navigateTo } from '@/utils/navigate'
import logoImg from '@/assets/logo.png'
import styles from './index.module.scss'

export default function LoginPage() {
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [loading, setLoading] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const wasLoggedInOnMount = useRef(!!useUserStore.getState().isLoggedIn)
  const { login } = useUserStore()
  const isLoggedIn = useUserStore(s => s.isLoggedIn)

  useEffect(() => {
    if (isLoggedIn && wasLoggedInOnMount.current) {
      Taro.switchTab({ url: '/pages/home/index' })
    }
  }, [isLoggedIn])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  const sendCode = useCallback(() => {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      Taro.showToast({ title: '请先输入正确的手机号', icon: 'none' })
      return
    }
    if (countdown > 0) return
    if (timerRef.current) clearInterval(timerRef.current)
    setCountdown(60)
    timerRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current)
          timerRef.current = null
          return 0
        }
        return prev - 1
      })
    }, 1000)
    Taro.showToast({ title: '验证码已发送', icon: 'none' })
  }, [phone, countdown])

  const handleLogin = useCallback(async () => {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      Taro.showToast({ title: '请先输入正确的手机号', icon: 'none' })
      return
    }
    if (!/^\d{6}$/.test(code)) {
      Taro.showToast({ title: '验证码为6位数字', icon: 'none' })
      return
    }
    setLoading(true)
    try {
      const result = await login(phone, code)
      Taro.showToast({ title: '登录成功', icon: 'success' })
      if (result.hasProfile) {
        Taro.switchTab({ url: '/pages/home/index' })
      } else {
        Taro.redirectTo({ url: '/pages/health-profile/index' })
      }
    } catch (e: unknown) {
      const err = e as { statusCode?: number; data?: { detail?: string }; message?: string }
      const status = err?.statusCode
      const detail = err?.data?.detail
      if (status === 404 || status === 500) {
        Taro.showToast({ title: '该手机号尚未注册，请先注册', icon: 'none' })
      } else if (typeof detail === 'string') {
        Taro.showToast({ title: detail, icon: 'none' })
      } else {
        Taro.showToast({ title: '登录失败，请检查手机号和验证码', icon: 'none' })
      }
    } finally {
      setLoading(false)
    }
  }, [phone, code, login])

  if (isLoggedIn) return <View />

  return (
    <View className={styles.page}>
      <View className={styles.bgGradient} />
      <View className={`${styles.deco} ${styles.deco1}`} />
      <View className={`${styles.deco} ${styles.deco2}`} />
      <View className={`${styles.deco} ${styles.deco3}`} />

      <View className={styles.body}>
        <View className={styles.logoArea}>
          <Text className={styles.brandName}>子安随访</Text>
          <View className={styles.hospitalRow}>
            <Image className={styles.logoImg} src={logoImg} mode='aspectFit' />
            <View className={styles.divider} />
            <Text className={styles.dept}>胸外科</Text>
          </View>
          <Text className={styles.subtitle}>肺结节患者服务平台</Text>
        </View>

        <View className={styles.formCard}>
          <Text className={styles.formTitle}>欢迎登录</Text>
          <Text className={styles.formDesc}>请使用手机号和验证码登录</Text>

          <View className={styles.fieldGroup}>
            <View className={styles.fieldItem}>
              <View className={styles.fieldIcon}>
                <Phone size={18} color='#7aae9e' />
              </View>
              <Input
                className={styles.fieldInput}
                type='number'
                maxlength={11}
                placeholder='请输入手机号'
                placeholderClass={styles.ph}
                value={phone}
                onInput={e => setPhone(e.detail.value)}
              />
            </View>
            <View className={styles.fieldDivider} />
            <View className={styles.fieldItem}>
              <View className={`${styles.fieldIcon} ${styles.fieldIconAccent}`}>
                <ShieldCheck size={18} color='#d98a4c' />
              </View>
              <Input
                className={styles.fieldInput}
                type='number'
                maxlength={6}
                placeholder='请输入6位验证码'
                placeholderClass={styles.ph}
                value={code}
                onInput={e => setCode(e.detail.value)}
              />
              <View
                className={`${styles.smsBtn} ${countdown > 0 ? styles.smsBtnDis : ''}`}
                onClick={sendCode}
              >
                <Text className={styles.smsBtnText}>
                  {countdown > 0 ? `${countdown}s` : '获取验证码'}
                </Text>
              </View>
            </View>
          </View>

          <View
            className={`${styles.submitBtn} ${loading ? styles.submitBtnLoad : ''}`}
            onClick={handleLogin}
          >
            <Text className={styles.submitBtnText}>{loading ? '登录中…' : '登 录'}</Text>
          </View>

          <View className={styles.formFooter}>
            <Text className={styles.formFooterText}>没有账号？</Text>
            <Text className={styles.formFooterLink} onClick={() => navigateTo('/pages/register/index')}>
              立即注册
            </Text>
          </View>
        </View>
      </View>
    </View>
  )
}
