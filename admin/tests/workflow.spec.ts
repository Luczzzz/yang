import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../src/business/seed'
import { repository } from '../src/business/repository'
import { workflow } from '../src/business/workflow'
import type { Actor } from '../src/business/workflow'

const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
const unitAdmin: Actor = { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' }
const responsible: Actor = { id: 'person-1', name: '责任人', role: 'responsible', unit: '县公安局' }

function database() {
  return seed(1_800_000_000_000)
}

function memory() {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  }
}

test('每条来源记录分别形成预警并保留来源信息，不自动合并', () => {
  const db = database()
  const before = db.workflow?.alerts.length ?? 0
  const flow = workflow(db, admin)
  const first = flow.registerAlert(
    {
      source: { department: '县人民医院', recordId: 'SR-001' },
      category: '防自杀',
      level: '高风险',
      time: '2026-12-16 08:00',
      place: '县人民医院'
    },
    '2026-12-16 09:00'
  )
  const second = flow.registerAlert(
    {
      source: { department: '县人民医院', recordId: 'SR-002' },
      category: '防自杀',
      level: '高风险',
      time: '2026-12-16 08:00',
      place: '县人民医院'
    },
    '2026-12-16 09:01'
  )
  assert.equal(first.source.department, '县人民医院')
  assert.equal(first.source.recordId, 'SR-001')
  assert.equal(first.identityStatus, '待核实')
  assert.equal(first.personId, null)
  assert.notEqual(first.id, second.id)
  assert.equal(db.workflow?.alerts.length, before + 2)
  assert.equal(flow.getAlert(first.id).source.recordId, 'SR-001')
  assert.throws(() => workflow(db, unitAdmin).getAlert(first.id), /平台管理员/)
  assert.throws(
    () =>
      flow.registerAlert({
        source: { department: '县人民医院', recordId: 'SR-001' },
        category: '防自杀',
        level: '高风险'
      }),
    /已形成预警/
  )
})

test('仅平台管理员可以执行平台工作流操作', () => {
  const db = database()
  const before = db.workflow?.alerts.length ?? 0
  const attempt = (actor: Actor) =>
    workflow(db, actor).registerAlert({
      source: { department: '县公安局', recordId: `SR-${actor.role}` },
      category: '防犯罪',
      level: '中风险'
    })
  assert.throws(() => attempt(unitAdmin), /平台管理员/)
  assert.throws(() => attempt(responsible), /平台管理员/)
  assert.equal(db.workflow?.alerts.length ?? 0, before)
})

test('未匹配身份的预警进入待核实并可关联人员、结束为身份无法确认及重新打开核实', () => {
  const db = database()
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  const flow = workflow(db, admin)
  const alert = flow.registerAlert(
    {
      source: { department: '县公安局', recordId: 'SR-ID-1' },
      category: '防犯罪',
      level: '中风险'
    },
    '2026-12-16 09:00'
  )
  assert.equal(alert.identityStatus, '待核实')
  assert.equal(alert.personId, null)
  assert.throws(() => flow.verifyIdentity(alert.id, 'missing-person', '2026-12-16 09:10'), /人员/)
  const verified = flow.verifyIdentity(alert.id, person.id, '2026-12-16 09:10')
  assert.equal(verified.identityStatus, '待评估')
  assert.equal(verified.personId, person.id)
  assert.equal(verified.verificationHistory.at(-1)?.action, '关联人员')
  assert.equal(verified.verificationHistory.at(-1)?.personId, person.id)
  assert.equal(verified.verificationHistory.at(-1)?.operator.name, '平台管理员')
  assert.throws(() => flow.verifyIdentity(alert.id, person.id, '2026-12-16 09:15'), /待核实/)

  const other = flow.registerAlert(
    {
      source: { department: '县教育局', recordId: 'SR-ID-2' },
      category: '防性侵',
      level: '高风险'
    },
    '2026-12-16 09:20'
  )
  assert.throws(() => flow.markIdentityUnconfirmed(other.id, ' ', '2026-12-16 09:25'), /说明/)
  const unconfirmed = flow.markIdentityUnconfirmed(other.id, '无对应人员档案', '2026-12-16 09:25')
  assert.equal(unconfirmed.identityStatus, '身份无法确认')
  assert.equal(unconfirmed.verificationHistory.at(-1)?.action, '身份无法确认')
  assert.equal(unconfirmed.verificationHistory.at(-1)?.reason, '无对应人员档案')
  assert.throws(() => flow.verifyIdentity(other.id, person.id, '2026-12-16 09:30'), /重新打开核实/)
  assert.throws(
    () => flow.markIdentityUnconfirmed(other.id, '再试一次', '2026-12-16 09:30'),
    /待核实/
  )

  const reopened = flow.reopenIdentityVerification(other.id, '2026-12-16 09:35')
  assert.equal(reopened.identityStatus, '待核实')
  assert.equal(reopened.verificationHistory.length, 3)
  assert.deepEqual(
    reopened.verificationHistory.map((item) => item.action),
    ['登记预警', '身份无法确认', '重新打开核实']
  )
  const reverified = flow.verifyIdentity(other.id, person.id, '2026-12-16 09:40')
  assert.equal(reverified.identityStatus, '待评估')
  assert.equal(reverified.personId, person.id)
  assert.deepEqual(
    reverified.verificationHistory.map((item) => item.action),
    ['登记预警', '身份无法确认', '重新打开核实', '关联人员']
  )
})

