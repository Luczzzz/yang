import { screenState } from './screenSync.js'
import { liveMetricValue } from './liveMetrics.js'

// 只有能由业务记录还原的指标才注册明细。人次展示活动记录，不虚构参与者名单。
const definitions = {
  'preventionSexual.total': ['people', '防性侵'],
  'crime.total': ['people', '防犯罪'],
  'suicide.total': ['people', '防自杀'],
  'other.total': ['people', '其他'],
  'preventionSexual.eduTotal': ['activities', '防性侵'],
  'suicide.activities': ['activities', '防自杀'],
  'suicide.participants': ['activities', '防自杀'],
  'suicide.visits': ['visits', '防自杀'],
}
const tables = {
  people: {
    title: '重点人员',
    columns: ['姓名（脱敏）', '性别', '年龄', '责任单位', '管控状态'],
    fields: ['maskedName', 'sex', 'age', 'unit', 'care'],
  },
  activities: {
    title: '宣教活动',
    columns: ['活动日期', '活动名称', '覆盖人次', '组织单位'],
    fields: ['date', 'name', 'count', 'unit'],
  },
  visits: {
    title: '走访记录',
    columns: ['走访日期', '走访对象（脱敏）', '走访方式', '走访结果'],
    fields: ['date', 'maskedName', 'method', 'outcome'],
  },
}

export function detailFor(path, overview = screenState.overview) {
  if (!Object.hasOwn(definitions, path)) return null
  const [type, category] = definitions[path]
  const records = overview?.details?.[type]
  const value = liveMetricValue(path, overview)
  if (!Array.isArray(records) || value == null || value <= 0) return null
  const table = tables[type]
  const rows = records
    .filter((record) => type === 'people'
      ? Array.isArray(record?.tags) && record.tags.includes(category)
      : record?.category === category)
    .map((record) => table.fields.map((key) => record[key]))
  if (rows.some((row) => row.some((cell) => typeof cell !== 'string' && !Number.isFinite(cell)))) return null
  const total = type === 'activities' && path !== 'suicide.activities' ? coverage(rows) : rows.length
  if (total !== value) return null
  return { title: `${category} · ${table.title}`, type, columns: table.columns, rows }
}

function coverage(rows) {
  return rows.reduce((sum, row) => sum + row[2], 0)
}

export const pageSize = 10
export function detailRows(detail, page, { kw = '', sex = '', st = '' }) {
  const keyword = kw.trim().toLowerCase()
  const matches = detail.rows.filter((row) =>
    (!sex || row[1] === sex) && (!st || row.at(-1) === st) &&
    (!keyword || row.some((cell) => String(cell).toLowerCase().includes(keyword))),
  )
  const start = (page - 1) * pageSize
  return {
    rows: matches.slice(start, start + pageSize),
    total: matches.length,
    participants: detail.type === 'activities' ? coverage(matches) : null,
    filtered: Boolean(keyword || sex || st),
  }
}
