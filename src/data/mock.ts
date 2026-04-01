import type { Doctor } from '@/types'

import publicity1 from '@/assets/education/publicity1.png'
import publicity2 from '@/assets/education/publicity2.png'
import publicity3 from '@/assets/education/publicity3.png'
import preopVideo from '@/assets/education/preop-education.mp4'
import video1 from '@/assets/education/video1.mp4'
import video2 from '@/assets/education/video2.mp4'

export interface VideoTimelineSection {
  time: string
  title: string
  points: string[]
}

export interface EducationResourceItem {
  id: number
  title: string
  type: 'video' | 'article'
  category: string
  categoryName: string
  desc: string
  duration: string
  views: number
  cover?: string
  videoSrc?: string
  videoTimeline?: VideoTimelineSection[]
}

export const stageList = [
  { name: '诊断前', icon: 'video-o', currentDesc: '上传检查资料，完成线上视频咨询', actionText: '上传资料' },
  { name: '术前准备', icon: 'todo-list-o', currentDesc: '申请入院时间、预康复打卡、观看宣教视频', actionText: '术前准备' },
  { name: '入院手术', icon: 'hotel-o', currentDesc: '查看手术时间安排，观看入院宣教视频', actionText: '查看详情' },
  { name: '术后康复', icon: 'like-o', currentDesc: '康复视频预约、术后不适症状反馈', actionText: '康复管理' },
  { name: '放化疗', icon: 'fire-o', currentDesc: '按医嘱进行放化疗治疗', actionText: '查看详情' },
  { name: '康复随访', icon: 'calendar-o', currentDesc: '定期复查，持续跟踪恢复情况', actionText: '复查安排' },
]

export const doctors: Doctor[] = [
  { id: 1, name: '王建国', title: '胸外科主任医师', avatar: '', hospital: '北京人民医院', department: '胸外科', level: '主任', rating: 4.9, reviews: 896, patients: 5421, tags: ['微创手术', '肺癌早期', '肺结节'], desc: '从事胸外科临床工作30年，擅长肺结节、肺癌的微创治疗', schedule: [{ week: '周一', time: '09:00-12:00' }, { week: '周三', time: '14:00-17:00' }], address: '北京市西城区西直门南大街11号' },
  { id: 2, name: '李娜', title: '副主任医师', avatar: '', hospital: '北京人民医院', department: '胸外科', level: '副主任', rating: 4.7, reviews: 653, patients: 3258, tags: ['胸腔镜手术', '肺部磨玻璃结节'], desc: '胸外科博士，擅长肺结节精准诊断与微创治疗', schedule: [{ week: '周二', time: '08:00-11:30' }, { week: '周四', time: '13:00-16:30' }], address: '北京市西城区西直门南大街11号' },
  { id: 3, name: '张伟', title: '主治医师', avatar: '', hospital: '北京人民医院', department: '胸外科', level: '主治', rating: 4.5, reviews: 342, patients: 1897, tags: ['胸部CT解读', '肺结节随访'], desc: '专注于肺结节诊断与随访，为患者提供个体化治疗方案', schedule: [{ week: '周一', time: '14:00-17:00' }, { week: '周五', time: '09:00-12:00' }], address: '北京市西城区西直门南大街11号' },
]

export interface RecoveryPhase {
  week: string
  tasks: string[]
}

export interface RecoveryPlanItem {
  id: string
  name: string
  icon: string
  color: string
  desc: string
  detail?: string
  phases?: RecoveryPhase[]
  dailyDiet?: string[]
  supplements?: string[]
  methods?: string[]
}

export interface RecoveryPlanData {
  phase: string
  phaseName: string
  startDate: string
  endDate: string
  items: RecoveryPlanItem[]
}

