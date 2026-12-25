import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { initialAlerts, nextAlert, DIMS } from '../src/data/alerts.js'
import { detailFor, detailRows } from '../src/data/details.js'
import { metricValue } from '../src/data/metrics.js'
import { resolveMetric } from '../src/data/liveMetrics.js'
import { normalizeOverview } from '../src/api/screen.js'
import { automaticScreenKeys, screenFields } from '../shared/screen-data.ts'
import { seed } from '../server/src/domain/seed.ts'
import { buildScreenOverview } from '../server/src/screen/service.ts'
import { commandNames } from '../server/src/business/service.ts'

const now = Date.UTC(2026, 8, 22, 6)
const admin = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
const snapshot = (db) => normalizeOverview(buildScreenOverview(db, now, admin))

test('后台注册命令与管理端具名命令契约一致', async () => {
  const source = await readFile(new URL('../admin/src/api/business.ts', import.meta.url), 'utf8')
  const contract = source.split('export type BusinessCommandMap = {')[1]?.split('\n}')[0]
  assert.ok(contract, '管理端命令契约未找到')
  const clientCommands = [...contract.matchAll(/^  ([A-Za-z][A-Za-z0-9]+): \{/gm)].map(match => match[1]).sort()
  assert.deepEqual(clientCommands, commandNames().sort())
})

test('八项业务指标的离线值对应后台初始库，只有共享业务记录可打开明细', () => {
  const overview = snapshot(seed(now))
  for (const { key } of screenFields) assert.equal(detailFor(key, overview), null, key)
  assert.equal(resolveMetric('other.total', overview).source, 'shared')
  for (const key of automaticScreenKeys) {
    const metric = resolveMetric(key, overview)
    assert.equal(metric.source, 'shared')
    assert.equal(metric.value, metricValue(key), key)
    assert.equal(detailFor(key, null), null)
    assert.equal(detailFor(key, { ...overview, details: null }), null)
    const detail = detailFor(key, overview)
    const result = detailRows(detail, 1, {})
    const isCoverage = ['preventionSexual.eduTotal', 'suicide.participants'].includes(key)
    assert.equal(isCoverage ? result.participants : result.total, metric.value, key)
    assert.equal(result.rows.length, result.total)
  }
})

test('标签变更、重复标签与停用同步影响人数和名单，走访保留历史', () => {
  const db = seed(now)
  const person = db.rows.find(r => r.kind === 'person' && !r.tags.includes('防性侵'))
  const path = 'preventionSexual.total'
  const before = detailFor(path, snapshot(db)).rows.length
  person.tags.push('防性侵', '防性侵')
  const updated = snapshot(db)
  assert.equal(resolveMetric(path, updated).value, before + 1)
  assert.equal(detailFor(path, updated).rows.length, before + 1)
  updated.details.people = []
  assert.equal(detailFor(path, updated), null)
  for (const row of db.rows) if (row.kind === 'person') row.active = false
  const disabled = snapshot(db)
  assert.equal(resolveMetric(path, disabled).value, 0)
  assert.equal(detailFor(path, disabled), null)
  assert.ok(detailFor('suicide.visits', disabled).rows.length)
})

test('筛选与分页只使用实际业务行，最后一页不补模拟记录', () => {
  const db = seed(now)
  for (const row of db.rows) if (row.kind === 'person') row.tags = ['防性侵']
  db.rows.find(row => row.kind === 'person').active = false
  const detail = detailFor('preventionSexual.total', snapshot(db))
  assert.equal(detailRows(detail, 2, {}).rows.length, 9)
  const query = { kw: '县教育局', sex: '男', st: '跟进中' }
  const result = detailRows(detail, 1, query)
  assert.ok(result.total > 0)
  for (const row of result.rows) {
    assert.equal(row[1], query.sex)
    assert.equal(row[3], query.kw)
    assert.equal(row[4], query.st)
  }
  assert.equal(detailRows(detail, 1, { kw: '不存在的关键词' }).total, 0)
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

test('模拟推送遵循当前筛选，不跳转到合成明细', () => {
  for (const dim of ['all', ...Object.keys(DIMS)]) {
    for (let id = 20; id < 30; id++) {
      const alert = nextAlert(dim, id, now)
      assert.equal(alert.uid, id)
      if (dim !== 'all') assert.equal(alert.type.cat, dim)
      assert.equal(detailFor(alert.type.path), null)
    }
  }
})