test('平台管理员记录评估结论，无需形成任务必须填写说明且评估与任务状态分开保存', () => {
  const db = database()
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  const flow = workflow(db, admin)
  const pending = flow.registerAlert(
    {
      source: { department: '县公安局', recordId: 'SR-EV-1' },
      category: '防犯罪',
      level: '中风险'
    },
    '2026-12-16 10:00'
  )
  assert.throws(
    () =>
      flow.evaluateAlert(
        pending.id,
        { outcome: '无需形成任务', explanation: '误报' },
        '2026-12-16 10:05'
      ),
    /核实/
  )
  flow.verifyIdentity(pending.id, person.id, '2026-12-16 10:05')
  assert.throws(
    () =>
      flow.evaluateAlert(
        pending.id,
        { outcome: '无需形成任务', explanation: '  ' },
        '2026-12-16 10:10'
      ),
    /说明/
  )
  assert.throws(
    () =>
      flow.evaluateAlert(
        pending.id,
        {
          outcome: '无需形成任务',
          explanation: '误报',
          tasks: [
            {
              title: '不应创建',
              requirements: '不应创建',
              unit: '县公安局',
              dueDate: '2026-12-17 12:00'
            }
          ]
        } as never,
        '2026-12-16 10:10'
      ),
    /不能创建任务/
  )
  const result = flow.evaluateAlert(
    pending.id,
    { outcome: '无需形成任务', explanation: '经核实为重复登记，无需派单' },
    '2026-12-16 10:10'
  )
  assert.equal(result.tasks.length, 0)
  assert.equal(result.alert.evaluations.length, 1)
  assert.equal(result.alert.evaluations[0].outcome, '无需形成任务')
  assert.equal(result.alert.evaluations[0].explanation, '经核实为重复登记，无需派单')
  assert.equal(result.alert.evaluations[0].operator.name, '平台管理员')
  assert.equal(result.alert.evaluations[0].at, '2026-12-16 10:10')
  assert.deepEqual(result.alert.evaluations[0].taskIds, [])
  assert.throws(
    () =>
      flow.evaluateAlert(
        pending.id,
        { outcome: '无需形成任务', explanation: '再次评估' },
        '2026-12-16 10:20'
      ),
    /已完成评估/
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).evaluateAlert(
        pending.id,
        { outcome: '无需形成任务', explanation: '越权' },
        '2026-12-16 10:25'
      ),
    /平台管理员/
  )
})

