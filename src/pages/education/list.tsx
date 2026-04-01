import { useState, useMemo } from 'react'
import { View, Text, Input, ScrollView, Image } from '@tarojs/components'
import { useLoad } from '@tarojs/taro'
import Taro from '@tarojs/taro'
import { educationResources } from '@/data/mock'
import type { EducationResourceItem } from '@/data/mock'
import useVideoThumbnail from '@/hooks/useVideoThumbnail'
import SvgIcon from '@/components/SvgIcon'
import styles from './list.module.scss'

const TABS = [
  { title: '全部', name: 'all' },
  { title: '入院', name: 'admission' },
  { title: '术前', name: 'pre_surgery' },
  { title: '康复', name: 'recovery' },
  { title: '科普', name: 'education' },
]

function formatViews(n: number): string {
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万'
  return String(n)
}

export default function EducationListPage() {
  const [activeCategory, setActiveCategory] = useState('all')
  const [searchText, setSearchText] = useState('')

  useLoad((options: Record<string, string | undefined>) => {
    const c = options.category
    if (typeof c === 'string' && TABS.some(t => t.name === c)) {
      setActiveCategory(c)
    }
  })

  const baseList = useMemo(
    () =>
      activeCategory === 'all'
        ? educationResources
        : educationResources.filter(e => e.category === activeCategory),
    [activeCategory],
  )

  const filteredList = useMemo(() => {
    if (!searchText.trim()) return baseList
    const q = searchText.toLowerCase()
    return baseList.filter(
      e =>
        e.title.toLowerCase().includes(q) ||
        e.desc.toLowerCase().includes(q) ||
        e.categoryName.toLowerCase().includes(q),
    )
  }, [baseList, searchText])

  const open = (id: number) => {
    Taro.navigateTo({ url: `/pages/education/detail?id=${id}` })
  }

  return (
    <View className={styles.page}>
      {/* 查找资料 */}
      <View className={styles.section}>
        <View className={styles.sectionCap}>
          <View className={styles.capLine} />
          <Text className={styles.capLabel}>查找资料</Text>
        </View>
        <View className={styles.searchCard}>
          <View className={styles.searchBox}>
            <SvgIcon name="search" size={15} color="#94a3a8" />
            <Input
              className={styles.searchInput}
              type="text"
              placeholder="搜索标题、简介或分类"
              placeholderClass={styles.searchPlaceholder}
              value={searchText}
              onInput={e => setSearchText(e.detail.value)}
            />
            {searchText ? (
              <View className={styles.searchClear} onClick={() => setSearchText('')}>
                <SvgIcon name="close" size={14} color="#6b7c7a" />
              </View>
            ) : null}
          </View>
          <ScrollView scrollX className={styles.chips} enhanced showScrollbar={false}>
            {TABS.map(tab => (
              <View
                key={tab.name}
                className={`${styles.chip} ${activeCategory === tab.name ? styles.chipOn : ''}`}
                onClick={() => setActiveCategory(tab.name)}
              >
                <Text className={styles.chipText}>{tab.title}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>

      {/* 资料列表 */}
      <View className={styles.section}>
        <View className={styles.sectionCap}>
          <View className={`${styles.capLine} ${styles.capLineAccent}`} />
          <Text className={styles.capLabel}>资料列表</Text>
        </View>

        {filteredList.length === 0 ? (
          <View className={styles.empty}>
            <View className={styles.emptyIcon}>
              <SvgIcon name="search" size={22} color="#0d6b63" />
            </View>
            <Text className={styles.emptyTitle}>暂无内容</Text>
            <Text className={styles.emptyHint}>
              {searchText ? '换个关键词试试' : '请选择其他分类'}
            </Text>
          </View>
        ) : (
          filteredList.map(item => (
            <ResourceTile key={item.id} item={item} onOpen={open} />
          ))
        )}
      </View>

      {/* 底部声明 */}
      <View className={styles.footer}>
        <View className={styles.footerIco}>
          <SvgIcon name="info" size={18} color="#0d6b63" />
        </View>
        <Text className={styles.footerText}>
          内容仅供健康教育参考，具体诊疗请以主治团队意见为准。
        </Text>
      </View>

      <View className={styles.pad} />
    </View>
  )
}

interface ResourceTileProps {
  item: EducationResourceItem
  onOpen: (id: number) => void
}

function ResourceTile({ item, onOpen }: ResourceTileProps) {
  const coverSrc = useVideoThumbnail(
    item.type === 'video' ? item.videoSrc : undefined,
    item.cover,
  )

  return (
    <View className={styles.tile} onClick={() => onOpen(item.id)}>
      <View className={styles.tileMedia}>
        {coverSrc ? (
          <Image src={coverSrc} mode="aspectFill" className={styles.tileImg} />
        ) : (
          <View className={styles.tileImgEmpty}>
            <SvgIcon
              name={item.type === 'video' ? 'playCircle' : 'article'}
              size={28}
              color="#c0c8c4"
            />
          </View>
        )}
        <Text
          className={`${styles.tag} ${item.type === 'video' ? styles.tagVideo : styles.tagArticle}`}
        >
          {item.type === 'video' ? '视频' : '文章'}
        </Text>
        {item.duration ? <Text className={styles.tileDur}>{item.duration}</Text> : null}
      </View>
      <View className={styles.tileBody}>
        <Text className={styles.tileTitle}>{item.title}</Text>
        <Text className={styles.tileDesc}>{item.desc}</Text>
        <View className={styles.tileMeta}>
          <Text className={styles.tileMetaText}>{item.categoryName}</Text>
          <Text className={styles.tileSep}>·</Text>
          <Text className={styles.tileMetaText}>{formatViews(item.views)} 次阅读</Text>
        </View>
      </View>
      <View className={styles.tileChev}>
        <SvgIcon name="arrow" size={12} color="rgba(20,37,36,0.22)" />
      </View>
    </View>
  )
}
