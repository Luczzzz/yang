import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../src/business/seed'
import { repository } from '../src/business/repository'
import { demoStaff, workflow } from '../src/business/workflow'
import type { Actor, StaffMember } from '../src/business/workflow'

const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }

function staffOf(role: StaffMember['role'], unit?: string) {
  const member = demoStaff.find(
    (item) => item.role === role && (unit === undefined || item.unit === unit)
  )
  assert.ok(member, `缺少示例人员：${role} ${unit ?? ''}`)
  return member
}

function actorOf(member: StaffMember): Actor {
  return member.unit
    ? { id: member.id, name: member.name, role: member.role, unit: member.unit }
    : { id: member.id, name: member.name, role: member.role }
}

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

let sourceCounter = 0

function prepareTask(db = database(), unit = '县公安局') {
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  const flow = workflow(db, admin)
  const alert = flow.registerAlert(
    {
      source: { department: '县公安局', recordId: `SR-T-${unit}-${++sourceCounter}` },
      category: '防犯罪',
      level: '中风险',
      personId: person.id
    },
    '2026-12-16 08:00'
  )
  const result = flow.evaluateAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '需要跟进',
      tasks: [
        {
          title: '核查情况',
          requirements: '提交核查记录',
          unit,
          dueDate: '2026-12-18 18:00'
        }
      ]
    },
    '2026-12-16 09:00'
  )
  return { db, flow, alert, task: result.tasks[0] }
}

test('新任务待分派，本单位管理员指派责任人后进入办理中并通知责任人和单位管理员', () => {
  const { db, task } = prepareTask()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const otherAdmin = actorOf(staffOf('unit_admin', '县教育局'))
  const responsible = staffOf('responsible', '县公安局')
  const otherResponsible = staffOf('responsible', '县教育局')
  const assigned = workflow(db, unitAdmin).assignTask(
    task.id,
    { assigneeId: responsible.id },
    '2026-12-16 10:00'
  )
  assert.equal(task.state, '办理中')
  assert.equal(assigned.state, '办理中')
  assert.equal(assigned.assigneeId, responsible.id)
  assert.equal(assigned.dueDate, '2026-12-18 18:00')
  assert.equal(assigned.history.at(-1)?.action, '指派责任人')
  assert.equal(assigned.history.at(-1)?.operator.id, unitAdmin.id)
  assert.equal(assigned.history.at(-1)?.toAssigneeId, responsible.id)
  assert.ok(assigned.history.some((item) => item.action === '创建任务'))
  const notification = db.workflow!.notifications!.at(-1)!
  assert.equal(notification.type, '任务分派')
  assert.ok(notification.recipientIds.includes(responsible.id))
  assert.equal(notification.recipientIds.includes(unitAdmin.id), true)
  assert.ok(notification.recipientIds.every((id) => demoStaff.some((item) => item.id === id)))
  assert.throws(
    () =>
      workflow(db, otherAdmin).assignTask(
        task.id,
        { assigneeId: responsible.id },
        '2026-12-16 10:05'
      ),
    /本单位|分管单位/
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).assignTask(
        task.id,
        { assigneeId: responsible.id },
        '2026-12-16 10:06'
      ),
    /待分派/
  )

  const fresh = prepareTask()
  const freshAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  assert.throws(
    () =>
      workflow(fresh.db, admin).assignTask(
        fresh.task.id,
        { assigneeId: responsible.id, reason: '代为指派' },
        '2026-12-16 10:00'
      ),
    /已有管理员|不能代为指派/
  )
  assert.throws(
    () =>
      workflow(fresh.db, freshAdmin).assignTask(
        fresh.task.id,
        { assigneeId: otherResponsible.id },
        '2026-12-16 10:00'
      ),
    /责任人/
  )
  assert.throws(
    () =>
      workflow(fresh.db, freshAdmin).assignTask(
        fresh.task.id,
        { assigneeId: 'missing-staff' },
        '2026-12-16 10:00'
      ),
    /责任人/
  )
  assert.throws(
    () =>
      workflow(fresh.db, actorOf(responsible)).assignTask(fresh.task.id, {
        assigneeId: responsible.id
      }),
    /管理员|权限|指派/
  )
  assert.equal(fresh.task.state, '待分派')
})