test('形成任务评估必须至少创建一项任务，并记录每项任务的标题、办理要求、分管单位和截止时间', () => {
  const db = database()
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  const tasksBefore = db.workflow?.tasks.length ?? 0
  const flow = workflow(db, admin)
  const alert = flow.registerAlert(
    {
      source: { department: '县教育局', recordId: 'SR-EV-2' },
      category: '防性侵',
      level: '高风险',
      personId: person.id
    },
    '2026-12-16 11:00'
  )
  assert.throws(
    () =>
      flow.evaluateAlert(
        alert.id,
        { outcome: '形成任务', explanation: '需多部门跟进', tasks: [] },
        '2026-12-16 11:05'
      ),
    /至少.*任务/
  )
  assert.equal(alert.evaluations.length, 0)
  assert.throws(
    () =>
      flow.evaluateAlert(
        alert.id,
        {
          outcome: '形成任务',
          explanation: '需多部门跟进',
          tasks: [
            {
              title: '开展家访',
              requirements: '确认监护情况',
              unit: '县教育局',
              dueDate: ''
            }
          ]
        },
        '2026-12-16 11:05'
      ),
    /截止时间/
  )
  assert.equal(alert.evaluations.length, 0)
  assert.equal(db.workflow?.tasks.length ?? 0, tasksBefore)
  const result = flow.evaluateAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '需多部门跟进',
      tasks: [
        {
          title: '开展家访',
          requirements: '确认监护情况并提交记录',
          unit: '县教育局',
          dueDate: '2026-12-18 18:00'
        },
        {
          title: '核查场所登记',
          requirements: '调取旅馆入住记录',
          unit: '县公安局',
          dueDate: '2026-12-17 12:00'
        }
      ]
    },
    '2026-12-16 11:10'
  )
  assert.equal(result.alert.evaluations.length, 1)
  assert.equal(result.alert.evaluations[0].outcome, '形成任务')
  assert.equal(result.tasks.length, 2)
  assert.deepEqual(
    result.alert.evaluations[0].taskIds,
    result.tasks.map((task) => task.id)
  )
  for (const task of result.tasks) {
    assert.equal(task.alertId, alert.id)
    assert.equal(task.state, '待分派')
    assert.ok(task.title)
    assert.ok(task.requirements)
    assert.ok(task.unit)
    assert.ok(task.dueDate)
  }
  assert.deepEqual(
    new Set(result.tasks.map((task) => task.unit)),
    new Set(['县教育局', '县公安局'])
  )
  assert.equal(result.alert.evaluations[0].operator.name, '平台管理员')
  assert.equal(result.alert.evaluations[0].at, '2026-12-16 11:10')
})

test('更正风险类别或等级时记录原因并保留原值和评估上下文', () => {
  const db = database()
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  const flow = workflow(db, admin)
  const alert = flow.registerAlert(
    {
      source: { department: '县人民医院', recordId: 'SR-CR-1' },
      category: '防自杀',
      level: '高风险',
      personId: person.id
    },
    '2026-12-16 12:00'
  )
  flow.evaluateAlert(
    alert.id,
    { outcome: '无需形成任务', explanation: '已由医院跟进' },
    '2026-12-16 12:05'
  )
  assert.throws(
    () => flow.correctAlertRisk(alert.id, { level: '中风险', reason: ' ' }, '2026-12-16 12:10'),
    /原因/
  )
  assert.throws(
    () => flow.correctAlertRisk(alert.id, { level: '中风险', reason: '' }, '2026-12-16 12:10'),
    /原因/
  )
  assert.throws(
    () => flow.correctAlertRisk(alert.id, { level: '中风险' } as never, '2026-12-16 12:10'),
    /原因/
  )
  assert.throws(
    () =>
      flow.correctAlertRisk(
        alert.id,
        { category: '防自杀', level: '高风险', reason: '无变化' },
        '2026-12-16 12:10'
      ),
    /未发生变化/
  )
  const corrected = flow.correctAlertRisk(
    alert.id,
    { category: '其他', level: '中风险', reason: '核实后调整风险判断' },
    '2026-12-16 12:15'
  )
  assert.equal(corrected.category, '其他')
  assert.equal(corrected.level, '中风险')
  assert.equal(corrected.corrections.length, 1)
  assert.deepEqual(corrected.corrections[0].before, { category: '防自杀', level: '高风险' })
  assert.deepEqual(corrected.corrections[0].after, { category: '其他', level: '中风险' })
  assert.equal(corrected.corrections[0].reason, '核实后调整风险判断')
  assert.equal(corrected.corrections[0].operator.name, '平台管理员')
  assert.equal(corrected.corrections[0].at, '2026-12-16 12:15')
  assert.equal(corrected.evaluations[0].outcome, '无需形成任务')
  assert.equal(corrected.evaluations[0].explanation, '已由医院跟进')
  assert.throws(
    () =>
      flow.correctAlertRisk(alert.id, { level: '中风险', reason: '无变化' }, '2026-12-16 12:20'),
    /未发生变化/
  )
  const onlyLevel = flow.correctAlertRisk(
    alert.id,
    { level: '低风险', reason: '情况稳定' },
    '2026-12-16 12:25'
  )
  assert.equal(onlyLevel.category, '其他')
  assert.equal(onlyLevel.level, '低风险')
  assert.deepEqual(onlyLevel.corrections[1].before, { category: '其他', level: '中风险' })
  assert.deepEqual(onlyLevel.corrections[1].after, { category: '其他', level: '低风险' })
  assert.throws(
    () =>
      workflow(db, unitAdmin).correctAlertRisk(
        alert.id,
        { level: '高风险', reason: '越权' },
        '2026-12-16 12:30'
      ),
    /平台管理员/
  )
})