export const recoveryPlan: RecoveryPlanData = {
  phase: 'pre_surgery',
  phaseName: '术前预康复',
  startDate: '2026-03-05',
  endDate: '2026-04-05',
  items: [
    {
      id: 'smoking',
      name: '戒烟干预',
      icon: 'fire-o',
      color: '#ff4d4f',
      desc: '完全戒烟，避免二手烟',
      detail: '戒烟可显著降低术后肺部并发症风险',
    },
    {
      id: 'exercise',
      name: '体能训练',
      icon: 'like-o',
      color: '#52c41a',
      desc: '按阶段完成运动计划',
      phases: [
        { week: '第一周', tasks: ['每天慢走30分钟', '腹式呼吸训练，每次10分钟，每天2组'] },
        { week: '第二至四周', tasks: ['每天快步走30分钟', '缩唇呼吸训练，每次10分钟', '弹力带上肢拉伸，每组10次，每天2组'] },
      ],
    },
    {
      id: 'nutrition',
      name: '营养支持',
      icon: 'coupon-o',
      color: '#faad14',
      desc: '高蛋白饮食，营养均衡',
      dailyDiet: ['1个鸡蛋', '100g鸡胸肉/鱼肉', '200ml酸奶', '多吃西兰花、菠菜等富含维生素的蔬菜'],
      supplements: ['每天1次蛋白粉10g', '维生素D补剂（遵医嘱）'],
    },
    {
      id: 'psychology',
      name: '心理调节',
      icon: 'music-o',
      color: '#722ed1',
      desc: '放松身心，保持积极心态',
      methods: ['睡前10分钟听音乐', '节律深呼吸', '适度社交活动'],
    },
  ],
}

export const reviewSchedules = [
  {
    id: 1, type: '1_month', typeName: '1个月术后复查', scheduledDate: '2026-04-15',
    status: 'pending', statusText: '待确认',
    checkItems: ['胸片', '积液检查', '肺部CT'],
    notes: '积液检查必须本人到场，当地三甲医院均可',
    flow: ['国疗门诊医生开复查检查单', '当天安排胸片检查', '检查积液（1个月复查必须本人到场做）', '当天安排肺部CT', '返回国疗门诊医生阅片', '订后期随访方案'],
  },
  {
    id: 2, type: '3_month', typeName: '3个月复查', scheduledDate: '2026-06-15',
    status: 'pending', statusText: '待安排',
    checkItems: ['肺部CT', '增强CT'],
    notes: '增强CT需空腹4小时',
    flow: ['国疗门诊医生开复查检查单', '当天安排肺部CT', '当天安排增强CT（空腹4小时）', '返回国疗门诊医生阅片'],
  },
  {
    id: 3, type: '6_month', typeName: '6个月复查', scheduledDate: '2026-09-15',
    status: 'pending', statusText: '待安排',
    checkItems: ['肺部CT', '增强CT', 'PET-CT'],
    notes: 'PET-CT需要预约，一周内可做',
    flow: ['国疗门诊医生开复查检查单', '当天安排肺部CT', '当天安排增强CT（空腹4小时）', 'PET-CT需要预约检查', '返回国疗门诊医生阅片'],
  },
]

