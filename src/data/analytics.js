import { screenState } from './screenSync.js'

/* 右侧趋势图演示数据：本年/上年同期曲线，用于计算同比、环比 */
export const months = ['1月', '2月', '3月', '4月', '5月', '6月']

export const analytics = {
  all: {
    growth: {
      title: '风险关注人员增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [1020, 1090, 1140, 1195, 1248, 1290],
      previous: [890, 945, 992, 1040, 1085, 1128],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [31, 40, 46, 53, 61, 66],
      handled: [25, 33, 39, 45, 53, 59],
      previous: [25, 31, 37, 43, 50, 57],
    },
  },
  sex: {
    growth: {
      title: '性侵受害人增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [88, 121, 149, 178, 214, 235],
      previous: [72, 96, 121, 145, 170, 198],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [12, 15, 17, 19, 22, 23],
      handled: [10, 13, 15, 17, 20, 21],
      previous: [10, 12, 14, 16, 18, 20],
    },
  },
  sui: {
    growth: {
      title: '关注人员增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [78, 89, 98, 107, 115, 123],
      previous: [70, 81, 90, 98, 107, 116],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [2, 3, 4, 4, 5, 6],
      handled: [2, 3, 4, 4, 5, 6],
      previous: [1, 2, 2, 3, 4, 5],
    },
  },
  crime: {
    growth: {
      title: '前科人员增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [230, 265, 288, 310, 334, 356],
      previous: [205, 232, 255, 275, 297, 318],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [11, 14, 16, 19, 21, 22],
      handled: [8, 10, 12, 14, 16, 18],
      previous: [9, 11, 13, 15, 17, 19],
    },
  },
  other: {
    growth: {
      title: '本地入所增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [28, 32, 35, 39, 43, 46],
      previous: [25, 28, 31, 34, 37, 41],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [6, 8, 9, 11, 13, 15],
      handled: [5, 7, 8, 10, 12, 14],
      previous: [5, 6, 8, 9, 11, 13],
    },
  },
}


const CHART_SERIES = {
  growth: [
    ['current', 'growth.current'],
    ['previous', 'growth.previous'],
  ],
  warn: [
    ['warn', 'warn.warn'],
    ['handled', 'warn.handled'],
    ['previous', 'warn.previous'],
  ],
}

function resolveChart(base, values, dim, chart) {
  let manual = 0
  let total = 0
  const chartData = { ...base }
  for (const [prop, suffix] of CHART_SERIES[chart]) {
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
    chartData[prop] = series
  }
  chartData.source = manual === total ? 'manual' : manual > 0 ? 'mixed' : 'demo'
  return chartData
}

/** 右侧趋势图取数：人工维护值按字段覆盖静态演示值，月份沿用现有 1-6 月 */
export function resolveAnalytics(dim, overview = screenState.overview) {
  const key = Object.hasOwn(analytics, dim) ? dim : 'all'
  const base = analytics[key]
  const values = overview?.manualData?.values
  return {
    ...base,
    growth: resolveChart(base.growth, values, key, 'growth'),
    warn: resolveChart(base.warn, values, key, 'warn'),
  }
}
