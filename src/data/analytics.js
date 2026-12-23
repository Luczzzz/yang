import { screenState } from './screenSync.js'

/* 右侧趋势图：1-6 月，各专题分别维护预警与案件两组序列 */
export const months = ['1月', '2月', '3月', '4月', '5月', '6月']

export const SCENARIOS = [
  { dim: 'sex', name: '防性侵', color: '#B47CFF' },
  { dim: 'sui', name: '防自杀', color: '#FF6B8A' },
  { dim: 'crime', name: '防犯罪', color: '#FFC53D' },
]

export const analytics = {
  sex: {
    case: {
      title: '案件趋势',
      currentName: '本年案件',
      previousName: '上年案件',
      current: [12, 18, 15, 22, 19, 26],
      previous: [10, 14, 16, 18, 17, 21],
    },
    warn: {
      title: '预警趋势',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [18, 22, 20, 24, 21, 16],
      handled: [16, 20, 18, 22, 20, 16],
      previous: [15, 18, 19, 21, 20, 19],
    },
  },
  sui: {
    case: {
      title: '案件趋势',
      currentName: '本年案件',
      previousName: '上年案件',
      current: [8, 12, 10, 15, 13, 18],
      previous: [7, 9, 11, 12, 14, 15],
    },
    warn: {
      title: '预警趋势',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [14, 17, 15, 18, 13, 9],
      handled: [12, 15, 13, 16, 12, 9],
      previous: [13, 15, 16, 17, 14, 12],
    },
  },
  crime: {
    case: {
      title: '案件趋势',
      currentName: '本年案件',
      previousName: '上年案件',
      current: [22, 28, 26, 34, 30, 38],
      previous: [20, 24, 26, 28, 31, 33],
    },
    warn: {
      title: '预警趋势',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [24, 29, 26, 30, 25, 17],
      handled: [20, 25, 22, 27, 23, 16],
      previous: [22, 26, 27, 28, 24, 20],
    },
  },
  other: {
    case: {
      title: '案件趋势',
      currentName: '本年案件',
      previousName: '上年案件',
      current: [10, 13, 11, 15, 12, 14],
      previous: [9, 11, 12, 13, 12, 15],
    },
    warn: {
      title: '预警趋势',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [8, 11, 9, 12, 10, 7],
      handled: [7, 9, 8, 10, 9, 7],
      previous: [8, 10, 10, 11, 9, 8],
    },
  },
}

const SERIES_KEYS = {
  case: [
    ['current', 'case.current'],
    ['previous', 'case.previous'],
  ],
  warn: [
    ['warn', 'warn.warn'],
    ['handled', 'warn.handled'],
    ['previous', 'warn.previous'],
  ],
}

function sourceOf(manual, total) {
  return manual === total ? 'manual' : manual > 0 ? 'mixed' : 'demo'
}

function resolveSeries(dim, chart, values) {
  const base = analytics[dim][chart]
  const out = { ...base }
  let manual = 0
  let total = 0
  for (const [prop, suffix] of SERIES_KEYS[chart]) {
    const series = []
    base[prop].forEach((fallback, month) => {
      const raw = values?.[`analytics.${dim}.${suffix}.${month}`]
      total++
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        manual++
        series.push(raw)
      } else {
        series.push(fallback)
      }
    })
    out[prop] = series
  }
  return { ...out, manual, total }
}

