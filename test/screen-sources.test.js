import test from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveMetric,
  metricSource,
  summarizeSources,
  SOURCE_LABELS,
} from '../src/data/liveMetrics.js'
import { screenState } from '../src/data/screenSync.js'
import { dashboardData } from '../src/data/metrics.js'

const overview = {
  people: { byTag: { crime: 7 } },
  activities: { byCategory: {} },
  visits: { byCategory: {} },
  manualData: {
    values: {
      'basic.student': 310000,
      'preventionSexual.warn.0.w': 11,
      'preventionSexual.warn.0.d': 9,
      'crime.total': 999,
    },
    updatedAt: '2026-09-22T06:00:00.000Z',
  },
}

test('liveMetrics 优先自动业务，其次人工维护，最后静态演示', () => {
  assert.deepEqual(resolveMetric('crime.total', overview), { value: 7, source: 'shared' })
  assert.deepEqual(resolveMetric('basic.student', overview), { value: 310000, source: 'manual' })
  assert.deepEqual(resolveMetric('basic.nonStudent', overview), {
    value: dashboardData.basic.nonStudent,
    source: 'demo',
  })
  assert.deepEqual(resolveMetric('crime.total', { ...overview, people: { byTag: {} } }), {
    value: dashboardData.crime.total,
    source: 'demo',
  })
  assert.equal(metricSource('preventionSexual.warn.0.w', overview), 'manual')
  assert.equal(metricSource('preventionSexual.warn.0.d', overview), 'manual')
  assert.equal(metricSource('preventionSexual.warn.1.w', overview), 'demo')
})

test('没有 manualData 时保持明确演示模式', () => {
  const noManual = { ...overview, manualData: null }
  assert.deepEqual(resolveMetric('basic.student', noManual), {
    value: dashboardData.basic.student,
    source: 'demo',
  })
  assert.equal(metricSource('basic.student', noManual), 'demo')
})

test('默认从 screenState.overview 读取人工维护数据', () => {
  const previous = screenState.overview
  try {
    screenState.overview = overview
    assert.deepEqual(resolveMetric('basic.student'), { value: 310000, source: 'manual' })
  } finally {
    screenState.overview = previous
  }
})

test('来源汇总标签准确区分共享、人工维护、演示与混合', () => {
  assert.equal(SOURCE_LABELS.shared, '共享数据')
  assert.equal(SOURCE_LABELS.manual, '人工维护')
  assert.equal(SOURCE_LABELS.demo, '演示数据')
  assert.deepEqual(summarizeSources(['shared', 'shared']), {
    source: 'shared',
    counts: { shared: 2, manual: 0, demo: 0 },
    label: '共享数据',
  })
  const mixed = summarizeSources(['shared', 'manual', 'demo', 'manual'])
  assert.equal(mixed.source, 'mixed')
  assert.deepEqual(mixed.counts, { shared: 1, manual: 2, demo: 1 })
  assert.equal(mixed.label, '共享 1 · 人工 2 · 演示 1')
})

import { summarizeSourceItems } from '../src/data/liveMetrics.js'

test('分组内多个指标（含成对字段）来源汇总准确', () => {
  assert.deepEqual(summarizeSourceItems(['manual', 'manual']), {
    source: 'manual',
    counts: { shared: 0, manual: 2, demo: 0 },
    label: '人工维护',
  })
  const mixed = summarizeSourceItems(['manual', 'manual', 'shared'])
  assert.equal(mixed.source, 'mixed')
  assert.equal(mixed.label, '共享 1 · 人工 2')
  const nested = summarizeSourceItems(['mixed', 'manual'])
  assert.equal(nested.source, 'mixed')
  assert.equal(nested.label, '人工 1 · 混合 1')
})
