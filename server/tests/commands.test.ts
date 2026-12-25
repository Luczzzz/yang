import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AppError } from '../src/errors.ts'
import { draft, localTime } from '../src/domain/model.ts'
import type { Activity, Entry, Person } from '../src/domain/model.ts'
import { seed } from '../src/domain/seed.ts'
import { workflow } from '../src/domain/workflow.ts'
import type { Actor } from '../src/domain/workflow.ts'
import {
  applyCommand,
  buildProjection,
  commandNames,
  resolveCommandName,
  resetBusinessSnapshot
} from '../src/business/service.ts'
import { readBusinessBackup, writeBusinessBackup } from '../src/business/backup.ts'
import { buildScreenAlerts, buildScreenOverview } from '../src/screen/service.ts'
import { testConfig } from './helpers.ts'

const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
const unitAdmin: Actor = { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' }
const responsible: Actor = { id: 'person-1', name: '责任人', role: 'responsible', unit: '县公安局' }

function expectAppError(fn: () => unknown, status: number, code?: string) {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof AppError)
    assert.equal(error.status, status)
    if (code) assert.equal(error.code, code)
    return true
  })
}

test('大屏基础数据前端使用的保存与导入命令均已注册', () => {
  const registered = new Set(commandNames())
  for (const name of ['saveScreenData', 'importScreenData']) {
    assert.ok(registered.has(name), `缺少后台命令：${name}`)
  }
  const db = seed(Date.now())
  const config = testConfig()
  const saved = applyCommand(db, admin, config, 'saveScreenData', {
    input: { rows: [{ key: 'basic.student', value: 321 }] }
  }) as { values: Record<string, number> }
  assert.equal(saved.values['basic.student'], 321)
  const imported = applyCommand(db, admin, config, 'importScreenData', {
    input: { fileName: '基础数据.xlsx', rows: [{ key: 'basic.student', value: 654 }] }
  }) as { values: Record<string, number> }
  assert.equal(imported.values['basic.student'], 654)
})

test('saveRecord accepts {row}, {input} and save alias; only platform admin may write records', () => {
  const db = seed(Date.now())
  const config = testConfig()
  const base = draft('person') as Person
  const row: Person = {
    ...base,
    name: '测试合成人员',
    place: '松阳县测试街道',
    unit: '县公安局',
    age: 12,
    tags: ['防性侵'],
    nationalId: '331124201401018888'
  }
  const created = applyCommand(db, admin, config, 'saveRecord', { row }) as Person
  assert.match(created.id, /^RY-/)
  assert.equal(db.rows.filter((item) => item.kind === 'person' && item.name === '测试合成人员').length, 1)

  const renamed = { ...created, name: '测试合成人员改' }
  const saved = applyCommand(db, admin, config, 'save', { input: renamed }) as Person
  assert.equal(saved.name, '测试合成人员改')
  assert.equal(db.rows.find((item) => item.id === created.id)?.kind, 'person')

  expectAppError(() => applyCommand(db, unitAdmin, config, 'saveRecord', { row }), 403)
  expectAppError(() => applyCommand(db, responsible, config, 'save', { input: renamed }), 403)

  const activity = db.rows.find((item): item is Activity => item.kind === 'activity')!
  applyCommand(db, admin, config, 'toggleOrDelete', { id: activity.id })
  assert.equal(db.rows.some((item) => item.id === activity.id), false)
  expectAppError(
    () => applyCommand(db, responsible, config, 'toggleOrDelete', { id: activity.id }),
    403
  )
})

