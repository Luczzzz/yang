import test from 'node:test'
import assert from 'node:assert/strict'
import { screenMapPoints } from '../shared/screen-data.ts'
import { resolveMapPoints } from '../src/data/mapPoints.js'

test('有 manualData 时地图渲染固定展示点位并使用维护后的经纬度', () => {
  const overview = {
    manualData: {
      values: {
        'map.points.0.lat': 28.9,
        'map.points.0.lng': 119.9,
        'map.points.1.lat': 999, // 越界回退固定默认值
        'map.points.2.lng': 'bad',
      },
      updatedAt: '2026-09-22T06:00:00.000Z',
    },
  }
  const points = resolveMapPoints(overview)
  assert.equal(points.length, 1)
  assert.ok(points.every((point) => point.manual === true))
  assert.deepEqual(
    { category: points[0].category, label: points[0].label, lat: points[0].lat, lng: points[0].lng },
    { category: 'sex', label: '1 · 旅馆混住登记', lat: 28.9, lng: 119.9 },
  )
  assert.equal(resolveMapPoints({ manualData: { values: { 'basic.nonStudent': 3000 } } }), null)
  /* 标签只来自固定 catalog，不接受人工输入 */
  assert.deepEqual(
    points.map((point) => point.label),
    [screenMapPoints[0].label],
  )
})

test('纯演示模式没有 manualData 时地图保持原样（返回 null）', () => {
  assert.equal(resolveMapPoints({ manualData: null }), null)
  assert.equal(resolveMapPoints(null), null)
})
