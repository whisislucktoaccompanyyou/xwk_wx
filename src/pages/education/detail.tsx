import { useMemo, useState } from 'react'
import { View, Text, Video } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { educationResources, sampleArticleContent } from '@/data/mock'
import type { VideoTimelineSection } from '@/data/mock'
import SvgIcon from '@/components/SvgIcon'
import styles from './detail.module.scss'

export default function EducationDetailPage() {
  const { params } = useRouter()
  const detail = useMemo(
    () => educationResources.find(e => e.id === Number(params.id)),
    [params.id],
  )
  const [videoError, setVideoError] = useState(false)

  if (!detail) {
    return (
      <View className={styles.emptyState}>
        <View className={styles.emptyIconCircle}>
          <SvgIcon name="warning" size={36} color="#c4d4cd" />
        </View>
        <Text className={styles.emptyTitle}>内容不存在</Text>
        <View className={styles.emptyBackBtn} onClick={() => Taro.navigateBack()}>
          <Text className={styles.emptyBackText}>返回上一页</Text>
        </View>
      </View>
    )
  }

  const goBack = () => Taro.navigateBack()

  return (
    <View className={styles.page}>
      {/* 媒体区域 */}
      {detail.type === 'video' ? (
        <View className={styles.videoHero}>
          <View className={styles.backBtn} onClick={goBack}>
            <SvgIcon name="arrow" size={18} color="#fff" style={{ transform: 'rotate(180deg)' }} />
          </View>
          {detail.videoSrc && !videoError ? (
            <View className={styles.videoRatio}>
              <Video
                src={detail.videoSrc}
                controls
                autoplay={false}
                className={styles.videoPlayer}
                style={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0 }}
                showPlayBtn
                showProgress
                showFullscreenBtn
                onError={() => setVideoError(true)}
              />
            </View>
          ) : (
            <View className={styles.videoPlaceholder}>
              <SvgIcon name="playCircle" size={48} color="rgba(255,255,255,0.7)" />
              <Text className={styles.videoPlaceholderText}>
                {videoError ? '视频加载失败' : '暂无视频源'}
              </Text>
            </View>
          )}
        </View>
      ) : (
        <View className={styles.articleHero}>
          <View className={styles.backBtn} onClick={goBack}>
            <SvgIcon name="arrow" size={18} color="#fff" style={{ transform: 'rotate(180deg)' }} />
          </View>
          <View className={styles.articleHeroBg}>
            <View className={`${styles.articleOrb} ${styles.articleOrb1}`} />
            <View className={`${styles.articleOrb} ${styles.articleOrb2}`} />
          </View>
          <View className={styles.articleHeroContent}>
            <SvgIcon name="article" size={28} color="rgba(255,255,255,0.85)" />
            <Text className={styles.articleHeroBadge}>文章</Text>
          </View>
        </View>
      )}

      {/* 内容卡片区 */}
      <View className={styles.sheet}>
        {/* 标题区 */}
        <View className={styles.titleSection}>
          <View className={styles.titleRow}>
            <Text
              className={`${styles.detailChip} ${detail.type === 'video' ? styles.detailChipVideo : styles.detailChipArticle}`}
            >
              {detail.type === 'video' ? '视频' : '文章'}
            </Text>
            <Text className={styles.detailCat}>{detail.categoryName}</Text>
            <View className={styles.metaDot} />
            <Text className={styles.detailViews}>{detail.views} 次阅读</Text>
          </View>
          <Text className={styles.detailTitle}>{detail.title}</Text>
          <Text className={styles.detailDesc}>{detail.desc}</Text>
        </View>

        {/* 文章正文 */}
        {detail.type === 'article' ? (
          <View className={styles.contentSection}>
            <View className={styles.sectionHeader}>
              <View className={styles.sectionAccentTeal} />
              <Text className={styles.sectionTitle}>文章详情</Text>
            </View>
            <View className={styles.articleBody}>
              <Text className={styles.articleParagraph}>{sampleArticleContent}</Text>
            </View>
          </View>
        ) : detail.videoTimeline ? (
          <TimelineSection timeline={detail.videoTimeline} />
        ) : (
          <View className={styles.contentSection}>
            <View className={styles.sectionHeader}>
              <View className={styles.sectionAccentAmber} />
              <Text className={styles.sectionTitle}>视频简介</Text>
            </View>
            <View className={styles.articleBody}>
              <Text className={styles.articleParagraph}>{detail.desc}</Text>
            </View>
          </View>
        )}
      </View>
    </View>
  )
}

interface TimelineSectionProps {
  timeline: VideoTimelineSection[]
}

function TimelineSection({ timeline }: TimelineSectionProps) {
  return (
    <View className={styles.contentSection}>
      <View className={styles.sectionHeader}>
        <View className={styles.sectionAccentAmber} />
        <Text className={styles.sectionTitle}>内容提要</Text>
      </View>
      <View className={styles.tlList}>
        {timeline.map((sec, i) => (
          <View key={sec.time} className={`${styles.tlItem} ${i === 0 ? styles.tlItemFirst : ''}`}>
            <View className={styles.tlLeft}>
              <View className={`${styles.tlDot} ${i === 0 ? styles.tlDotFirst : ''}`} />
              {i < timeline.length - 1 ? <View className={styles.tlConnector} /> : null}
            </View>
            <View className={styles.tlRight}>
              <View className={styles.tlHead}>
                <Text className={styles.tlTime}>{sec.time}</Text>
                <Text className={styles.tlName}>{sec.title}</Text>
              </View>
              {sec.points.length > 0 ? (
                <View className={styles.tlPoints}>
                  {sec.points.map((pt, j) => (
                    <View key={`${sec.time}-${j}`} className={styles.tlPointItem}>
                      <View className={styles.tlPointDot} />
                      <Text className={styles.tlPointText}>{pt}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </View>
      <View className={styles.tlFooter}>
        <SvgIcon name="heart" size={12} color="#0d6b63" />
        <Text className={styles.tlFooterText}>祝您通过科学的锻炼，顺利迎接手术并早日康复！</Text>
      </View>
    </View>
  )
}