test('单位没有管理员时平台管理员可代为指派并记录原因', () => {
  const unit = '县妇联'
  const { db, flow, task } = prepareTask(database(), unit)
  const responsible = staffOf('responsible', unit)
  assert.throws(
    () =>
      workflow(db, admin).assignTask(task.id, { assigneeId: responsible.id }, '2026-12-16 10:00'),
    /原因/
  )
  assert.equal(db.workflow!.tasks.find((item) => item.id === task.id)?.state, '待分派')
  const assigned = workflow(db, admin).assignTask(
    task.id,
    { assigneeId: responsible.id, reason: '该单位暂未配置管理员' },
    '2026-12-16 10:10'
  )
  assert.equal(assigned.state, '办理中')
  assert.equal(assigned.assigneeId, responsible.id)
  const record = assigned.history.at(-1)!
  assert.equal(record.action, '指派责任人')
  assert.equal(record.reason, '该单位暂未配置管理员')
  assert.equal(record.onBehalf, true)
  assert.equal(record.operator.role, 'platform_admin')
  const notification = db.workflow!.notifications!.at(-1)!
  assert.ok(notification.recipientIds.includes(responsible.id))
  assert.ok(notification.recipientIds.includes(admin.id))
  assert.equal(
    flow.getAlert(db.workflow!.alerts[0].id).id,
    flow.getAlert(db.workflow!.alerts[0].id).id
  )
})

test('责任人提交反馈后进入待审核，单位管理员审核通过后办结并留存记录', () => {
  const { db, task } = prepareTask()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const responsible = staffOf('responsible', '县公安局')
  const otherResponsible = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )[1]
  assert.ok(otherResponsible)
  workflow(db, unitAdmin).assignTask(task.id, { assigneeId: responsible.id }, '2026-12-16 10:00')
  assert.throws(
    () =>
      workflow(db, actorOf(otherResponsible)).submitResponse(
        task.id,
        { explanation: '已完成核查', result: '已完成' },
        '2026-12-16 11:00'
      ),
    /责任人|指派/
  )
  assert.throws(
    () =>
      workflow(db, admin).submitResponse(
        task.id,
        { explanation: '已完成核查', result: '已完成' },
        '2026-12-16 11:00'
      ),
    /责任人/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(responsible)).submitResponse(
        task.id,
        { explanation: ' ', result: '已完成' },
        '2026-12-16 11:00'
      ),
    /办理说明/
  )
  const submitted = workflow(db, actorOf(responsible)).submitResponse(
    task.id,
    { explanation: '已完成核查并登记', result: '已完成' },
    '2026-12-16 11:10'
  )
  assert.equal(submitted.state, '待审核')
  assert.equal(submitted.responses.length, 1)
  assert.equal(submitted.responses[0].explanation, '已完成核查并登记')
  assert.equal(submitted.responses[0].result, '已完成')
  assert.equal(submitted.responses[0].operator.id, responsible.id)
  assert.equal(submitted.responses[0].at, '2026-12-16 11:10')
  assert.equal(submitted.history.at(-1)?.action, '提交反馈')
  assert.equal(submitted.responses[0].review, undefined)
  assert.equal(submitted.dueDate, '2026-12-18 18:00')
  const pendingNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(pendingNotice.type, '任务待审核')
  assert.ok(pendingNotice.recipientIds.includes(unitAdmin.id))
  assert.throws(
    () =>
      workflow(db, actorOf(responsible)).submitResponse(
        task.id,
        { explanation: '重复提交', result: '已完成' },
        '2026-12-16 11:20'
      ),
    /待审核|状态/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(staffOf('unit_admin', '县教育局'))).reviewTask(
        task.id,
        { decision: '通过' },
        '2026-12-16 12:00'
      ),
    /本单位|分管单位/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(responsible)).reviewTask(
        task.id,
        { decision: '通过' },
        '2026-12-16 12:00'
      ),
    /管理员|审核/
  )
  const approved = workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '通过', comment: '核查完整' },
    '2026-12-16 12:10'
  )
  assert.equal(approved.state, '已办结')
  assert.equal(approved.responses[0].review?.decision, '通过')
  assert.equal(approved.responses[0].review?.comment, '核查完整')
  assert.equal(approved.responses[0].review?.operator.id, unitAdmin.id)
  assert.equal(approved.responses[0].review?.at, '2026-12-16 12:10')
  assert.equal(approved.history.at(-1)?.action, '审核通过')
  assert.equal(approved.dueDate, '2026-12-18 18:00')
  const doneNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(doneNotice.type, '任务办结')
  assert.ok(doneNotice.recipientIds.includes(responsible.id))
  assert.throws(
    () => workflow(db, unitAdmin).reviewTask(task.id, { decision: '通过' }, '2026-12-16 12:20'),
    /待审核|状态/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(responsible)).submitResponse(
        task.id,
        { explanation: '办结后继续提交', result: '已完成' },
        '2026-12-16 12:30'
      ),
    /办理中|状态/
  )
})

