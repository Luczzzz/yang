import test from 'node:test'
import assert from 'node:assert/strict'
import { analytics, months, resolveAnalytics } from '../src/data/analytics.js'

const overview = {
  manualData: {
    values: {
      'analytics.sex.case.current.0': 910,
      'analytics.sex.case.previous.5': 820,
      'analytics.sex.warn.warn.2': 42,
      'analytics.sex.warn.handled.2': 33,
      'analytics.sex.warn.previous.5': 21,
    },
    updatedAt: '2026-09-22T06:00:00.000Z',
  },
}

test('专题趋势由 manualData 覆盖并回退静态值，序列标注混合来源', () => {
  const base = analytics.sex
  const resolved = resolveAnalytics('sex', overview)
  assert.equal(resolved.mode, 'single')
  assert.deepEqual(resolved.case.chart.series[0].data, [910, 18, 15, 22, 19, 26])
  assert.deepEqual(resolved.case.chart.series[1].data, [10, 14, 16, 18, 17, 820])
  assert.deepEqual(resolved.warn.chart.series[0].data, [18, 22, 42, 24, 21, 16])
  assert.deepEqual(resolved.warn.chart.series[1].data, [16, 20, 33, 22, 20, 16])
  assert.deepEqual(resolved.warn.chart.series[2].data, [15, 18, 19, 21, 20, 21])
  assert.equal(resolved.case.source, 'mixed')
  assert.equal(resolved.warn.source, 'mixed')
  assert.equal(resolved.case.title, base.case.title)
  assert.equal(resolved.warn.title, base.warn.title)
  assert.deepEqual(months, ['1月', '2月', '3月', '4月', '5月', '6月'])
  /* 不修改静态演示数据 */
  assert.equal(analytics.sex.case.current[0], 12)
  assert.equal(analytics.sex.warn.warn[2], 20)
})

test('没有 manualData 时趋势标注演示且序列保持原静态值', () => {
  const resolved = resolveAnalytics('crime', { manualData: null })
  assert.equal(resolved.case.source, 'demo')
  assert.equal(resolved.warn.source, 'demo')
  assert.deepEqual(resolved.case.chart.series[0].data, analytics.crime.case.current)
  assert.deepEqual(resolved.warn.chart.series[2].data, analytics.crime.warn.previous)
  assert.notEqual(resolved.case.chart.series[0].data, analytics.crime.case.current)
})

test('基本情况展示三个场景的预警与案件趋势，未知维度回退基本情况', () => {
  const resolved = resolveAnalytics('all', { manualData: null })
  assert.equal(resolved.mode, 'overview')
  assert.deepEqual(
    resolved.warn.chart.series.map((s) => s.name),
    ['防性侵', '防自杀', '防犯罪'],
  )
  assert.deepEqual(
    resolved.case.chart.series.map((s) => s.name),
    ['防性侵', '防自杀', '防犯罪'],
  )
  assert.equal(resolved.warn.source, 'demo')
  const partially = {
    manualData: { values: { 'analytics.sui.case.current.0': 77 }, updatedAt: '' },
  }
  const partial = resolveAnalytics('all', partially)
  assert.equal(partial.case.source, 'mixed')
  assert.equal(partial.warn.source, 'demo')
  assert.equal(partial.case.chart.series[1].data[0], 77)
  const unknown = resolveAnalytics('unknown', { manualData: null })
  assert.equal(unknown.mode, 'overview')
  assert.deepEqual(unknown.warn.chart.series, resolved.warn.chart.series)
})

test('默认趋势有升有降，三个专题一个同比上升一个同比下降', () => {
  const hasBoth = (series) =>
    series.some((v, i) => i > 0 && v > series[i - 1]) &&
    series.some((v, i) => i > 0 && v < series[i - 1])
  for (const dim of ['sex', 'sui', 'crime']) {
    const resolved = resolveAnalytics(dim, { manualData: null })
    assert.ok(resolved.case.kpis[1].cls.up, `${dim} 案件趋势同比上升`)
    assert.ok(resolved.warn.kpis[2].cls.down, `${dim} 预警趋势同比下降`)
    assert.ok(hasBoth(resolved.case.chart.series[0].data), `${dim} 本案曲线有升有降`)
    assert.ok(hasBoth(resolved.warn.chart.series[0].data), `${dim} 本年预警曲线有升有降`)
  }
})
