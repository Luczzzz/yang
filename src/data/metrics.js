export const dashboardData = {
  basic: {
    totalWcn: 293368,
    local: 22398,
    localStudent: 22213,
    localNonStudent: 185,
    other: 290970,
    localCrime: 298,
    localHousehold: 256,
    inflow: 42,
    crimeStudent: 198,
    crimeNonStudent: 100,
  },
  preventionSexual: {
    total: 791,
    victim: 235,
    offender: 156,
    highRiskLove: 234,
    other: 134,
    eduTotal: 2298,
    eduFemale: 1198,
    eduMale: 999,
    warn: [
      { name: '旅馆混住登记', w: 6, d: 6 },
      { name: '频繁出入娱乐场所', w: 8, d: 6 },
      { name: '深夜前科同行', w: 9, d: 9 },
    ],
    keyTalk: 15,
    keyClue: 21,
  },
  crime: {
    total: 376,
    previous: 356,
    theft: 234,
    fight: 34,
    drugs: 33,
    prostitution: 23,
    idle: 8,
    dropout: 6,
    help: { care: 365, back: 2, revisit: 9, school: 1 },
    warn: [
      { name: '异常聚集', w: 8, d: 6 },
      { name: '频繁出入娱乐场所', w: 8, d: 6 },
      { name: '深夜前科同行', w: 6, d: 6 },
    ],
    visits: 1286,
  },
  suicide: {
    total: 123,
    education: 98,
    health: 35,
    police: 34,
    other: 23,
    activities: 122,
    participants: 45048,
    support: 364,
    warnVisit: { w: 6, d: 6 },
    jointDisp: 4,
    visits: 268,
  },
  /* 其他：入所监测 + 流入/出圈/本区预警 */
  other: {
    localIn: 46,
    baseIn: 18,
    warn: [
      { name: '流入预警', w: 5, d: 5 },
      { name: '出圈预警', w: 3, d: 3 },
      { name: '本区预警', w: 7, d: 6 },
    ],
  },
  trend: {
    months: ['1月', '2月', '3月', '4月', '5月', '6月'],
    sexual: [150, 225, 185, 300, 262, 362],
    suicide: [118, 175, 238, 205, 298, 338],
    crime: [78, 132, 108, 186, 158, 218],
    visits: [56, 72, 64, 88, 80, 102, 92, 116, 108, 124, 118, 136],
  },
}

export const TIP_MAP = {
  totalWcn: [
    '全量WCN',
    '全量WCN指：',
    ['户籍在松阳', '暂住登记在松阳', '学籍在松阳', '对接的全省盗窃类前科WCN'],
  ],
  local: [
    '生活在本地（含就读）',
    '生活在本地（含就读）指：',
    ['户籍在松阳', '暂住登记在松阳', '学籍在松阳的WCN'],
  ],
  localCrime: [
    '生活在本地前科（含就读）',
    '生活在本地前科（含就读）指：',
    ['户籍在松阳的前科WCN', '暂住登记在松阳的前科WCN', '学籍在松阳的前科WCN'],
  ],
  crimeStudent: ['在校生', '在校生指学籍在松阳的前科在校生', null],
}

export function metricValue(path) {
  return path.split('.').reduce((value, key) => value?.[key], dashboardData)
}
