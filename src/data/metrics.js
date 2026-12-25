// 七项业务指标的离线示例对应后台初始演示库；登录后取共享概览，不使用示例名单。
export const dashboardData = {
  basic: {
    student: 33478,
    dropout: 42,
    returned: 2,
    nonStudent: 0,
    localCrime: 298,
    serious: 124,
    care: 10,
    careTotal: 12,
    specialSchool: 0,
    specialSchoolTotal: 0,
  },
  preventionSexual: {
    total: 7,
    eduTotal: 262,
    eduFemale: 142,
    eduMale: 120,
    warn: [
      { name: '旅馆混住登记', w: 6, d: 6 },
      { name: '频繁出入娱乐场所', w: 8, d: 6 },
      { name: '深夜前科同行', w: 9, d: 9 },
    ],
    keyTalk: 15,
    keyClue: 21,
    suspectTalk: 0,
    joint: { month: 0, total: 0 },
  },
  crime: {
    total: 8,
    dropout: 6,
    idle: 8,
    previous: 356,
    help: { care: 365, back: 2, revisit: 9, school: 1 },
    warn: [
      { name: '异常聚集', w: 8, d: 6 },
      { name: '频繁出入娱乐场所', w: 8, d: 6 },
      { name: '深夜前科同行', w: 6, d: 6 },
    ],
    link: { first: 0, second: 0, third: 0 },
  },
  suicide: {
    total: 2,
    education: 98,
    health: 35,
    police: 34,
    other: 23,
    activities: 4,
    participants: 242,
    support: 364,
    warnVisit: { w: 6, d: 6 },
    jointDisp: 4,
    visits: 1,
    joint: { month: 0, total: 0 },
  },
  /* 其他：入所监测 + 流入/出圈/本区预警 */
  other: {
    total: 8,
    localIn: 46,
    baseIn: 18,
    warn: [
      { name: '流入预警', w: 5, d: 5 },
      { name: '出圈预警', w: 3, d: 3 },
      { name: '本区预警', w: 7, d: 6 },
    ],
  },
}

export const TIP_MAP = {
  student: [
    '在校生',
    '在校生指：',
    ['学籍在松阳的未成年学生'],
  ],
  localCrime: [
    '本地前科人员',
    '本地前科人员指：',
    ['户籍在松阳的前科WCN', '暂住登记在松阳的前科WCN', '学籍在松阳的前科WCN'],
  ],
}

export function metricValue(path) {
  return path.split('.').reduce((value, key) => value?.[key], dashboardData)
}