test('退回必须有审核意见，任务回到办理中并保留多轮反馈和审核历史', () => {
  const { db, task } = prepareTask()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const responsible = actorOf(staffOf('responsible', '县公安局'))
  workflow(db, unitAdmin).assignTask(task.id, { assigneeId: responsible.id }, '2026-12-16 10:00')
  workflow(db, responsible).submitResponse(
    task.id,
    { explanation: '第一轮反馈', result: '已完成' },
    '2026-12-16 11:00'
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).reviewTask(
        task.id,
        { decision: '退回', comment: ' ' },
        '2026-12-16 12:00'
      ),
    /审核意见/
  )
  assert.equal(task.state, '待审核')
  const returned = workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '退回', comment: '请补充现场照片说明' },
    '2026-12-16 12:10'
  )
  assert.equal(returned.state, '办理中')
  assert.equal(returned.assigneeId, responsible.id)
  assert.equal(returned.dueDate, '2026-12-18 18:00')
  assert.equal(returned.responses.length, 1)
  assert.equal(returned.responses[0].review?.decision, '退回')
  assert.equal(returned.responses[0].review?.comment, '请补充现场照片说明')
  assert.equal(returned.history.at(-1)?.action, '审核退回')
  const returnNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(returnNotice.type, '任务退回')
  assert.ok(returnNotice.recipientIds.includes(responsible.id))
  assert.ok(returnNotice.recipientIds.includes(unitAdmin.id))
  const second = workflow(db, responsible).submitResponse(
    task.id,
    { explanation: '已补充说明', result: '已完成' },
    '2026-12-16 13:00'
  )
  assert.equal(second.state, '待审核')
  assert.equal(second.responses.length, 2)
  assert.equal(second.responses[0].explanation, '第一轮反馈')
  assert.equal(second.responses[1].explanation, '已补充说明')
  const resubmitNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(resubmitNotice.type, '重新提交反馈')
  const approved = workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '通过' },
    '2026-12-16 14:00'
  )
  assert.equal(approved.state, '已办结')
  assert.equal(approved.responses.length, 2)
  assert.equal(approved.responses[0].review?.decision, '退回')
  assert.equal(approved.responses[1].review?.decision, '通过')
  assert.deepEqual(
    approved.history.map((item) => item.action),
    ['创建任务', '指派责任人', '提交反馈', '审核退回', '提交反馈', '审核通过']
  )
})

test('无法完成或不适用反馈必须说明原因且仍需单位管理员审核', () => {
  const { db, task } = prepareTask()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const responsible = actorOf(staffOf('responsible', '县公安局'))
  workflow(db, unitAdmin).assignTask(task.id, { assigneeId: responsible.id }, '2026-12-16 10:00')
  for (const result of ['无法完成', '不适用'] as const) {
    assert.throws(
      () =>
        workflow(db, responsible).submitResponse(
          task.id,
          { explanation: `${result}说明`, result },
          '2026-12-16 11:00'
        ),
      /原因/
    )
    assert.throws(
      () =>
        workflow(db, responsible).submitResponse(
          task.id,
          { explanation: `${result}说明`, result, reason: '  ' },
          '2026-12-16 11:00'
        ),
      /原因/
    )
    assert.equal(task.state, '办理中')
  }
  const exceptional = workflow(db, responsible).submitResponse(
    task.id,
    { explanation: '联系不上监护人', result: '无法完成', reason: '监护人长期外出' },
    '2026-12-16 11:10'
  )
  assert.equal(exceptional.state, '待审核')
  assert.equal(exceptional.responses[0].reason, '监护人长期外出')
  const reviewed = workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '退回', comment: '请继续联系学校' },
    '2026-12-16 12:00'
  )
  assert.equal(reviewed.state, '办理中')
  const second = workflow(db, responsible).submitResponse(
    task.id,
    { explanation: '不属于本任务范围', result: '不适用', reason: '由其他单位负责' },
    '2026-12-16 13:00'
  )
  assert.equal(second.state, '待审核')
  assert.equal(second.responses.length, 2)
  const completed = workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '通过', comment: '已确认' },
    '2026-12-16 14:00'
  )
  assert.equal(completed.state, '已办结')
})

