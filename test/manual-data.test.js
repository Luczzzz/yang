import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeOverview } from '../src/api/screen.js'
import { detailFor, detailRows, MANUAL_DETAIL_MESSAGE } from '../src/data/details.js'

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

test('人工维护指标点击不生成合成明细，返回提示文案', () => {
  assert.equal(MANUAL_DETAIL_MESSAGE, '当前为人工维护的汇总数据，暂无明细')
  const manual = detailFor('basic.nonStudent', { manual: true })
  assert.equal(manual.manual, true)
  assert.equal(manual.path, 'basic.nonStudent')
  assert.equal(manual.message, MANUAL_DETAIL_MESSAGE)
  assert.equal(manual.title, detailFor('basic.nonStudent').title)
  assert.equal(manual.type, undefined)
  const warning = detailFor('preventionSexual.warn.0.w', { manual: true })
  assert.equal(warning.manual, true)
  assert.match(warning.title, /旅馆混住登记/)
  assert.equal(detailFor('crime.warn.99.w', { manual: true }), null)
  /* 非人工路径仍保持现有合成明细行为 */
  assert.equal(detailFor('basic.nonStudent').type, 'person')
  assert.equal(detailRows(detailFor('basic.nonStudent'), 1, {}).rows.length, 10)
})
