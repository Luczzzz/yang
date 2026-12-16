import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../src/business/seed'
import {
  alertTypes,
  handleAlert,
  localTime,
  save,
  toggleOrDelete,
  validate
} from '../src/business/model'
import type { Database, Entry, Person } from '../src/business/model'
import { repository } from '../src/business/repository'

function memory() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  }
}

function person(db: Database) {
  return db.rows.find(
    (row): row is Person =>
      row.kind === 'person' &&
      row.active &&
      db.rows.some((entry) => entry.kind === 'visit' && entry.personId === row.id)
  )!
}

test('seed supplies linked local demo data across all workspaces', () => {
  const db = seed(1_800_000_000_000)
  for (const kind of ['alert', 'person', 'activity', 'visit']) {
    assert.ok(db.rows.some((row) => row.kind === kind))
  }
  assert.ok(db.rows.some((row) => row.kind === 'alert' && row.stage === '待处置'))
  assert.ok(db.rows.some((row) => row.kind === 'alert' && row.stage === '处置中'))
  assert.ok(db.rows.some((row) => row.kind === 'alert' && row.stage === '已办结'))
  assert.ok(db.rows.some((row) => row.kind === 'alert' && row.logs.length > 0))
  assert.ok(db.rows.some((row) => row.kind === 'visit' && row.personId === person(db).id))
  assert.equal(db.rows.length, 63)
})

test('overlapping warning names remain distinct by business dimension', () => {
  const db = seed()
  const sameName = db.rows.filter((row) => row.kind === 'alert' && row.type === '频繁出入娱乐场所')
  assert.deepEqual(new Set(sameName.map((row) => row.category)), new Set(['防性侵', '防犯罪']))
  assert.ok(sameName.some((row) => alertTypes[row.category].includes(row.type)))
})

test('alert handling records progress and closes at the final transition', () => {
  const db = seed()
  const row = db.rows.find((item) => item.kind === 'alert' && item.stage === '待处置')!
  assert.throws(() => handleAlert(db, row.id, '县公安局', ' ', true), /填写处置说明/)
  handleAlert(db, row.id, '县教育局', '已经接收并联系学校。', true)
  assert.equal(row.kind, 'alert')
  if (row.kind !== 'alert') return
  assert.equal(row.stage, '处置中')
  assert.equal(row.logs.at(-1)?.unit, '县教育局')
  assert.equal(row.logs.at(-1)?.note, '已经接收并联系学校。')
  handleAlert(db, row.id, '县妇联', '已完成人员关怀和结果反馈。', true)
  assert.equal(row.stage, '已办结')
  const logCount = row.logs.length
  assert.throws(() => handleAlert(db, row.id, '县公安局', '不可继续处置', false), /无法继续处置/)
  assert.equal(row.logs.length, logCount)
})

test('inactive people remain linked to history but cannot be assigned to new records', () => {
  const db = seed()
  const subject = person(db)
  toggleOrDelete(db, subject.id)
  assert.ok(db.rows.some((row) => row.kind === 'visit' && row.personId === subject.id))
  const previous = db.rows.find((row) => row.id === subject.id)!
  const historicalVisit: Entry = {
    kind: 'visit',
    id: '',
    updatedAt: localTime(),
    category: subject.category,
    personId: subject.id,
    date: '2026-12-16',
    visitor: '网格员',
    method: '电话回访',
    outcome: '情况正常',
    note: ''
  }
  assert.throws(() => validate(historicalVisit, db), /启用中的人员/)
  validate(historicalVisit, db, historicalVisit)
  const edit = { ...subject, name: '历史档案仍可维护' }
  save(db, edit)
  assert.equal(db.rows.find((row) => row.id === subject.id)?.kind, 'person')
  const fresh = person(db)
  const newAlert: Entry = {
    kind: 'alert',
    id: '',
    updatedAt: localTime(),
    category: fresh.category,
    personId: subject.id,
    type: '旅馆混住登记',
    level: '低风险',
    time: localTime(),
    place: '演示地点',
    unit: '县公安局',
    stage: '待处置',
    logs: []
  }
  assert.throws(() => validate(newAlert, db), /启用中的人员/)
  assert.equal(previous.id, subject.id)
})

test('activity and visit can be deleted while people are only deactivated', () => {
  const db = seed()
  const activity = db.rows.find((row) => row.kind === 'activity')!
  const visit = db.rows.find((row) => row.kind === 'visit')!
  const subject = person(db)
  toggleOrDelete(db, activity.id)
  toggleOrDelete(db, visit.id)
  toggleOrDelete(db, subject.id)
  assert.ok(!db.rows.some((row) => row.id === activity.id || row.id === visit.id))
  assert.equal(db.rows.find((row) => row.id === subject.id)?.kind, 'person')
  assert.throws(() => toggleOrDelete(db, db.rows.find((row) => row.kind === 'alert')!.id))
})

test('repository persists edits, rejects stale tabs, and restores a fresh seed', () => {
  const storage = memory()
  const first = repository(storage)
  const db = first.load()
  const subject = person(db)
  const update = { ...subject, care: '已化解' as const }
  const saved = first.change((current) => {
    save(current, update)
  })
  assert.equal(saved.rows.find((row) => row.id === subject.id)?.kind, 'person')
  const second = repository(storage)
  assert.equal(
    second.load().rows.find((row) => row.id === subject.id)?.kind === 'person'
      ? (second.load().rows.find((row) => row.id === subject.id) as Person).care
      : null,
    '已化解'
  )
  first.change((current) => {
    toggleOrDelete(current, subject.id)
  })
  assert.throws(() => second.change(() => {}), /本地数据已变化/)
  const restored = first.reset()
  assert.equal(restored.rows.length, 63)
  assert.equal(restored.rows.find((row) => row.id === subject.id)?.kind, 'person')
})
