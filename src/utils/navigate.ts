import Taro from '@tarojs/taro'

const TAB_PAGES = [
  '/pages/home/index',
  '/pages/chat/index',
  '/pages/education/list',
  '/pages/profile/index',
]

export function navigateTo(url: string) {
  if (TAB_PAGES.some(p => url.startsWith(p))) {
    Taro.switchTab({ url })
  } else {
    Taro.navigateTo({ url })
  }
}

export function navigateBack() {
  const pages = Taro.getCurrentPages()
  if (pages.length > 1) {
    Taro.navigateBack()
  } else {
    Taro.switchTab({ url: '/pages/home/index' })
  }
}
