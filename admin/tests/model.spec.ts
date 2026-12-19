import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as model from '../src/business/model'
import { seed } from '../src/business/seed'
import { alertTypes, localTime, save, toggleOrDelete, validate } from '../src/business/model'
import type { Database, Entry, Person } from '../src/business/model'
import { repository } from '../src/business/repository'
import { workflow } from '../src/business/workflow'
import type { Actor } from '../src/business/workflow'

const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }

function memory() {
  const values = new Map<string, string>()
  return {
    values,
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

test('seed supplies linked person/activity/visit data and representative new workflow states', () => {
  const db = seed(1_800_000_000_000)
  for (const kind of ['person', 'activity', 'visit']) {
    assert.ok(db.rows.some((row) => row.kind === kind))
  }
  assert.ok(!db.rows.some((row: any) => row.kind === 'alert'))
  assert.ok(db.rows.some((row) => row.kind === 'visit' && row.personId === person(db).id))
  assert.equal(db.rows.length, 44)
  const alerts = db.workflow!.alerts
  const tasks = db.workflow!.tasks
  assert.ok(alerts.length >= 10)
  assert.ok(alerts.some((alert) => alert.identityStatus === '待核实'))
  assert.ok(alerts.some((alert) => alert.identityStatus === '身份无法确认'))
  assert.ok(
    alerts.some((alert) => alert.identityStatus === '待评估' && alert.evaluations.length === 0)
  )
  assert.ok(
    alerts.some((alert) => alert.evaluations.some((item) => item.outcome === '无需形成任务'))
  )
  assert.ok(alerts.some((alert) => alert.evaluations.some((item) => item.outcome === '形成任务')))
  assert.ok(alerts.some((alert) => (alert.mergedAlertIds?.length ?? 0) > 0))
  assert.ok(alerts.some((alert) => alert.mergeHistory?.some((item) => item.action === '撤销合并')))
  assert.ok(alerts.some((alert) => alert.sourceChanges?.some((item) => item.decision)))
  assert.ok(alerts.some((alert) => alert.corrections.length > 0))
  assert.ok(
    alerts.some(
      (alert) =>
        alert.identityStatus === '待核实' &&
        alert.verificationHistory.some((item) => item.action === '重新打开核实')
    )
  )
  for (const state of ['待分派', '办理中', '待审核', '已办结', '已撤销'] as const) {
    assert.ok(
      tasks.some((task) => task.state === state),
      `缺少任务状态：${state}`
    )
  }
  assert.ok(tasks.some((task) => task.followUps.length > 0))
  assert.ok(tasks.some((task) => task.responses.some((item) => item.review?.decision === '退回')))
  assert.ok(
    tasks.some((task) =>
      task.requests.some((item) => item.type === '延期' && item.status === '待处理')
    )
  )
  assert.ok(
    tasks.some((task) =>
      task.requests.some((item) => item.type === '延期' && item.status === '已批准')
    )
  )
  assert.ok(tasks.some((task) => task.relatedTaskId))
  const staff = db.workflow!.staff!
  assert.ok(!staff.some((item) => item.role === 'unit_admin' && item.unit === '县妇联'))
  assert.ok(!staff.some((item) => item.role === 'unit_admin' && item.unit === '团县委'))
  assert.ok(tasks.some((task) => task.unit === '县妇联' && task.state === '待分派'))
  assert.ok(tasks.some((task) => task.unit === '团县委' && task.state === '待分派'))
  assert.ok((db.workflow!.notifications?.length ?? 0) > 0)
  assert.ok(
    tasks
      .filter((task) => task.alertId)
      .every((task) => alerts.some((alert) => alert.id === task.alertId))
  )
})

test('overlapping warning names remain distinct by business dimension', () => {
  assert.ok(alertTypes['防性侵'].includes('频繁出入娱乐场所'))
  assert.ok(alertTypes['防犯罪'].includes('频繁出入娱乐场所'))
  const db = seed()
  const sources = new Set<string>()
  for (const alert of db.workflow!.alerts) {
    const key = `${alert.source.department}\u0000${alert.source.recordId}`
    assert.ok(!sources.has(key))
    sources.add(key)
  }
})

test('legacy direct alert handling path is removed from model and storage', () => {
  assert.equal('handleAlert' in model, false)
  assert.equal('stages' in model, false)
  const db = seed()
  const legacy = {
    kind: 'alert',
    id: 'YJ-1',
    updatedAt: localTime(),
    category: '防性侵',
    personId: person(db).id,
    type: '旅馆混住登记',
    level: '低风险',
    time: localTime(),
    place: '演示地点',
    unit: '县公安局',
    stage: '待处置',
    logs: []
  } as unknown as Entry
  assert.throws(() => validate(legacy, db), /不支持的记录类型/)
  assert.throws(() => toggleOrDelete(db, 'YJ-1'), /只能删除活动或走访记录/)

  const storage = memory()
  storage.setItem('yangguang-mumiao:admin:v1', JSON.stringify({ next: 1, rows: [legacy] }))
  const repo = repository(storage)
  const loaded = repo.load()
  assert.ok(loaded.rows.length > 0)
  assert.ok(loaded.rows.every((row) => row.kind !== 'alert'))
  assert.ok(loaded.workflow!.alerts.length > 0)
  const key = [...storage.values.keys()].find((item) => item.includes('admin:v3'))
  assert.ok(key)
  assert.ok([...storage.values.keys()].includes('yangguang-mumiao:admin:v3'))
  const tampered = JSON.parse(storage.getItem(key!)!)
  tampered.rows.push(legacy)
  storage.setItem(key!, JSON.stringify(tampered))
  assert.throws(() => repository(storage).load(), /仅支持重点人员、宣教活动和走访记录/)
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
    category: subject.tags[0],
    personId: subject.id,
    date: '2026-12-16',
    visitor: '网格员',
    method: '电话回访',
    outcome: '情况正常',
    note: ''
  }
  assert.throws(() => validate(historicalVisit, db), /启用中的重点人员/)
  validate(historicalVisit, db, historicalVisit)
  const edit = { ...subject, name: '历史档案仍可维护' }
  save(db, edit)
  assert.equal(db.rows.find((row) => row.id === subject.id)?.kind, 'person')
  assert.throws(
    () =>
      workflow(db, admin).registerAlert(
        {
          source: { department: '县公安局', recordId: 'SR-INACTIVE' },
          category: '防犯罪',
          level: '低风险',
          personId: subject.id
        },
        '2026-12-16 09:00'
      ),
    /启用中的重点人员/
  )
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
  assert.equal(
    db.rows.find((row) => row.id === subject.id)?.kind === 'person' &&
      (db.rows.find((row) => row.id === subject.id) as Person).active,
    false
  )
})

test('repository persists edits, rejects stale tabs, and restores a fresh seed', () => {
  const storage = memory()
  const first = repository(storage)
  const db = first.load()
  const seededRows = db.rows.length
  const seededAlerts = db.workflow!.alerts.length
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
  assert.equal(restored.rows.length, seededRows)
  assert.equal(restored.workflow?.alerts.length, seededAlerts)
  assert.equal(restored.rows.find((row) => row.id === subject.id)?.kind, 'person')
  assert.equal((restored.rows.find((row) => row.id === subject.id) as Person).care, subject.care)
})

test('people support multiple focus tags and optional detailed profile fields', () => {
  const db = seed()
  const subject = person(db)
  const saved = save(db, {
    ...subject,
    tags: ['防自杀', '防犯罪', '防性侵', '其他'],
    photo: 'data:image/jpeg;base64,AAAA',
    nationalId: ' 33112420140101001x ',
    currentAddress: '松阳县西屏街道朝阳路 1 号',
    school: '松阳县第一中学',
    schoolClass: '八年级 2 班',
    teacherPhone: '0578-8123456',
    guardianPhone: '13800001111'
  })
  assert.deepEqual(saved.kind === 'person' && saved.tags, ['防自杀', '防犯罪', '防性侵', '其他'])
  assert.equal(saved.kind === 'person' && saved.nationalId, '33112420140101001X')
  assert.equal(saved.kind === 'person' && saved.schoolClass, '八年级 2 班')
  assert.throws(() => save(db, { ...subject, tags: [] }), /至少选择一个关注标签/)
  assert.throws(() => save(db, { ...subject, tags: ['未知'] as any }), /至少选择一个关注标签/)
  assert.throws(() => save(db, { ...subject, nationalId: '123' }), /身份证号码格式不正确/)
  assert.throws(() => save(db, { ...subject, guardianPhone: 'abc' }), /联系电话格式不正确/)
  const cleared = save(db, {
    ...subject,
    photo: '',
    currentAddress: '',
    school: '',
    schoolClass: '',
    teacherPhone: '',
    guardianPhone: ''
  })
  assert.equal(cleared.kind === 'person' && cleared.nationalId, subject.nationalId)
})

test('identity number is required and unique across all key person records', () => {
  const db = seed()
  const subject = person(db)
  const others = db.rows.filter(
    (row): row is Person => row.kind === 'person' && row.id !== subject.id
  )
  assert.throws(() => save(db, { ...subject, nationalId: '' }), /请填写身份证号码/)
  assert.throws(() => save(db, { ...subject, nationalId: '   ' }), /请填写身份证号码/)
  assert.throws(
    () => save(db, { ...subject, nationalId: others[0].nationalId.toLowerCase() }),
    /该身份证号码已关联其他重点人员档案/
  )
  const inactive = others[1]
  toggleOrDelete(db, inactive.id)
  assert.throws(
    () => save(db, { ...subject, nationalId: inactive.nationalId }),
    /该身份证号码已关联其他重点人员档案/
  )
  // 同一档案保存自身身份证号不视为重复
  assert.equal(
    (save(db, { ...subject, nationalId: subject.nationalId }) as Person).nationalId,
    subject.nationalId
  )
})

test('repository ignores legacy v2 demo data and initializes fresh v3 seed', () => {
  const storage = memory()
  storage.setItem(
    'yangguang-mumiao:admin:v2',
    JSON.stringify({ next: 9999, rows: [{ kind: 'person', id: 'RY-OLD', category: '防性侵' }] })
  )
  const db = repository(storage).load()
  assert.ok(db.rows.every((row) => row.kind !== 'person' || row.tags.length > 0))
  assert.ok(!db.rows.some((row) => row.id === 'RY-OLD'))
  assert.ok(storage.getItem('yangguang-mumiao:admin:v3'))
})