test('仓储保存并重新加载预警、任务、来源与操作历史，并可重置', () => {
  const storage = memory()
  const first = repository(storage)
  const db = first.load()
  const baselineAlerts = db.workflow!.alerts.length
  const baselineTasks = db.workflow!.tasks.length
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  first.change((current) => {
    const flow = workflow(current, admin)
    const alert = flow.registerAlert(
      {
        source: { department: '县人民医院', recordId: 'SR-P-1' },
        category: '防自杀',
        level: '高风险',
        time: '2026-12-16 08:00',
        place: '县人民医院'
      },
      '2026-12-16 09:00'
    )
    const other = flow.registerAlert(
      {
        source: { department: '县公安局', recordId: 'SR-P-2' },
        category: '防犯罪',
        level: '中风险'
      },
      '2026-12-16 09:05'
    )
    flow.markIdentityUnconfirmed(other.id, '暂无对应人员档案', '2026-12-16 09:10')
    flow.reopenIdentityVerification(other.id, '2026-12-16 09:20')
    flow.verifyIdentity(alert.id, person.id, '2026-12-16 09:30')
    flow.evaluateAlert(
      alert.id,
      {
        outcome: '形成任务',
        explanation: '需要多部门跟进',
        tasks: [
          {
            title: '开展家访',
            requirements: '确认监护情况并提交记录',
            unit: '县教育局',
            dueDate: '2026-12-18 18:00'
          },
          {
            title: '核查场所登记',
            requirements: '调取旅馆入住记录',
            unit: '县公安局',
            dueDate: '2026-12-17 12:00'
          }
        ]
      },
      '2026-12-16 09:40'
    )
    flow.correctAlertRisk(
      alert.id,
      { level: '中风险', reason: '复核后调整等级' },
      '2026-12-16 09:50'
    )
  })

  const second = repository(storage)
  const reloaded = second.load()
  assert.equal(reloaded.workflow?.alerts.length, baselineAlerts + 2)
  assert.equal(reloaded.workflow?.tasks.length, baselineTasks + 2)
  const alert = reloaded.workflow!.alerts.find((item) => item.source.recordId === 'SR-P-1')!
  assert.equal(alert.source.department, '县人民医院')
  assert.equal(alert.personId, person.id)
  assert.equal(alert.identityStatus, '待评估')
  assert.equal(alert.category, '防自杀')
  assert.equal(alert.level, '中风险')
  assert.equal(alert.verificationHistory.at(-1)?.action, '关联人员')
  assert.equal(alert.evaluations.length, 1)
  assert.equal(alert.evaluations[0].outcome, '形成任务')
  assert.equal(alert.evaluations[0].taskIds.length, 2)
  assert.equal(alert.corrections.length, 1)
  assert.deepEqual(alert.corrections[0].before, { category: '防自杀', level: '高风险' })
  assert.deepEqual(alert.corrections[0].after, { category: '防自杀', level: '中风险' })
  const other = reloaded.workflow!.alerts.find((item) => item.source.recordId === 'SR-P-2')!
  assert.deepEqual(
    other.verificationHistory.map((item) => item.action),
    ['登记预警', '身份无法确认', '重新打开核实']
  )
  const tasks = reloaded.workflow!.tasks.filter((task) => task.alertId === alert.id)
  assert.deepEqual(
    tasks.map((task) => task.state),
    ['待分派', '待分派']
  )

  const restored = first.reset()
  assert.equal(restored.workflow?.alerts.length, baselineAlerts)
  assert.equal(restored.workflow?.tasks.length, baselineTasks)
  assert.ok(!restored.workflow!.alerts.some((item) => item.source.recordId === 'SR-P-1'))
  assert.equal(repository(storage).load().workflow?.alerts.length, baselineAlerts)
})