export const educationResources: EducationResourceItem[] = [
  {
    id: 1,
    title: '胸外科术前预康复指导',
    type: 'video',
    category: 'admission',
    categoryName: '入院宣教',
    desc: '本视频主要介绍胸外科术前"预康复"的管理策略与具体锻炼方法，帮助择期手术患者通过术前干预改善生理和心理状态，提高手术耐受力并减少术后并发症。',
    duration: '03:45',
    views: 1280,
    cover: publicity1,
    videoSrc: preopVideo,
    videoTimeline: [
      { time: '00:00', title: '引言：胸外科术前预康复简介', points: ['什么是预康复及其核心理念', '术前锻炼的目的与重要意义（争取手术机会、改善预后、降低并发症）'] },
      { time: '00:28', title: '第一节：有氧运动锻炼', points: ['推荐的有氧运动类型（步行、慢跑、太极拳等）', '运动步骤：5分钟热身 → 25-50分钟有氧运动 → 5分钟整理放松', '建议的运动频率与时间安排'] },
      { time: '01:17', title: '第二节：抗阻运动锻炼', points: ['什么是抗阻运动及适用器械（弹力带、哑铃等）', '训练时的呼吸技巧与老年患者的安全建议', '[01:46] 演示6种居家练习动作（坐姿提膝、胸部推举、抗阻扩胸、抗阻伸膝、抗阻分髋、抗阻蹬腿）', '训练强度、推荐组数与频率'] },
      { time: '02:18', title: '第三节：呼吸功能锻炼', points: ['[02:27] 腹式呼吸（深吸慢呼的具体操作与时长）', '[02:49] 主动排痰法/有效咳嗽（站位咳嗽技巧与频率）', '[03:07] 呼吸功能训练器（使用说明与训练组数）'] },
      { time: '03:19', title: '第四节：锻炼的注意事项', points: ['运动需循序渐进，出现不适时的应对方法', '热身与整理活动的重要性', '环境、饮水与饮食建议（避免空腹、注意降糖药作用期）', '避免体位变化过大及留置导管患者的特殊禁忌'] },
    ],
  },
  { id: 8, title: '胸外科手术患者入院物品准备', type: 'video', category: 'admission', categoryName: '入院宣教', desc: '详细介绍胸外科手术患者入院需要携带的物品清单及注意事项，帮助您做好充分的入院准备。', duration: '05:30', views: 860, cover: publicity1, videoSrc: video1 },
  { id: 9, title: '胸外科手术术前患者指导', type: 'video', category: 'pre_surgery', categoryName: '术前宣教', desc: '为即将进行胸外科手术的患者提供术前全面指导，包括检查准备、饮食注意、心理调适等关键内容。', duration: '08:20', views: 1120, cover: publicity2, videoSrc: video2 },
  { id: 4, title: '术后常见症状及处理', type: 'article', category: 'symptom', categoryName: '症状指导', desc: '术后疼痛、咳嗽、气短等症状的应对方法', duration: '', views: 3120, cover: publicity1 },
  { id: 5, title: '术后营养与饮食指导', type: 'article', category: 'recovery', categoryName: '康复指导', desc: '术后各阶段的饮食建议和营养补充方案', duration: '', views: 1850, cover: publicity2 },
  { id: 6, title: '肺结节科普：什么是磨玻璃结节', type: 'article', category: 'education', categoryName: '科普知识', desc: '了解磨玻璃结节的性质、分类和发展规律', duration: '', views: 5680, cover: publicity3 },
]

export const sampleArticleContent = `本文将为您详细介绍相关知识，帮助您更好地了解自己的病情和康复过程。

肺结节是指肺部影像学检查中发现的直径不超过3厘米的圆形或类圆形密度增高影。根据密度分类，可分为实性结节、部分实性结节（混合磨玻璃结节）和纯磨玻璃结节（GGN）。

磨玻璃结节（GGN）是一种特殊类型的肺结节，在CT影像上表现为密度轻度增高的云雾状淡薄影，可以看到其内部的支气管和血管纹理。

大多数肺结节是良性的，但部分结节可能是早期肺癌的表现。通过定期随访和必要的治疗，早期发现的肺癌预后良好，五年生存率可达90%以上。

如果您被发现有肺结节，请不要过度紧张，遵从医生建议，按时复查，积极配合治疗。北京人民医院胸外科团队将为您提供专业、全面的医疗服务。`

export const statusMap: Record<string, { text: string; color: string }> = {
  pending: { text: '待确认', color: '#faad14' },
  scheduled: { text: '已安排', color: '#f08c00' },
  confirmed: { text: '已确认', color: '#2e7d68' },
  notified: { text: '已通知', color: '#b45309' },
  in_progress: { text: '进行中', color: '#f08c00' },
  completed: { text: '已完成', color: '#2e7d68' },
  cancelled: { text: '已取消', color: '#999' },
}
