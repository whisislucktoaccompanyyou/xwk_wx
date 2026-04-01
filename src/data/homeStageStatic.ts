/** 与旧版 home/index.vue 中 medicationStopData 结构一致 */

export interface MedDrug {
  name: string
  stopTime: string
}

export interface MedSubGroup {
  category: string
  color: string
  bg: string
  drugs: MedDrug[]
}

export interface MedGroup {
  category: string
  color: string
  bg: string
  drugs?: MedDrug[]
  children?: MedSubGroup[]
}

export const medicationStopData: MedGroup[] = [
  {
    category: '双抗类药物',
    color: '#EF4444',
    bg: '#FEF2F2',
    children: [
      {
        category: '抗血小板药物',
        color: '#EF4444',
        bg: '#FEF2F2',
        drugs: [
          { name: '阿司匹林', stopTime: '7-10天' },
          { name: '氯吡格雷', stopTime: '5-7天' },
          { name: '替格瑞洛', stopTime: '5天' },
          { name: '普拉格雷', stopTime: '7天' },
          { name: '沙格雷洛', stopTime: '4天' },
          { name: '瑞格雷洛', stopTime: '2-3天' },
          { name: '双嘧达莫', stopTime: '1-2天' },
          { name: '康格列净', stopTime: '1-2小时' },
          { name: '替罗非班', stopTime: '4-8小时' },
        ],
      },
      {
        category: '抗凝药',
        color: '#F59E0B',
        bg: '#FFFBEB',
        drugs: [
          { name: '华法林', stopTime: '5天（根据INR值调整）' },
          { name: '达比加群', stopTime: '1-2天' },
          { name: '阿哌沙班', stopTime: '1-2天' },
          { name: '低分子量肝素', stopTime: '12小时（术前一次剂量）' },
          { name: '利伐沙班', stopTime: '24小时' },
        ],
      },
    ],
  },
  {
    category: '溶栓药物',
    color: '#8B5CF6',
    bg: '#F5F3FF',
    drugs: [
      { name: '尿激酶', stopTime: '12-24小时' },
      { name: '链激酶', stopTime: '24-48小时' },
      { name: '阿替普酶', stopTime: '24小时' },
      { name: '重组组织型纤溶酶原激活剂（rt-PA）', stopTime: '24小时' },
    ],
  },
]

/** 与旧版 admissionVideos 一致；src 可选，无则封面用渐变占位 */
export const admissionVideos: Array<{ id: number; title: string; duration: string; src?: string }> = [
  { id: 1, title: '入院流程指引', duration: '03:45' },
]
