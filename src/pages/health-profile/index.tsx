import { useState, useCallback, useEffect } from 'react'
import { View, Text, Input, Textarea, Picker } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useUserStore } from '@/store/user'
import type { HealthProfileForm } from '@/types'
import type { EntitlementTierKey } from '@/constants/entitlementsCompare'
import EntitlementPopup from '@/components/EntitlementPopup'
import styles from './index.module.scss'

const COMMON_DISEASES = ['高血压', '糖尿病', '冠心病', '慢性阻塞性肺疾病']
const COMMON_FAMILY_DISEASES = ['肺癌', '乳腺癌', '糖尿病', '高血压']
const GENDER_OPTIONS = ['男', '女']

export default function HealthProfilePage() {
  const { userInfo, submitProfile } = useUserStore()

  const [form, setForm] = useState<HealthProfileForm>({
    name: '',
    gender: '',
    birthday: '',
    relationship: '本人',
    heightCm: '',
    weightKg: '',
    basicHistory: '',
    familyHistory: '',
    dailyMedication: '',
  })

  const [selectedBasicDiseases, setSelectedBasicDiseases] = useState<string[]>([])
  const [selectedFamilyDiseases, setSelectedFamilyDiseases] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const [showEntitlementPopup, setShowEntitlementPopup] = useState(false)
  const [entitlementMandatory, setEntitlementMandatory] = useState(false)
  const [entitlementDefaultTier, setEntitlementDefaultTier] = useState<EntitlementTierKey>('starter')

  useEffect(() => {
    const u = userInfo
    if (!u) return

    const updates: Partial<HealthProfileForm> = {}
    if (u.name && u.name !== u.phone && !/^\d{11}$/.test(u.name)) {
      updates.name = u.name
    }
    if (u.gender && u.gender !== '未知') updates.gender = u.gender
    if (u.birthday) updates.birthday = u.birthday
    if (u.heightCm) updates.heightCm = String(u.heightCm)
    if (u.weightKg) updates.weightKg = String(u.weightKg)
    if (u.relationship) updates.relationship = u.relationship

    if (u.medicalHistory) {
      updates.basicHistory = u.medicalHistory
      setSelectedBasicDiseases(COMMON_DISEASES.filter(d => u.medicalHistory.includes(d)))
    }
    if (u.familyHistory) {
      updates.familyHistory = u.familyHistory
      setSelectedFamilyDiseases(COMMON_FAMILY_DISEASES.filter(d => u.familyHistory.includes(d)))
    }

    if (Object.keys(updates).length > 0) {
      setForm(prev => ({ ...prev, ...updates }))
    }
  }, [])

  const updateField = useCallback((key: keyof HealthProfileForm, value: string) => {
    setForm(prev => ({ ...prev, [key]: value }))
  }, [])

  const syncDiseasesToText = useCallback((type: 'basic' | 'family', selected: string[]) => {
    const tagPart = selected.join('、')
    setForm(f => {
      const field = type === 'basic' ? 'basicHistory' : 'familyHistory'
      const existing = f[field] || ''
      const customPart = existing.split('；').slice(1).join('；').trim()
      return { ...f, [field]: customPart ? `${tagPart}；${customPart}` : tagPart }
    })
  }, [])

  const toggleBasicDisease = useCallback((disease: string) => {
    setSelectedBasicDiseases(prev => {
      const next = prev.includes(disease)
        ? prev.filter(d => d !== disease)
        : [...prev, disease]
      syncDiseasesToText('basic', next)
      return next
    })
  }, [syncDiseasesToText])

  const toggleFamilyDisease = useCallback((disease: string) => {
    setSelectedFamilyDiseases(prev => {
      const next = prev.includes(disease)
        ? prev.filter(d => d !== disease)
        : [...prev, disease]
      syncDiseasesToText('family', next)
      return next
    })
  }, [syncDiseasesToText])

  const onGenderChange = useCallback((e: { detail: { value: string | number } }) => {
    updateField('gender', GENDER_OPTIONS[Number(e.detail.value)])
  }, [updateField])

  const onBirthdayChange = useCallback((e: { detail: { value: string | number } }) => {
    updateField('birthday', String(e.detail.value))
  }, [updateField])

  const handleSave = useCallback(async () => {
    if (!form.name.trim()) {
      Taro.showToast({ title: '请输入姓名', icon: 'none' })
      return
    }
    if (!form.gender) {
      Taro.showToast({ title: '请选择性别', icon: 'none' })
      return
    }
    if (!form.birthday) {
      Taro.showToast({ title: '请选择生日', icon: 'none' })
      return
    }
    if (saving) return
    setSaving(true)

    const isFirstProfileSubmit = !userInfo?.hasProfile

    try {
      await submitProfile(form)

      if (isFirstProfileSubmit) {
        setEntitlementDefaultTier((userInfo?.entitlementTier as EntitlementTierKey) || 'starter')
        setEntitlementMandatory(true)
        setShowEntitlementPopup(true)
      } else if (!userInfo?.entitlementTier) {
        setEntitlementDefaultTier('starter')
        setEntitlementMandatory(false)
        setShowEntitlementPopup(true)
      } else {
        Taro.showToast({ title: '健康档案保存成功', icon: 'success' })
        setTimeout(() => {
          Taro.switchTab({ url: '/pages/home/index' })
        }, 1500)
      }
    } catch (err: unknown) {
      const e = err as { data?: { detail?: string | { msg: string }[] } }
      const detail = e?.data?.detail
      let msg = '保存失败，请稍后重试'
      if (typeof detail === 'string') {
        msg = detail
      } else if (Array.isArray(detail)) {
        msg = detail.map(d => d.msg).filter(Boolean).join('；') || msg
      }
      Taro.showToast({ title: msg, icon: 'none' })
    } finally {
      setSaving(false)
    }
  }, [form, saving, submitProfile, userInfo])

  const onEntitlementClose = useCallback(() => {
    setShowEntitlementPopup(false)
    setEntitlementMandatory(false)
    Taro.switchTab({ url: '/pages/home/index' })
  }, [])

  const onEntitlementConfirm = useCallback(() => {
    setEntitlementMandatory(false)
    setShowEntitlementPopup(false)
    Taro.switchTab({ url: '/pages/home/index' })
  }, [])

  const todayStr = new Date().toISOString().slice(0, 10)

  return (
    <View className={styles.page}>
      <View className={styles.pageInner}>

        {/* 头部欢迎区 */}
        <View className={styles.welcome}>
          <View className={styles.welcomeIcon}>
            <Text className={styles.welcomeIconGlyph}>档</Text>
          </View>
          <Text className={styles.welcomeTitle}>完善健康档案</Text>
          <Text className={styles.welcomeDesc}>帮助医生更好地了解您的情况，生成精准的随访方案</Text>
          <View className={styles.welcomeSteps}>
            <View className={styles.stepChip}>
              <Text className={styles.stepChipText}>仅需 2 步</Text>
            </View>
            <View className={styles.stepChip}>
              <Text className={styles.stepChipText}>约 1 分钟</Text>
            </View>
          </View>
        </View>

        {/* Step 1: 基本信息 */}
        <View className={styles.card}>
          <View className={styles.cardHead}>
            <View className={styles.stepNum}><Text className={styles.stepNumText}>1</Text></View>
            <View className={styles.cardHeadText}>
              <Text className={styles.cardTitle}>基本信息</Text>
              <Text className={styles.cardSubtitle}>填写您的基础资料</Text>
            </View>
          </View>
          <View className={styles.cardBody}>
            {/* 姓名 */}
            <View className={styles.formRow}>
              <Text className={styles.formLabel}>姓名</Text>
              <Input
                className={styles.formInput}
                placeholder='请输入姓名'
                placeholderClass={styles.placeholder}
                maxlength={20}
                value={form.name}
                onInput={e => updateField('name', e.detail.value)}
              />
            </View>
            <View className={styles.formDivider} />

            {/* 性别 */}
            <Picker mode='selector' range={GENDER_OPTIONS} onChange={onGenderChange}>
              <View className={styles.formRow}>
                <Text className={styles.formLabel}>性别</Text>
                <Text className={form.gender ? styles.formValue : styles.formPlaceholder}>
                  {form.gender || '请选择性别'}
                </Text>
                <Text className={styles.formArrow}>›</Text>
              </View>
            </Picker>
            <View className={styles.formDivider} />

            {/* 生日 */}
            <Picker
              mode='date'
              start='1940-01-01'
              end={todayStr}
              value={form.birthday || '1990-01-01'}
              onChange={onBirthdayChange}
            >
              <View className={styles.formRow}>
                <Text className={styles.formLabel}>生日</Text>
                <Text className={form.birthday ? styles.formValueBold : styles.formPlaceholder}>
                  {form.birthday || '请选择生日'}
                </Text>
                <Text className={styles.formArrow}>›</Text>
              </View>
            </Picker>
            <View className={styles.formDivider} />

            {/* 身高 & 体重 */}
            <View className={styles.metricsRow}>
              <View className={styles.metricItem}>
                <Text className={styles.metricLabel}>身高</Text>
                <Input
                  className={styles.metricInput}
                  type='digit'
                  placeholder='请输入'
                  placeholderClass={styles.placeholder}
                  maxlength={5}
                  value={form.heightCm}
                  onInput={e => updateField('heightCm', e.detail.value)}
                />
                <Text className={styles.metricUnit}>cm</Text>
              </View>
              <View className={styles.metricItem}>
                <Text className={styles.metricLabel}>体重</Text>
                <Input
                  className={styles.metricInput}
                  type='digit'
                  placeholder='请输入'
                  placeholderClass={styles.placeholder}
                  maxlength={5}
                  value={form.weightKg}
                  onInput={e => updateField('weightKg', e.detail.value)}
                />
                <Text className={styles.metricUnit}>kg</Text>
              </View>
            </View>
            <View className={styles.formDivider} />

            {/* 与患者关系 */}
            <View className={styles.relationField}>
              <Text className={styles.fieldLabel}>与患者关系</Text>
              <View className={styles.relationOptions}>
                <View
                  className={`${styles.relationCard} ${form.relationship === '本人' ? styles.relationCardActive : ''}`}
                  onClick={() => updateField('relationship', '本人')}
                >
                  <View className={styles.relationIconWrap}>
                    <Text className={styles.relationGlyph}>本</Text>
                  </View>
                  <Text className={styles.relationText}>本人</Text>
                  {form.relationship === '本人' && (
                    <View className={styles.relationCheck}><Text className={styles.checkMark}>✓</Text></View>
                  )}
                </View>
                <View
                  className={`${styles.relationCard} ${form.relationship === '亲属' ? styles.relationCardActive : ''}`}
                  onClick={() => updateField('relationship', '亲属')}
                >
                  <View className={styles.relationIconWrap}>
                    <Text className={styles.relationGlyph}>亲</Text>
                  </View>
                  <Text className={styles.relationText}>亲属</Text>
                  {form.relationship === '亲属' && (
                    <View className={styles.relationCheck}><Text className={styles.checkMark}>✓</Text></View>
                  )}
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Step 2: 病史与用药 */}
        <View className={styles.card}>
          <View className={styles.cardHead}>
            <View className={styles.stepNum}><Text className={styles.stepNumText}>2</Text></View>
            <View className={styles.cardHeadText}>
              <Text className={styles.cardTitle}>病史与用药</Text>
              <Text className={styles.cardSubtitle}>选择或填写相关病史</Text>
            </View>
          </View>
          <View className={styles.cardBody}>

            {/* 基础病史 */}
            <View className={`${styles.fieldGroup} ${styles.fieldGroupWarm}`}>
              <View className={styles.fieldGroupHead}>
                <View className={`${styles.fieldGroupDot} ${styles.dotWarm}`} />
                <Text className={styles.fieldLabel}>基础病史</Text>
              </View>
              <View className={styles.tagGrid}>
                {COMMON_DISEASES.map(d => (
                  <View
                    key={d}
                    className={`${styles.tag} ${selectedBasicDiseases.includes(d) ? styles.tagActive : ''}`}
                    onClick={() => toggleBasicDisease(d)}
                  >
                    {selectedBasicDiseases.includes(d) && <Text className={styles.tagCheck}>✓</Text>}
                    <Text className={styles.tagLabel}>{d}</Text>
                  </View>
                ))}
              </View>
              <Textarea
                className={styles.textInput}
                placeholder='其他病史可在此补充…'
                placeholderClass={styles.textInputPh}
                autoHeight
                maxlength={500}
                value={form.basicHistory}
                onInput={e => updateField('basicHistory', e.detail.value)}
              />
            </View>

            {/* 家族遗传病史 */}
            <View className={`${styles.fieldGroup} ${styles.fieldGroupBlue}`}>
              <View className={styles.fieldGroupHead}>
                <View className={`${styles.fieldGroupDot} ${styles.dotBlue}`} />
                <Text className={styles.fieldLabel}>家族遗传病史</Text>
              </View>
              <View className={styles.tagGrid}>
                {COMMON_FAMILY_DISEASES.map(d => (
                  <View
                    key={d}
                    className={`${styles.tag} ${selectedFamilyDiseases.includes(d) ? styles.tagActive : ''}`}
                    onClick={() => toggleFamilyDisease(d)}
                  >
                    {selectedFamilyDiseases.includes(d) && <Text className={styles.tagCheck}>✓</Text>}
                    <Text className={styles.tagLabel}>{d}</Text>
                  </View>
                ))}
              </View>
              <Textarea
                className={styles.textInput}
                placeholder='其他家族病史可在此补充…'
                placeholderClass={styles.textInputPh}
                autoHeight
                maxlength={500}
                value={form.familyHistory}
                onInput={e => updateField('familyHistory', e.detail.value)}
              />
            </View>

            {/* 日常用药 */}
            <View className={`${styles.fieldGroup} ${styles.fieldGroupGreen}`}>
              <View className={styles.fieldGroupHead}>
                <View className={`${styles.fieldGroupDot} ${styles.dotGreen}`} />
                <Text className={styles.fieldLabel}>日常用药</Text>
              </View>
              <Textarea
                className={styles.textInput}
                placeholder='药物名称、频次和剂量'
                placeholderClass={styles.textInputPh}
                autoHeight
                maxlength={500}
                value={form.dailyMedication}
                onInput={e => updateField('dailyMedication', e.detail.value)}
              />
            </View>

          </View>
        </View>

      </View>

      {/* 固定底栏 */}
      <View className={styles.bottomBar}>
        <Text className={styles.bottomHint}>* 首次使用请先完善健康档案</Text>
        <View
          className={`${styles.saveBtn} ${saving ? styles.saveBtnLoading : ''}`}
          onClick={handleSave}
        >
          <Text className={styles.saveBtnText}>{saving ? '保存中…' : '保存档案并进入'}</Text>
        </View>
      </View>

      <EntitlementPopup
        visible={showEntitlementPopup}
        mandatory={entitlementMandatory}
        defaultTier={entitlementDefaultTier}
        onClose={onEntitlementClose}
        onConfirm={onEntitlementConfirm}
      />
    </View>
  )
}
