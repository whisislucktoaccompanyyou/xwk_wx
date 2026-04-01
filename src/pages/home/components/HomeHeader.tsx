import { View, Text } from '@tarojs/components'
import { getGreeting } from '@/utils/format'
import { navigateTo } from '@/utils/navigate'
import SvgIcon from '@/components/SvgIcon'

interface Props {
  userName: string
  unreadCount: number
}

export default function HomeHeader({ userName, unreadCount }: Props) {
  const initial = (userName && userName.charAt(0)) || '用'

  return (
    <View>
      <View className="header-bar">
        <View className="header-bar-left">
          <Text className="brand-name">子安随访</Text>
          <View className="brand-divider" />
          
          <Text className="header-dept">胸外科</Text>
        </View>
        <View className="noti-btn" onClick={() => navigateTo('/pages/notification/index')}>
          <SvgIcon name="bell" size={20} color="#2F4F4F" />
          {unreadCount > 0 && <View className="noti-dot" />}
        </View>
      </View>

      <View className="greeting-banner">
        <View className="greeting-avatar">
          <Text className="avatar-initial">{initial}</Text>
        </View>
        <View className="greeting-info">
          <Text className="greeting-text">
            {getGreeting()}，{userName || '用户'}
          </Text>
          <Text className="greeting-sub">祝您早日康复</Text>
        </View>
      </View>
    </View>
  )
}
