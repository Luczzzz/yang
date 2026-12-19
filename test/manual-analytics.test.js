import test from 'node:test'
import assert from 'node:assert/strict'
import { analytics, months, resolveAnalytics } from '../src/data/analytics.js'

const overview = {
  manualData: {
    values: {
      'analytics.sex.growth.current.0': 910,
      'analytics.sex.growth.previous.5': 820,
      'analytics.sex.warn.warn.2': 42,
      'analytics.sex.warn.handled.2': 33,
      'analytics.sex.warn.previous.5': 21,
    },
    updatedAt: '2026-09-22T06:00:00.000Z',
  },
}

test('BusinessPanel 所有 analytics 序列由 manualData 覆盖并回退静态值', () => {
  const base = analytics.sex
  const resolved = resolveAnalytics('sex', overview)
  assert.deepEqual(resolved.growth.current, [910, 121, 149, 178, 214, 235])
  assert.deepEqual(resolved.growth.previous, [72, 96, 121, 145, 170, 820])
  assert.deepEqual(resolved.warn.warn, [12, 15, 42, 19, 22, 23])
  assert.deepEqual(resolved.warn.handled, [10, 13, 33, 17, 20, 21])
  assert.deepEqual(resolved.warn.previous, [10, 12, 14, 16, 18, 21])
  assert.equal(resolved.growth.source, 'manual')
  assert.equal(resolved.warn.source, 'manual')
  assert.equal(resolved.growth.title, base.growth.title)
  assert.deepEqual(months, ['1月', '2月', '3月', '4月', '5月', '6月'])
  /* 不修改静态演示数据 */
  assert.equal(analytics.sex.growth.current[0], 88)
  assert.equal(analytics.sex.warn.warn[2], 17)
})

test('没有 manualData 时 analytics 标注演示且序列保持原静态值', () => {
  const resolved = resolveAnalytics('crime', { manualData: null })
  assert.equal(resolved.growth.source, 'demo')
  assert.equal(resolved.warn.source, 'demo')
  assert.deepEqual(resolved.growth.current, analytics.crime.growth.current)
  assert.deepEqual(resolved.warn.previous, analytics.crime.warn.previous)
  assert.notEqual(resolved.growth.current, analytics.crime.growth.current)
})

test('仅部分图表有人工值时按图表标注来源，未知维度回退全局概览', () => {
  const partially = {
    manualData: {
      values: { 'analytics.sui.growth.current.0': 77 },
      updatedAt: '',
    },
  }
  const resolved = resolveAnalytics('sui', partially)
  assert.equal(resolved.growth.source, 'manual')
  assert.equal(resolved.warn.source, 'demo')
  assert.equal(resolved.growth.current[0], 77)
  assert.deepEqual(resolved.warn.warn, analytics.sui.warn.warn)
  const fallback = resolveAnalytics('unknown', overview)
  assert.deepEqual(fallback.growth.current, analytics.all.growth.current)
  assert.equal(fallback.growth.source, 'demo')
})