test('仓储加载时拒绝格式错误或状态组合非法的预警和任务数据', () => {
  const storage = memory()
  const first = repository(storage)
  first.load()
  const key = [...storage.values.keys()][0]
  const base = JSON.parse(storage.getItem(key)!)
  const personId = base.rows.find((row: any) => row.kind === 'person' && row.active).id

  const tamper = (mutate: (data: any) => void, expected: RegExp) => {
    const copy = JSON.parse(JSON.stringify(base))
    mutate(copy)
    storage.setItem(key, JSON.stringify(copy))
    assert.throws(() => repository(storage).load(), expected)
  }

  tamper((data) => {
    data.workflow = { alerts: {}, tasks: [] }
  }, /业务流程数据格式错误/)
  tamper((data) => {
    data.workflow = {
      alerts: [
        {
          id: 'YJ-1',
          source: { department: '县公安局', recordId: 'SR-X' },
          category: '防犯罪',
          level: '中风险',
          time: '2026-12-16 09:00',
          place: '',
          personId: null,
          identityStatus: '待评估',
          verificationHistory: [],
          evaluations: [],
          corrections: [],
          createdAt: '2026-12-16 09:00',
          updatedAt: '2026-12-16 09:00'
        }
      ],
      tasks: []
    }
  }, /缺少关联人员/)
  tamper((data) => {
    data.workflow = {
      alerts: [
        {
          id: 'YJ-1',
          source: { department: '县公安局', recordId: 'SR-X' },
          category: '防犯罪',
          level: '中风险',
          time: '2026-12-16 09:00',
          place: '',
          personId,
          identityStatus: '待评估',
          verificationHistory: [],
          evaluations: [
            {
              outcome: '形成任务',
              explanation: '',
              operator: { id: 'a', name: '管理员', role: 'platform_admin' },
              at: '2026-12-16 09:00',
              taskIds: []
            }
          ],
          corrections: [],
          createdAt: '2026-12-16 09:00',
          updatedAt: '2026-12-16 09:00'
        }
      ],
      tasks: []
    }
  }, /至少关联一项任务/)
  const validAlert = {
    id: 'YJ-1',
    source: { department: '县公安局', recordId: 'SR-X' },
    category: '防犯罪',
    level: '中风险',
    time: '2026-12-16 09:00',
    place: '',
    personId: null,
    identityStatus: '待核实',
    verificationHistory: [
      {
        at: '2026-12-16 09:00',
        operator: { id: 'a', name: '管理员', role: 'platform_admin' },
        action: '登记预警'
      }
    ],
    evaluations: [],
    corrections: [],
    createdAt: '2026-12-16 09:00',
    updatedAt: '2026-12-16 09:00'
  }
  tamper((data) => {
    data.workflow = {
      alerts: [validAlert],
      tasks: [
        {
          id: 'RW-2',
          alertId: 'YJ-1',
          title: '核查情况',
          requirements: '提交核查记录',
          unit: '县公安局',
          dueDate: '',
          state: '待分派',
          createdAt: '2026-12-16 09:00',
          updatedAt: '2026-12-16 09:00'
        }
      ]
    }
  }, /截止时间/)
  tamper((data) => {
    data.workflow = {
      alerts: [validAlert],
      tasks: [
        {
          id: 'RW-2',
          alertId: 'YJ-404',
          title: '核查情况',
          requirements: '提交核查记录',
          unit: '县公安局',
          dueDate: '2026-12-17 12:00',
          state: '待分派',
          createdAt: '2026-12-16 09:00',
          updatedAt: '2026-12-16 09:00'
        }
      ]
    }
  }, /任务关联的预警不存在/)
})
