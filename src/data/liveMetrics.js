import { screenState } from './screenSync.js'
import { metricValue } from './metrics.js'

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
export function liveMetricValue(path) {
  const read = LIVE_METRICS[path]
  if (!read || !screenState.overview) return null
  try {
    const value = read(screenState.overview)
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

/** 指标来源：shared（共享 API）或 demo（静态演示数据） */
export function metricSource(path) {
  return liveMetricValue(path) == null ? 'demo' : 'shared'
}

/** 取指标数值与来源，供 Metric 组件渲染 */
export function resolveMetric(path) {
  const shared = liveMetricValue(path)
  if (shared != null) return { value: shared, source: 'shared' }
  return { value: metricValue(path), source: 'demo' }
}