test('workflow commands enforce role/scope and support save/createRelatedTask compatibility', () => {
  const db = seed(Date.now())
  const config = testConfig()
  const person = db.rows.find(
    (item): item is Person => item.kind === 'person' && item.active && item.unit === '县公安局'
  )!
  assert.ok(person)

  // 仅平台管理员可以登记预警
  expectAppError(
    () =>
      applyCommand(db, unitAdmin, config, 'registerAlert', {
        input: {
          source: { department: '县人民医院', recordId: 'T-001' },
          category: '防性侵',
          level: '高风险',
          time: localTime(),
          place: '测试地点',
          personId: person.id
        }
      }),
    403
  )

  const alert = applyCommand(db, admin, config, 'registerAlert', {
    input: {
      source: { department: '县人民医院', recordId: 'T-001' },
      category: '防性侵',
      level: '高风险',
      time: localTime(),
      place: '测试地点',
      personId: person.id
    }
  }) as { id: string; identityStatus: string }
  assert.equal(alert.identityStatus, '待评估')

  const evaluated = applyCommand(db, admin, config, 'evaluateAlert', {
    alertId: alert.id,
    input: {
      outcome: '形成任务',
      explanation: '核实后形成任务',
      tasks: [
        {
          title: '测试任务',
          requirements: '完成核实',
          unit: '县公安局',
          dueDate: localTime(Date.now() + 48 * 3600000)
        }
      ]
    }
  }) as { tasks: { id: string }[] }
  const taskId = evaluated.tasks[0].id

  // 责任人不能指派自己
  expectAppError(
    () =>
      applyCommand(db, responsible, config, 'assignTask', {
        taskId,
        input: { assigneeId: 'person-1' }
      }),
    403
  )
  applyCommand(db, unitAdmin, config, 'assignTask', {
    taskId,
    input: { assigneeId: 'person-1' }
  })
  expectAppError(
    () =>
      applyCommand(db, unitAdmin, config, 'submitResponse', {
        taskId,
        input: { explanation: '越权提交', result: '已完成' }
      }),
    403
  )
  applyCommand(db, responsible, config, 'submitResponse', {
    taskId,
    input: { explanation: '已完成核实', result: '已完成' }
  })
  expectAppError(
    () => applyCommand(db, responsible, config, 'reviewTask', { taskId, input: { decision: '通过' } }),
    403
  )
  applyCommand(db, unitAdmin, config, 'reviewTask', { taskId, input: { decision: '通过' } })
  const completed = db.workflow!.tasks.find((task) => task.id === taskId)!
  assert.equal(completed.state, '已办结')

  const related = applyCommand(db, admin, config, 'createRelatedTask', {
    sourceTaskId: taskId,
    input: {
      title: '后续任务',
      requirements: '继续跟进',
      unit: '县公安局',
      dueDate: localTime(Date.now() + 72 * 3600000),
      reason: '需要继续办理'
    }
  }) as { id: string; relatedTaskId?: string }
  assert.equal(related.relatedTaskId, taskId)

  const relatedByTaskId = applyCommand(db, admin, config, 'createRelatedTask', {
    taskId,
    input: {
      title: '后续任务二',
      requirements: '再次跟进',
      unit: '县公安局',
      dueDate: localTime(Date.now() + 96 * 3600000),
      reason: '兼容 taskId 参数'
    }
  }) as { relatedTaskId?: string }
  assert.equal(relatedByTaskId.relatedTaskId, taskId)

  expectAppError(() => applyCommand(db, admin, config, 'unknownCommand', {}), 400, 'unknown_command')
})

test('command contract aliases and reset confirmation', () => {
  const db = seed(Date.now())
  const config = testConfig()
  assert.deepEqual(resolveCommandName('save'), { requestedName: 'save', name: 'saveRecord' })
  assert.deepEqual(resolveCommandName('reset'), { requestedName: 'reset', name: 'resetDemoData' })
  expectAppError(
    () => applyCommand(db, admin, config, 'resetDemoData', {}),
    400
  )
  expectAppError(
    () => applyCommand(db, admin, config, 'resetDemoData', { confirm: false }),
    400
  )
  expectAppError(
    () => applyCommand(db, admin, config, 'resetDemoData', { confirm: true }),
    400
  )
  expectAppError(
    () => applyCommand(db, responsible, config, 'resetDemoData', { confirm: true }),
    403
  )
})

test('projection hides records, alerts and non-scope data from non-platform actors', () => {
  const db = seed(Date.now())
  const platform = buildProjection(db, admin, 3)
  assert.equal(platform.revision, 3)
  assert.ok(platform.data.length > 0)
  assert.ok(platform.alerts.length > 0)
  assert.ok(platform.tasks.length > 0)
  assert.equal(platform.staff.length, 24)

  const unit = buildProjection(db, unitAdmin, 3)
  assert.deepEqual(unit.data, [])
  assert.deepEqual(unit.alerts, [])
  assert.ok(unit.tasks.length > 0)
  for (const task of unit.tasks) {
    assert.equal('alertId' in task, false)
    assert.equal(task.alert, null)
  }
  assert.ok(unit.staff.every((member) => member.role === 'platform_admin' || member.unit === '县公安局'))

  const resp = buildProjection(db, responsible, 3)
  assert.deepEqual(resp.data, [])
  assert.deepEqual(resp.alerts, [])
  assert.ok(resp.tasks.every((task) => task.assigneeId === 'person-1' || task.state === '已办结'))
  assert.ok(resp.staff.every((member) => member.role === 'platform_admin' || member.unit === '县公安局'))

  // 账号与人员目录不一致时拒绝
  expectAppError(
    () => buildProjection(db, { ...responsible, name: '不存在的姓名' }, 3),
    403
  )
})