test('任务派发、反馈与审核记录持久化，重置恢复演示人员，并拒绝非法任务状态', () => {
  const storage = memory()
  const first = repository(storage)
  const db = first.load()
  const seededTaskCount = db.workflow!.tasks.length
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  let taskId = ''
  first.change((current) => {
    const flow = workflow(current, admin)
    const alert = flow.registerAlert(
      {
        source: { department: '县公安局', recordId: 'SR-PERSIST-2' },
        category: '防犯罪',
        level: '中风险',
        personId: person.id
      },
      '2026-12-16 08:00'
    )
    taskId = flow.evaluateAlert(
      alert.id,
      {
        outcome: '形成任务',
        tasks: [
          {
            title: '核查情况',
            requirements: '提交核查记录',
            unit: '县公安局',
            dueDate: '2026-12-18 18:00'
          }
        ]
      },
      '2026-12-16 09:00'
    ).tasks[0].id
    const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
    const responsible = actorOf(staffOf('responsible', '县公安局'))
    workflow(current, unitAdmin).assignTask(
      taskId,
      { assigneeId: responsible.id },
      '2026-12-16 10:00'
    )
    workflow(current, responsible).submitResponse(
      taskId,
      { explanation: '第一轮', result: '已完成' },
      '2026-12-16 11:00'
    )
    workflow(current, unitAdmin).reviewTask(
      taskId,
      { decision: '退回', comment: '补充材料' },
      '2026-12-16 12:00'
    )
    workflow(current, responsible).submitResponse(
      taskId,
      { explanation: '第二轮', result: '已完成' },
      '2026-12-16 13:00'
    )
    workflow(current, unitAdmin).reviewTask(taskId, { decision: '通过' }, '2026-12-16 14:00')
  })
  const reloaded = repository(storage).load()
  const task = reloaded.workflow!.tasks.find((item) => item.id === taskId)!
  assert.equal(task.state, '已办结')
  assert.equal(task.responses.length, 2)
  assert.equal(task.responses[0].review?.decision, '退回')
  assert.equal(task.responses[1].review?.decision, '通过')
  assert.deepEqual(
    task.history.map((item) => item.action),
    ['创建任务', '指派责任人', '提交反馈', '审核退回', '提交反馈', '审核通过']
  )
  assert.ok(
    reloaded.workflow!.staff!.some((item) => item.id === staffOf('responsible', '县公安局').id)
  )
  assert.ok(reloaded.workflow!.notifications!.length >= 5)

  const restored = first.reset()
  assert.equal(restored.workflow?.tasks.length, seededTaskCount)
  assert.ok(!restored.workflow!.tasks.some((item) => item.id === taskId))
  assert.ok(restored.workflow?.staff?.some((item) => item.id === 'admin-1'))

  const key = [...storage.values.keys()][0]
  const base = JSON.parse(storage.getItem(key)!)
  const tamper = (mutate: (data: any) => void, expected: RegExp) => {
    const copy = JSON.parse(JSON.stringify(base))
    mutate(copy)
    storage.setItem(key, JSON.stringify(copy))
    assert.throws(() => repository(storage).load(), expected)
  }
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
        operator: { id: 'admin-1', name: '平台管理员', role: 'platform_admin' },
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
          dueDate: '2026-12-18 18:00',
          state: '待审核',
          assigneeId: null,
          responses: [],
          history: [],
          createdAt: '2026-12-16 09:00',
          updatedAt: '2026-12-16 09:00'
        }
      ],
      staff: demoStaff
    }
  }, /办理人|反馈/)
  tamper((data) => {
    data.workflow = {
      alerts: [validAlert],
      tasks: [
        {
          id: 'RW-3',
          alertId: 'YJ-1',
          title: '核查情况',
          requirements: '提交核查记录',
          unit: '县公安局',
          dueDate: '2026-12-18 18:00',
          state: '办理中',
          assigneeId: 'missing-id',
          responses: [],
          history: [],
          createdAt: '2026-12-16 09:00',
          updatedAt: '2026-12-16 09:00'
        }
      ],
      staff: demoStaff
    }
  }, /办理人|责任人/)
  tamper((data) => {
    data.workflow = {
      alerts: [validAlert],
      tasks: [],
      staff: demoStaff,
      notifications: [
        {
          id: 'TZ-1',
          at: '2026-12-16 09:00',
          type: '任务分派',
          recipientIds: ['missing-id'],
          message: '测试'
        }
      ]
    }
  }, /通知|接收人/)
})
