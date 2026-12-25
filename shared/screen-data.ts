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
  'preventionSexual.total', 'crime.total', 'suicide.total', 'other.total',
  'preventionSexual.eduTotal', 'suicide.activities', 'suicide.participants',
  'suicide.visits'
] as const

const fields: ScreenField[] = []
function count(group: string, key: string, label: string, value: number) {
  fields.push({ group, key, label, value, kind: 'count' })
}
function counts(group: string, prefix: string, entries: [string, string, number][]) {
  for (const [key, label, value] of entries) count(group, `${prefix}.${key}`, label, value)
}
counts('基本情况', 'basic', [
  ['student', '在校生', 33478], ['dropout', '失学辍学学生', 42], ['returned', '已劝返', 2],
  ['nonStudent', '非在校生', 0], ['localCrime', '本地前科人员', 298],
  ['serious', '严重不良未成年人', 124], ['care', '观护生', 10], ['careTotal', '观护生累计', 12],
  ['specialSchool', '专门学校学生', 0], ['specialSchoolTotal', '专门学校学生累计', 0]
])
counts('防性侵', 'preventionSexual', [
  ['eduFemale', '女学生宣教人次', 142], ['eduMale', '男学生宣教人次', 120],
  ['keyTalk', '约谈异常交往', 15], ['keyClue', '预警线索处置', 21],
  ['suspectTalk', '约谈可疑校外人员数', 0],
  ['joint.month', '协同处置月内数量', 0], ['joint.total', '协同处置累计数量', 0]
])
counts('防犯罪', 'crime', [
  ['dropout', '失学辍学', 6], ['idle', '初中毕业闲散', 8], ['previous', '前科人员', 356],
  ['help.care', '观护帮教', 365], ['help.back', '控辍保学', 2],
  ['help.revisit', '回访帮扶', 9], ['help.school', '专门学校', 1],
  ['link.first', '联动管控校外闲散人员 · 第一次', 0],
  ['link.second', '联动管控校外闲散人员 · 第二次', 0],
  ['link.third', '联动管控校外闲散人员 · 第三次', 0]
])
counts('防自杀', 'suicide', [
  ['education', '教育局报送', 98], ['health', '卫健数据分析', 35], ['police', '涉未自杀警情', 34],
  ['other', '其他渠道排摸', 23], ['support', '高风险学生帮扶', 364],
  ['warnVisit.w', '异常就诊预警数', 6], ['warnVisit.d', '异常就诊处置数', 6],
  ['jointDisp', '排摸联动处置', 4],
  ['joint.month', '协同处置月内数量', 0], ['joint.total', '协同处置累计数量', 0]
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

export const trendDefaults: [string, string, number[][]][] = [
  ['sex', '防性侵', [[22,19,17,14,12,9],[26,24,21,19,17,15],[18,22,20,24,21,16],[16,20,18,22,20,16],[15,18,19,21,20,19]]],
  ['sui', '防自杀', [[14,12,11,9,7,6],[18,16,14,13,11,9],[14,17,15,18,13,9],[12,15,13,16,12,9],[13,15,16,17,14,12]]],
  ['crime', '防犯罪', [[34,30,27,23,20,16],[38,36,33,30,26,23],[24,29,26,30,25,17],[20,25,22,27,23,16],[22,26,27,28,24,20]]],
  ['other', '其他', [[12,11,9,8,6,4],[15,14,13,11,10,8],[8,11,9,12,10,7],[7,9,8,10,9,7],[8,10,10,11,9,8]]]
]
const seriesKeys = ['case.current', 'case.previous', 'warn.warn', 'warn.handled', 'warn.previous']
const seriesNames = ['本年案件', '上年案件', '本年预警', '已处置', '上年预警']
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
