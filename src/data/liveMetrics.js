import { screenState } from './screenSync.js'
import { metricValue } from './metrics.js'
import { automaticScreenKeys } from '../../shared/screen-data.ts'

const AUTO_KEYS = new Set(automaticScreenKeys)

/**
 * 大屏指标口径登记表。
 * 只有在此登记的指标才允许显示共享 API 的数值；其余一律回退到 metrics.js 的静态演示数据并标注“演示数据”。
 *
 * 登记原则（依据 .scratch/shared-backend-mysql/spec.md）：
 *   - 人员：后台“重点人员”按关注标签去重计数，一人多标签分别计入各标签。
 *   - 活动：后台“宣教活动”按业务维度的场次数与覆盖人次。
 *   - 走访：后台“走访记录”按业务维度的走访次数。
 * 全量人口、前科/受害人等旧细分、历史趋势、各类型预警处置对数在后台没有对应实体或口径，不得接入。
 */
const LIVE_METRICS = {
  /* 关注人员按标签去重计数：防性侵 / 防犯罪 / 防自杀 */
  'preventionSexual.total': (o) => o.people.byTag.sex,
  'crime.total': (o) => o.people.byTag.crime,
  'suicide.total': (o) => o.people.byTag.sui,
  /* 宣教活动覆盖人次（防性侵维度） */
  'preventionSexual.eduTotal': (o) => o.activities.byCategory.sex?.participants,
  /* 宣教活动场次与人次（防自杀维度） */
  'suicide.activities': (o) => o.activities.byCategory.sui?.count,
  'suicide.participants': (o) => o.activities.byCategory.sui?.participants,
  /* 走访记录次数（防犯罪 / 防自杀维度） */
  'crime.visits': (o) => o.visits.byCategory.crime,
  'suicide.visits': (o) => o.visits.byCategory.sui,
}

/* 悬停说明：把大屏标签对应的后台口径写清楚，避免与旧演示口径混淆 */
const LIVE_NOTES = {
  'preventionSexual.total': '重点人员按“防性侵”关注标签去重计数',
  'crime.total': '重点人员按“防犯罪”关注标签去重计数',
  'suicide.total': '重点人员按“防自杀”关注标签去重计数',
  'preventionSexual.eduTotal': '“防性侵”业务维度的宣教活动覆盖人次',
  'suicide.activities': '“防自杀”业务维度的宣教活动场次',
  'suicide.participants': '“防自杀”业务维度的宣教活动覆盖人次',
  'crime.visits': '“防犯罪”业务维度的走访记录次数',
  'suicide.visits': '“防自杀”业务维度的走访记录次数',
}
export function liveMetricNote(path) {
  return LIVE_NOTES[path] ?? null
}

/** 共享 API 支持的指标值；接口缺失该字段时返回 null */
export function liveMetricValue(path, overview = screenState.overview) {
  const read = LIVE_METRICS[path]
  if (!read || !overview) return null
  try {
    const value = read(overview)
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

/** 人工维护的大屏数值；没有维护数据或该字段缺失时返回 null */
export function manualMetricValue(path, overview = screenState.overview) {
  if (AUTO_KEYS.has(path)) return null
  const values = overview?.manualData?.values
  if (!values || typeof values !== 'object') return null
  const value = values[path]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** 取指标数值与来源：自动业务（shared）> 人工维护（manual）> 静态演示（demo） */
export function resolveMetric(path, overview = screenState.overview) {
  const shared = liveMetricValue(path, overview)
  if (shared != null) return { value: shared, source: 'shared' }
  const manual = manualMetricValue(path, overview)
  if (manual != null) return { value: manual, source: 'manual' }
  return { value: metricValue(path), source: 'demo' }
}

/** 指标来源：shared（自动业务）| manual（人工维护）| demo（静态演示数据） */
export function metricSource(path, overview = screenState.overview) {
  return resolveMetric(path, overview).source
}

export const SOURCE_LABELS = Object.freeze({
  shared: '共享数据',
  manual: '人工维护',
  demo: '演示数据',
})
const SOURCE_SHORT = { shared: '共享', manual: '人工', demo: '演示' }
const SOURCE_KEYS = ['shared', 'manual', 'demo']

/** 汇总多个指标来源，生成分组/单元格的来源标签 */
export function summarizeSources(sources = []) {
  const counts = { shared: 0, manual: 0, demo: 0 }
  for (const source of sources) if (counts[source] != null) counts[source] += 1
  const present = SOURCE_KEYS.filter((key) => counts[key] > 0)
  const source = present.length === 1 ? present[0] : present.length > 1 ? 'mixed' : 'demo'
  const label =
    source === 'mixed'
      ? present.map((key) => `${SOURCE_SHORT[key]} ${counts[key]}`).join(' · ')
      : SOURCE_LABELS[source]
  return { source, counts, label }
}

/** 汇总一组指标项（每项可能已是 mixed）的来源标签 */
export function summarizeSourceItems(sources = []) {
  const counts = { shared: 0, manual: 0, demo: 0 }
  let mixed = 0
  for (const source of sources) {
    if (counts[source] != null) counts[source] += 1
    else if (source === 'mixed') mixed += 1
  }
  const present = SOURCE_KEYS.filter((key) => counts[key] > 0)
  if (!mixed && present.length === 1) {
    return { source: present[0], counts, label: SOURCE_LABELS[present[0]] }
  }
  if (!mixed && present.length === 0) {
    return { source: 'demo', counts, label: SOURCE_LABELS.demo }
  }
  const parts = present.map((key) => `${SOURCE_SHORT[key]} ${counts[key]}`)
  if (mixed) parts.push(`混合 ${mixed}`)
  return { source: 'mixed', counts, label: parts.join(' · ') }
}
