// Fixed dashboard maintenance contract shared by the API and the admin app.
export type ScreenField = {
  key: string
  group: string
  label: string
  value: number
  kind: 'count' | 'latitude' | 'longitude'
}
export type ScreenImportBatch = {
  id: string
  type: '基础数据' | '问卷模板'
  fileName: string
  importedAt: string
  importedBy: { id: string; name: string }
  totalRows: number
  importedCount: number
  skippedCount: number
  errorCount: number
  versionId?: string
}
export type ScreenDataState = {
  values: Record<string, number>
  updatedAt: string
  updatedBy: { id: string; name: string } | null
  batches: ScreenImportBatch[]
}
export function emptyScreenData(): ScreenDataState {
  return { values: {}, updatedAt: '', updatedBy: null, batches: [] }
}

export const automaticScreenKeys = [
  'preventionSexual.total', 'crime.total', 'suicide.total',
  'preventionSexual.eduTotal', 'suicide.activities', 'suicide.participants',
  'crime.visits', 'suicide.visits'
] as const

const fields: ScreenField[] = []
function count(group: string, key: string, label: string, value: number) {
  fields.push({ group, key, label, value, kind: 'count' })
}
function counts(group: string, prefix: string, entries: [string, string, number][]) {
  for (const [key, label, value] of entries) count(group, `${prefix}.${key}`, label, value)
}
counts('基础情况', 'basic', [
  ['totalWcn', '全量人员', 293368], ['local', '生活在本地', 22398],
  ['localStudent', '本地在校生', 22213], ['localNonStudent', '本地非在校生', 185],
  ['other', '其他人员', 290970], ['localCrime', '本地前科人员', 298],
  ['localHousehold', '本地户籍前科人员', 256], ['inflow', '流入前科人员', 42],
  ['crimeStudent', '前科在校生', 198], ['crimeNonStudent', '前科非在校生', 100]
])
counts('防性侵', 'preventionSexual', [
  ['victim', '性侵受害人', 235], ['offender', '性侵行为人', 156],
  ['highRiskLove', '高风险恋爱', 234], ['other', '其他关注', 134],
  ['eduFemale', '女学生宣教人次', 1198], ['eduMale', '男学生宣教人次', 999],
  ['keyTalk', '约谈异常交往', 15], ['keyClue', '预警线索处置', 21]
])
counts('防犯罪', 'crime', [
  ['previous', '前科人员', 356], ['theft', '盗窃', 234], ['fight', '打架', 34],
  ['drugs', '吸毒', 33], ['prostitution', '卖淫嫖娼', 23], ['idle', '闲散人员', 8],
  ['dropout', '失学辍学', 6], ['help.care', '观护帮教', 365], ['help.back', '控辍保学', 2],
  ['help.revisit', '回访帮扶', 9], ['help.school', '专门学校', 1]
])
counts('防自杀', 'suicide', [
  ['education', '教育局报送', 98], ['health', '卫健数据分析', 35], ['police', '涉未自杀警情', 34],
  ['other', '其他渠道排摸', 23], ['support', '高风险学生帮扶', 364],
  ['warnVisit.w', '异常就诊预警数', 6], ['warnVisit.d', '异常就诊处置数', 6],
  ['jointDisp', '排摸联动处置', 4]
])
counts('其他', 'other', [['localIn', '本地入所', 46], ['baseIn', '底库入所', 18]])
for (const [group, prefix, pairs] of [
  ['防性侵', 'preventionSexual', [['旅馆混住登记', 6, 6], ['频繁出入娱乐场所', 8, 6], ['深夜前科同行', 9, 9]]],
  ['防犯罪', 'crime', [['异常聚集', 8, 6], ['频繁出入娱乐场所', 8, 6], ['深夜前科同行', 6, 6]]],
  ['其他', 'other', [['流入预警', 5, 5], ['出圈预警', 3, 3], ['本区预警', 7, 6]]]
] as [string, string, [string, number, number][]][]) {
  pairs.forEach(([label, w, d], i) => {
    count(group, `${prefix}.warn.${i}.w`, `${label} · 预警`, w)
    count(group, `${prefix}.warn.${i}.d`, `${label} · 处置`, d)
  })
}

