import test from 'node:test'
import assert from 'node:assert/strict'
import { applyCommand, buildProjection } from '../src/business/service.ts'
import { buildScreenAlerts, buildScreenOverview } from '../src/screen/service.ts'
import { seed } from '../src/domain/seed.ts'
import type { Actor } from '../src/domain/workflow.ts'
import { testConfig } from './helpers.ts'
import { automaticScreenKeys, previewScreenRows, screenFields, screenValues } from '../../shared/screen-data.ts'
import { businessBackupPayload, readBusinessBackup } from '../src/business/backup.ts'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
const config = testConfig()

test('业务备份包含基础数据与导入历史，恢复兼容旧备份且重置前可追溯', async () => {
  const db = seed(Date.now())
  applyCommand(db, admin, config, 'importScreenData', { input: { fileName: '基础.xlsx', rows: [{ key: 'basic.student', value: 3000 }] } })
  const payload = businessBackupPayload(db, 12)
  assert.equal(payload.screenData?.values['basic.student'], 3000)
  const dir = await mkdtemp(join(tmpdir(), 'yang-screen-'))
  try {
    const file = join(dir, 'backup.json')
    await writeFile(file, JSON.stringify(payload))
    const restored = await readBusinessBackup(file)
    assert.deepEqual(restored.screenData, payload.screenData)
    delete payload.screenData
    await writeFile(file, JSON.stringify(payload))
    assert.equal((await readBusinessBackup(file)).screenData, undefined)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('仅平台管理员可维护，基础数据投影不泄漏给其他角色', () => {
  const db = seed(Date.now())
  const unit: Actor = { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' }
  const rows = [{ key: 'basic.student', value: 999 }]
  for (const name of ['saveScreenData', 'importScreenData']) {
    assert.throws(() => applyCommand(db, unit, config, name, { input: { rows } }), /仅平台管理员/)
  }
  applyCommand(db, admin, config, 'saveScreenData', { input: { rows } })
  assert.deepEqual(buildProjection(db, unit, 1).screenData.values, {})
})

test('固定字段校验拒绝重复、负数、非整数、非数值、越界坐标及自动项目', () => {
  for (const rows of [
    [{ key: 'basic.student', value: 1 }, { key: 'basic.student', value: 2 }],
    [{ key: 'basic.student', value: -1 }], [{ key: 'basic.student', value: 1.5 }],
    [{ key: 'basic.student', value: '4' }], [{ key: 'map.points.0.lat', value: 91 }],
    [{ key: 'map.points.0.lng', value: -181 }], [{ key: '__proto__', value: 1 }]
  ]) assert.ok(previewScreenRows(rows).summary.errors > 0)
  for (const key of automaticScreenKeys) {
    assert.equal(previewScreenRows([{ key, value: 500 }]).summary.errors, 1)
    assert.equal(Object.hasOwn(screenValues({ [key]: 500 }), key), false)
  }
  assert.equal(new Set(screenFields.map(field => field.key)).size, screenFields.length)
})

test('管理员保存基础数据后后台与大屏读取相同数值，并记录服务端操作者', () => {
  const db = seed(Date.now())
  applyCommand(db, admin, config, 'saveScreenData', { input: { rows: [{ key: 'basic.student', value: 3000 }] } })
  const projection = buildProjection(db, admin, 1)
  assert.equal(projection.screenData.values['basic.student'], 3000)
  assert.deepEqual(projection.screenData.updatedBy, { id: 'admin-1', name: '平台管理员' })
  assert.ok(projection.screenData.updatedAt)
  const screen = buildScreenOverview(db)
  assert.ok(screen.manualData)
  assert.equal(screen.manualData.values['basic.student'], 3000)
  assert.equal(screen.manualData.values['basic.care'], undefined)
  assert.equal('updatedBy' in screen.manualData, false)
})

test('问卷模板登记保留导入批次与文件名，重复或错误模板不新增批次', () => {
  const db = seed(Date.now())
  const input = { name: '新模板', fileName: '题本.xlsx', questions: [{ number: 1, type: '单', title: '题目', options: ['是', '否'] }] }
  const version = applyCommand(db, admin, config, 'registerQuestionnaireVersion', { input }) as { id: string }
  const batches = buildProjection(db, admin, 1).screenData.batches
  assert.equal(batches.length, 1)
  assert.equal(batches[0].type, '问卷模板')
  assert.equal(batches[0].versionId, version.id)
  assert.equal(batches[0].fileName, '题本.xlsx')
  assert.throws(() => applyCommand(db, admin, config, 'registerQuestionnaireVersion', { input }))
  assert.throws(() => applyCommand(db, admin, config, 'registerQuestionnaireVersion', { input: { ...input, name: '错误', questions: [] } }))
  assert.equal(buildProjection(db, admin, 1).screenData.batches.length, 1)
})

test('基础数据批量导入整批验证并保留批次，不允许覆盖自动指标或部分写入', () => {
  const db = seed(Date.now())
  assert.throws(() => applyCommand(db, admin, config, 'importScreenData', { input: { fileName: '错误.xlsx', rows: [
    { key: 'basic.student', value: 7000 }, { key: 'crime.total', value: 200 }
  ] } }), /不可人工维护/)
  assert.equal(buildScreenOverview(db).manualData, null)
  assert.equal(buildProjection(db, admin, 0).screenData.batches.length, 0)
  applyCommand(db, admin, config, 'importScreenData', { input: { fileName: '基础数据.xlsx', rows: [
    { key: 'basic.student', value: 3000 }, { key: 'analytics.sex.case.current.0', value: 100 },
    { key: 'map.points.0.lat', value: 28.5 }
  ] } })
  const state = buildProjection(db, admin, 1).screenData
  assert.equal(state.values['basic.student'], 3000)
  assert.equal(state.values['analytics.sex.case.current.0'], 100)
  assert.equal(state.values['map.points.0.lat'], 28.5)
  assert.equal(state.batches.length, 1)
  assert.equal(state.batches[0].fileName, '基础数据.xlsx')
  assert.equal(state.batches[0].importedCount, 3)
  assert.equal(state.batches[0].type, '基础数据')
  assert.deepEqual(state.batches[0].importedBy, { id: 'admin-1', name: '平台管理员' })
})

test('大屏业务明细仅平台管理员可读，人员和走访只返回脱敏列', () => {
  const db = seed()
  const now = Date.now()
  assert.equal(buildScreenOverview(db, now).details, null)
  for (const actor of (db.workflow?.staff ?? []).filter(a => a.role !== 'platform_admin')) {
    assert.equal(buildScreenOverview(db, now, actor).details, null)
  }
  assert.throws(() => buildScreenOverview(db, now, { ...admin, id: 'unit-1' }), /身份与人员目录不一致/)
  const { details, people, activities, visits } = buildScreenOverview(db, now, admin)
  assert.ok(details)
  assert.equal(details.people.filter(p => p.tags.includes('防性侵')).length, people.byTag['防性侵']!)
  assert.deepEqual(Object.keys(details.people[0]!).sort(), ['age', 'care', 'maskedName', 'sex', 'tags', 'unit'])
  assert.ok(details.people.every(p => p.maskedName.endsWith('**')))
  assert.deepEqual(Object.keys(details.visits[0]!).sort(), ['category', 'date', 'maskedName', 'method', 'outcome'])
  assert.equal(details.visits.length, visits.byCategory['防自杀'])
  const sex = details.activities.filter(a => a.category === '防性侵')
  assert.equal(sex.reduce((n, a) => n + a.count, 0), activities.byCategory['防性侵']!.participants)
})

test('大屏预警统计按触发时间给出近7日条数', () => {
  const now = Date.now()
  const db = seed(now)
  const overview = buildScreenOverview(db, now)
  const alerts = buildScreenAlerts(db, now)
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000
  const expected = db.workflow!.alerts.filter((alert) => {
    const time = new Date(alert.time.replace(' ', 'T')).getTime()
    return Number.isFinite(time) && time >= weekAgo && time <= now + 5 * 60 * 1000
  }).length
  assert.ok(expected > 0)
  assert.equal(overview.alerts.last7Days, expected)
  assert.equal(alerts.last7Days, expected)
  assert.ok(overview.alerts.last7Days >= overview.alerts.lastHour)
})