const pct = (cur, prev) => (prev ? (cur - prev) / prev : 0)
export const pctText = (v) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`
export const trendClass = (v) => ({ up: v > 0, down: v < 0, flat: v === 0 })
const sum = (list) => list.reduce((total, value) => total + value, 0)

function kpisForCase(latest, previousLast, previousMonth) {
  const yoy = pct(latest, previousLast)
  const mom = pct(latest, previousMonth)
  return [
    { label: '本月', text: String(latest), unit: '件' },
    { label: '同比', text: pctText(yoy), unit: '', cls: trendClass(yoy) },
    { label: '环比', text: pctText(mom), unit: '', cls: trendClass(mom) },
  ]
}

function kpisForWarn(latest, handled, previousLast, previousMonth) {
  const yoy = pct(latest, previousLast)
  const mom = pct(latest, previousMonth)
  return [
    { label: '本月预警', text: String(latest), unit: '条' },
    { label: '已处置', text: String(handled), unit: '条' },
    { label: '同比', text: pctText(yoy), unit: '', cls: trendClass(yoy) },
    { label: '环比', text: pctText(mom), unit: '', cls: trendClass(mom) },
  ]
}

function singleCharts(dim, values) {
  const c = resolveSeries(dim, 'case', values)
  const w = resolveSeries(dim, 'warn', values)
  return {
    mode: 'single',
    dim,
    warn: {
      title: w.title,
      source: sourceOf(w.manual, w.total),
      chart: {
        categories: months,
        series: [
          { name: w.warnName, data: w.warn, color: '#ffc53d', area: true },
          { name: w.handledName, data: w.handled, color: '#36cfc9' },
          { name: w.previousName, data: w.previous, color: '#8fb6d9', dashed: true },
        ],
      },
      kpis: kpisForWarn(w.warn.at(-1), w.handled.at(-1), w.previous.at(-1), w.warn.at(-2)),
    },
    case: {
      title: c.title,
      source: sourceOf(c.manual, c.total),
      chart: {
        categories: months,
        series: [
          { name: c.currentName, data: c.current, color: '#4fc3ff', area: true },
          { name: c.previousName, data: c.previous, color: '#8fb6d9', dashed: true },
        ],
      },
      kpis: kpisForCase(c.current.at(-1), c.previous.at(-1), c.current.at(-2)),
    },
  }
}

function overviewCharts(values) {
  const parts = SCENARIOS.map((scene) => ({
    ...scene,
    case: resolveSeries(scene.dim, 'case', values),
    warn: resolveSeries(scene.dim, 'warn', values),
  }))
  const warnManual = parts.reduce((n, p) => n + p.warn.manual, 0)
  const warnTotal = parts.reduce((n, p) => n + p.warn.total, 0)
  const caseManual = parts.reduce((n, p) => n + p.case.manual, 0)
  const caseTotal = parts.reduce((n, p) => n + p.case.total, 0)
  const warnLatest = sum(parts.map((p) => p.warn.warn.at(-1)))
  const warnHandled = sum(parts.map((p) => p.warn.handled.at(-1)))
  const warnPrev = sum(parts.map((p) => p.warn.previous.at(-1)))
  const warnPrevMonth = sum(parts.map((p) => p.warn.warn.at(-2)))
  const caseLatest = sum(parts.map((p) => p.case.current.at(-1)))
  const casePrev = sum(parts.map((p) => p.case.previous.at(-1)))
  const casePrevMonth = sum(parts.map((p) => p.case.current.at(-2)))
  return {
    mode: 'overview',
    dim: 'all',
    warn: {
      title: '预警趋势',
      source: sourceOf(warnManual, warnTotal),
      chart: {
        categories: months,
        series: parts.map((p) => ({ name: p.name, data: p.warn.warn, color: p.color })),
      },
      kpis: kpisForWarn(warnLatest, warnHandled, warnPrev, warnPrevMonth),
    },
    case: {
      title: '案件趋势',
      source: sourceOf(caseManual, caseTotal),
      chart: {
        categories: months,
        series: parts.map((p) => ({ name: p.name, data: p.case.current, color: p.color })),
      },
      kpis: kpisForCase(caseLatest, casePrev, casePrevMonth),
    },
  }
}

/**
 * 右侧趋势图取数：人工维护值按字段覆盖静态演示值。
 * 基本情况（all）展示三个场景（防性侵/防自杀/防犯罪）的预警与案件趋势；
 * 三个场景与「其他」专题各展示本专题的预警趋势与案件趋势。
 */
export function resolveAnalytics(dim, overview = screenState.overview) {
  const values = overview?.manualData?.values
  if (dim !== 'all' && Object.hasOwn(analytics, dim)) return singleCharts(dim, values)
  return overviewCharts(values)
}
