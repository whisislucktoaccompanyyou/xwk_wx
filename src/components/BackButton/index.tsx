import { FC, useCallback } from 'react'
import { View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import SvgIcon from '@/components/SvgIcon'

interface BackButtonProps {
  delta?: number
  fallbackUrl?: string
}

const BackButton: FC<BackButtonProps> = ({ delta = 1, fallbackUrl = '/pages/home/index' }) => {
  const onBack = useCallback(() => {
    const pages = Taro.getCurrentPages()
    if (pages.length > 1) {
      Taro.navigateBack({ delta })
    } else {
      Taro.switchTab({ url: fallbackUrl })
    }
  }, [delta, fallbackUrl])

  return (
    <View
      onClick={onBack}
      style={{
        width: '64px',
        height: '64px',
        borderRadius: '16px',
        background: 'rgba(47, 79, 79, 0.04)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '16px',
        flexShrink: '0',
      }}
    >
      <SvgIcon name='arrow' size={18} color='#2f4f4f' style={{ transform: 'rotate(180deg)' }} />
    </View>
  )
}

export default BackButton
