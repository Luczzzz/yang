import test from 'node:test'
import assert from 'node:assert/strict'
import { initialAlerts, nextAlert, DIMS } from '../src/data/alerts.js'
import { detailFor, detailRows } from '../src/data/details.js'
import { dashboardData } from '../src/data/metrics.js'

const now = Date.UTC(2026, 8, 22, 6)

test('64 个指标均可打开对应明细', () => {
  const paths = []
  function visit(path, value) {
    if (typeof value === 'number') {
      paths.push(path)
      const detail = detailFor(path)
      assert.equal(detail?.total, value, path)
      assert.ok(detail.title)
    } else if (typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) visit(`${path}.${key}`, child)
    }
  }
  for (const [key, group] of Object.entries(dashboardData)) {
    if (key !== 'trend') visit(key, group)
  }
  assert.equal(paths.length, 64)
  assert.equal(detailFor('crime.warn.99.w'), null)
})

test('初始流水顺序、预警分类与待处置数量和原稿一致', () => {
  const alerts = initialAlerts(now)
  assert.equal(alerts.length, 19)
  assert.equal(alerts.filter(a => a.status === '待处置').length, 9)
  assert.ok(alerts.every((a, i) => !i || a.t <= alerts[i - 1].t))
  assert.equal(alerts[0].t.getTime(), now - 180000)
  for (const [key, count] of Object.entries({ sex: 6, crime: 5, sui: 4, other: 4 })) {
    assert.equal(alerts.filter(a => a.type.cat === key).length, count)
  }
})

test('模拟推送遵循当前筛选，预警可跳转到事件明细', () => {
  for (const dim of ['all', ...Object.keys(DIMS)]) {
    for (let id = 20; id < 30; id++) {
      const alert = nextAlert(dim, id, now)
      assert.equal(alert.uid, id)
      if (dim !== 'all') assert.equal(alert.type.cat, dim)
      assert.equal(detailFor(alert.type.path).type, 'event')
    }
  }
})

test('明细按页生成，组合筛选可重现，支持空结果', () => {
  const detail = detailFor('basic.student')
  const first = detailRows(detail, 1, {})
  assert.equal(first.total, 33478)
  assert.equal(first.rows.length, 10)
  assert.notDeepEqual(first.rows, detailRows(detail, 2, {}).rows)
  assert.deepEqual(first, detailRows(detail, 1, {}))
  const query = { kw: '松阳', sex: 2, st: 1 }
  const result = detailRows(detail, 1, query)
  assert.ok(result.total > 0)
  for (const row of result.rows) {
    assert.equal(row[1], '女')
    assert.match(row[4], /松阳/)
    assert.equal(row[5][0], '重点关注')
  }
  assert.equal(detailRows(detail, 1, { kw: '不存在的关键词' }).total, 0)
})