test('screen overview and alerts expose shared data without identities or source records', () => {
  const db = seed(Date.now())
  const now = Date.now()
  const before = buildScreenOverview(db, now)
  assert.equal(before.demo, true)
  assert.equal(before.people.total, db.rows.filter((r) => r.kind === 'person' && r.active).length)
  assert.deepEqual(Object.keys(before.people.byTag).sort(), ['其他', '防犯罪', '防性侵', '防自杀'].sort())
  const activityRows = db.rows.filter((r) => r.kind === 'activity')
  assert.equal(before.activities.count, activityRows.length)
  assert.equal(
    before.activities.participants,
    activityRows.reduce((sum, r) => sum + (r.kind === 'activity' ? r.count : 0), 0)
  )
  assert.equal(before.visits.count, db.rows.filter((r) => r.kind === 'visit').length)
  assert.equal(before.alerts.total, db.workflow!.alerts.length)
  assert.equal(before.tasks.total, db.workflow!.tasks.length)
  assert.ok(Array.isArray(before.demoNotice.metrics))
  assert.ok(before.demoNotice.metrics.includes('trend'))

  const items = buildScreenAlerts(db, now)
  assert.equal(items.total, db.workflow!.alerts.length)
  assert.equal(items.alerts.length, items.total)
  for (const item of items.alerts) {
    assert.equal('personName' in item, false)
    assert.equal('personId' in item, false)
    assert.equal('source' in item, false)
    assert.equal('sourceDepartment' in item, false)
    assert.equal('sourceRecordId' in item, false)
    assert.equal(typeof item.status, 'string')
    assert.equal(typeof item.pending, 'boolean')
    if (item.merged) assert.equal(item.pending, false)
  }

  const config = testConfig()
  const person = db.rows.find((row): row is Person => row.kind === 'person' && row.active)!
  applyCommand(db, admin, config, 'registerAlert', {
    input: {
      source: { department: '县教育局', recordId: 'SCREEN-1' },
      category: '防犯罪',
      level: '中风险',
      time: localTime(now),
      place: '测试广场'
    }
  })
  const after = buildScreenOverview(db, now)
  assert.equal(after.alerts.total, before.alerts.total + 1)
  assert.equal(after.alerts.lastHour, before.alerts.lastHour + 1)
  assert.equal(after.alerts.pending, before.alerts.pending + 1)
  const newAlert = buildScreenAlerts(db, now).alerts.find((item) => item.place === '测试广场')
  assert.ok(newAlert)
  assert.equal(newAlert.status, '待核实')
  assert.equal(newAlert.pending, true)
  assert.equal(newAlert.unit, '')
  assert.equal(newAlert.evaluationOutcome, null)
  void person
})

test('workflow access helpers still enforce platform-only alert reads', () => {
  const db = seed(Date.now())
  assert.throws(() => workflow(db, unitAdmin).listAlertViews(), /仅平台管理员/)
  assert.throws(() => workflow(db, responsible).listAlertViews(), /仅平台管理员/)
  const unitTask = workflow(db, unitAdmin).listTaskViews()
  assert.ok(unitTask.every((task) => task.unit === '县公安局' || task.state === '已办结'))
})

test('business backup round-trips and reset writes a pre-reset backup', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ym-backup-'))
  try {
    const config = testConfig({ YM_BACKUP_DIR: dir })
    const db = seed(Date.now())
    const path = await writeBusinessBackup(config, db, 9, 'manual')
    const backup = await readBusinessBackup(path)
    assert.equal(backup.format, 'yangguang-mumiao-business-backup-v1')
    assert.equal(backup.revision, 9)
    assert.equal(backup.rows.length, db.rows.length)
    assert.equal(backup.workflow.alerts.length, db.workflow!.alerts.length)
    assert.equal(backup.questionnaire?.versions.length, db.questionnaire!.versions.length)
    assert.equal(backup.questionnaire?.responses.length, db.questionnaire!.responses.length)
    assert.equal('accounts' in backup, false)

    const person = db.rows.find((row): row is Person => row.kind === 'person')!
    const modifiedName = '备份前已修改姓名'
    db.rows = db.rows.map((row) =>
      row.id === person.id && row.kind === 'person' ? { ...row, name: modifiedName } : row
    ) as Entry[]
    const resetPath = await resetBusinessSnapshot(db, config, 10)
    const resetBackup = await readBusinessBackup(resetPath)
    const modified = resetBackup.rows.find((row) => row.id === person.id) as Person
    assert.equal(modified.name, modifiedName)
    const restored = db.rows.find((row) => row.id === person.id) as Person
    assert.notEqual(restored.name, modifiedName)
    const files = await readdir(dir)
    assert.equal(files.filter((name) => name.endsWith('.json')).length, 2)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
