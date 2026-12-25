import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeOverview } from '../src/api/screen.js'
import { detailFor } from '../src/data/details.js'

test('normalizeOverview 保留并校验 manualData，排除自动业务指标', () => {
  const overview = normalizeOverview({
    demo: false,
    people: { byTag: { 防犯罪: 7 } },
    manualData: {
      values: {
        'basic.student': 310000,
        'analytics.sex.case.current.0': 90,
        'map.points.0.lat': 28.5,
        'crime.total': 999, // 自动业务字段不得由 manualData 覆盖
        'basic.nonStudent': 'bad', // 非数值丢弃
        'basic.care': null,
      },
      updatedAt: '2026-09-22T06:00:00.000Z',
    },
  })
  assert.deepEqual(overview.manualData, {
    values: {
      'basic.student': 310000,
      'analytics.sex.case.current.0': 90,
      'map.points.0.lat': 28.5,
    },
    updatedAt: '2026-09-22T06:00:00.000Z',
  })
  assert.equal(overview.people.byTag.crime, 7)
})

test('normalizeOverview 缺少或非法 manualData 时为 null', () => {
  assert.equal(normalizeOverview({ people: {} }).manualData, null)
  assert.equal(normalizeOverview({ manualData: [] }).manualData, null)
  assert.equal(normalizeOverview({ manualData: { values: [] } }).manualData, null)
})

test('人工维护值和无业务来源的指标均不提供名单或弹窗', () => {
  for (const path of ['basic.student', 'basic.nonStudent', 'preventionSexual.warn.0.w', 'crime.warn.99.w']) {
    const overview = normalizeOverview({ manualData: { values: { [path]: 123 } } })
    assert.equal(detailFor(path, overview), null)
    assert.equal(detailFor(path, null), null)
  }
})