const trendDefaults: [string, string, number[][]][] = [
  ['all', '全局概览', [[1020,1090,1140,1195,1248,1290],[890,945,992,1040,1085,1128],[31,40,46,53,61,66],[25,33,39,45,53,59],[25,31,37,43,50,57]]],
  ['sex', '防性侵', [[88,121,149,178,214,235],[72,96,121,145,170,198],[12,15,17,19,22,23],[10,13,15,17,20,21],[10,12,14,16,18,20]]],
  ['sui', '防自杀', [[78,89,98,107,115,123],[70,81,90,98,107,116],[2,3,4,4,5,6],[2,3,4,4,5,6],[1,2,2,3,4,5]]],
  ['crime', '防犯罪', [[230,265,288,310,334,356],[205,232,255,275,297,318],[11,14,16,19,21,22],[8,10,12,14,16,18],[9,11,13,15,17,19]]],
  ['other', '其他', [[28,32,35,39,43,46],[25,28,31,34,37,41],[6,8,9,11,13,15],[5,7,8,10,12,14],[5,6,8,9,11,13]]]
]
const seriesKeys = ['growth.current', 'growth.previous', 'warn.warn', 'warn.handled', 'warn.previous']
const seriesNames = ['本年人员', '上年人员', '本年预警', '已处置', '上年预警']
for (const [dim, label, series] of trendDefaults) {
  series.forEach((values, s) => values.forEach((value, month) =>
    count(`历史趋势 · ${label}`, `analytics.${dim}.${seriesKeys[s]}.${month}`, `${month + 1}月 · ${seriesNames[s]}`, value)
  ))
}

// Fixed display locations, not associated with any real person or business alert.
export const screenMapPoints = [
  ['sex', '旅馆混住登记', 28.45,119.485], ['sex','频繁出入娱乐场所',28.465,119.58],
  ['sex','深夜前科同行',28.34,119.56], ['sex','旅馆混住登记',28.418,119.487],
  ['sex','频繁出入娱乐场所',28.552,119.5], ['sex','深夜前科同行',28.4,119.672],
  ['crime','异常聚集',28.418,119.487], ['crime','频繁出入娱乐场所',28.565,119.462],
  ['crime','深夜前科同行',28.45,119.485], ['crime','异常聚集',28.487,119.492],
  ['crime','频繁出入娱乐场所',28.3,119.3], ['sui','异常就诊预警',28.45,119.485],
  ['sui','异常就诊预警',28.4,119.672], ['sui','异常就诊预警',28.34,119.56],
  ['sui','异常就诊预警',28.36,119.24], ['other','流入预警',28.36,119.24],
  ['other','出圈预警',28.3,119.3], ['other','本区预警',28.45,119.485],
  ['other','流入预警',28.487,119.492]
].map(([category, label, lat, lng], i) => ({
  category: category as string, label: `${i + 1} · ${label}`, lat: lat as number, lng: lng as number
}))
screenMapPoints.forEach((point, i) => {
  fields.push({ key: `map.points.${i}.lat`, group: '地图点位', label: `${point.label} · 纬度`, value: point.lat, kind: 'latitude' })
  fields.push({ key: `map.points.${i}.lng`, group: '地图点位', label: `${point.label} · 经度`, value: point.lng, kind: 'longitude' })
})
export const screenFields: readonly ScreenField[] = fields
const fieldByKey = new Map(screenFields.map(field => [field.key, field]))
export function screenValues(values: Record<string, number> = {}): Record<string, number> {
  return Object.fromEntries(screenFields.map(field => [field.key, values[field.key] ?? field.value]))
}
export function previewScreenRows(input: unknown) {
  if (!Array.isArray(input) || input.length === 0 || input.length > screenFields.length) {
    throw new Error(`请提供 1 至 ${screenFields.length} 行基础数据`)
  }
  const seen = new Set<string>()
  const rows = input.map((raw: unknown, index) => {
    const item = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
    const key = typeof item.key === 'string' ? item.key.trim() : ''
    const field = fieldByKey.get(key)
    const value = item.value
    let message = ''
    if (!field) message = '项目不可人工维护或项目编号无效'
    else if (seen.has(key)) message = '同一文件中项目编号重复'
    else if (typeof value !== 'number' || !Number.isFinite(value)) message = '数值必须是有效数字'
    else if (field.kind === 'count' && (!Number.isSafeInteger(value) || value < 0)) message = '数量必须是非负安全整数'
    else if (field.kind === 'latitude' && (value < -90 || value > 90)) message = '纬度须在 -90 至 90 之间'
    else if (field.kind === 'longitude' && (value < -180 || value > 180)) message = '经度须在 -180 至 180 之间'
    seen.add(key)
    return { row: Number.isSafeInteger(item.rowNumber) && (item.rowNumber as number) > 0 ? item.rowNumber as number : index + 2, key, label: field?.label ?? key, value: typeof value === 'number' ? value : null,
      status: message ? '错误' as const : '可导入' as const, message: message || '校验通过' }
  })
  const errors = rows.filter(row => row.status === '错误').length
  return { rows, summary: { total: rows.length, importable: rows.length - errors, errors } }
}
