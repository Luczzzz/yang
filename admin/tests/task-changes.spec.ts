import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../src/business/seed'
import { repository } from '../src/business/repository'
import { demoStaff, isOverdueTask, workflow } from '../src/business/workflow'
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

function prepareTask(db = database(), unit = '县公安局', dueDate = '2026-12-18 18:00') {
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  const flow = workflow(db, admin)
  const alert = flow.registerAlert(
    {
      source: { department: unit, recordId: `SR-C-${unit}-${++sourceCounter}` },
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
          dueDate
        }
      ]
    },
    '2026-12-16 09:00'
  )
  return { db, flow, alert, task: result.tasks[0] }
}

function prepareAssigned(unit = '县公安局', dueDate = '2026-12-18 18:00') {
  const prepared = prepareTask(database(), unit, dueDate)
  const unitAdmin = actorOf(staffOf('unit_admin', unit))
  const responsible = staffOf('responsible', unit)
  const assigned = workflow(prepared.db, unitAdmin).assignTask(
    prepared.task.id,
    { assigneeId: responsible.id },
    '2026-12-16 10:00'
  )
  return { ...prepared, unitAdmin, responsible, assigned }
}

test('本单位管理员改派任务，记录前后责任人并保持办理状态和原反馈历史', () => {
  const { db, task, assigned } = prepareAssigned()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const [first, second] = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )
  assert.equal(first.id, assigned.assigneeId)
  assert.throws(
    () =>
      workflow(db, unitAdmin).reassignTask(
        task.id,
        { assigneeId: second.id, reason: ' ' },
        '2026-12-16 11:00'
      ),
    /原因/
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).reassignTask(
        task.id,
        { assigneeId: first.id, reason: '无变化' },
        '2026-12-16 11:00'
      ),
    /改派|相同|责任人/
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).reassignTask(
        task.id,
        { assigneeId: staffOf('responsible', '县教育局').id, reason: '跨单位' },
        '2026-12-16 11:00'
      ),
    /责任人|单位/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(second)).reassignTask(
        task.id,
        { assigneeId: second.id, reason: '越权' },
        '2026-12-16 11:00'
      ),
    /管理员|权限|改派/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(staffOf('unit_admin', '县教育局'))).reassignTask(
        task.id,
        { assigneeId: second.id, reason: '越权' },
        '2026-12-16 11:00'
      ),
    /本单位|分管单位/
  )
  const reassigned = workflow(db, unitAdmin).reassignTask(
    task.id,
    { assigneeId: second.id, reason: '原责任人临时抽调' },
    '2026-12-16 11:10'
  )
  assert.equal(reassigned.state, '办理中')
  assert.equal(reassigned.assigneeId, second.id)
  assert.equal(reassigned.dueDate, '2026-12-18 18:00')
  const record = reassigned.history.at(-1)!
  assert.equal(record.action, '改派责任人')
  assert.equal(record.fromAssigneeId, first.id)
  assert.equal(record.toAssigneeId, second.id)
  assert.equal(record.operator.id, unitAdmin.id)
  assert.equal(record.at, '2026-12-16 11:10')
  assert.equal(record.reason, '原责任人临时抽调')
  const notification = db.workflow!.notifications!.at(-1)!
  assert.equal(notification.type, '任务改派')
  assert.ok(notification.recipientIds.includes(second.id))
  assert.ok(notification.recipientIds.includes(first.id))
  assert.ok(notification.recipientIds.includes(unitAdmin.id))
  assert.throws(
    () =>
      workflow(db, actorOf(first)).submitResponse(
        task.id,
        { explanation: '旧责任人提交', result: '已完成' },
        '2026-12-16 11:20'
      ),
    /责任人|指派/
  )
})

test('改派被退回任务不清除已有反馈、审核历史或原截止时间', () => {
  const { db, task, responsible } = prepareAssigned()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const second = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )[1]
  workflow(db, actorOf(responsible)).submitResponse(
    task.id,
    { explanation: '第一轮反馈', result: '已完成' },
    '2026-12-16 11:00'
  )
  workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '退回', comment: '请补充材料' },
    '2026-12-16 12:00'
  )
  assert.equal(task.state, '办理中')
  assert.equal(task.dueDate, '2026-12-18 18:00')
  const reassigned = workflow(db, unitAdmin).reassignTask(
    task.id,
    { assigneeId: second.id, reason: '原责任人无法继续办理' },
    '2026-12-16 13:00'
  )
  assert.equal(reassigned.state, '办理中')
  assert.equal(reassigned.dueDate, '2026-12-18 18:00')
  assert.equal(reassigned.responses.length, 1)
  assert.equal(reassigned.responses[0].explanation, '第一轮反馈')
  assert.equal(reassigned.responses[0].review?.decision, '退回')
  assert.equal(reassigned.responses[0].review?.comment, '请补充材料')
  assert.deepEqual(
    reassigned.history.map((item) => item.action),
    ['创建任务', '指派责任人', '提交反馈', '审核退回', '改派责任人']
  )
})

test('跨单位调整由平台管理员操作，记录变更并通知相关责任人且保留历史', () => {
  const { db, task, responsible } = prepareAssigned()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const oldAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const newAdmin = actorOf(staffOf('unit_admin', '县教育局'))
  workflow(db, actorOf(responsible)).submitResponse(
    task.id,
    { explanation: '已核查', result: '已完成' },
    '2026-12-16 11:00'
  )
  workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '退回', comment: '请移交教育部门' },
    '2026-12-16 12:00'
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).changeTaskUnit(
        task.id,
        { unit: '县教育局', reason: '改由教育部门办理' },
        '2026-12-16 13:00'
      ),
    /平台管理员/
  )
  assert.throws(
    () =>
      workflow(db, admin).changeTaskUnit(
        task.id,
        { unit: '县公安局', reason: '未变更' },
        '2026-12-16 13:00'
      ),
    /相同|已属于|变更/
  )
  assert.throws(
    () =>
      workflow(db, admin).changeTaskUnit(
        task.id,
        { unit: '县教育局', reason: ' ' },
        '2026-12-16 13:00'
      ),
    /原因/
  )
  const changed = workflow(db, admin).changeTaskUnit(
    task.id,
    { unit: '县教育局', reason: '经核实应由教育部门办理' },
    '2026-12-16 13:10'
  )
  assert.equal(changed.unit, '县教育局')
  assert.equal(changed.state, '待分派')
  assert.equal(changed.assigneeId, null)
  assert.equal(changed.dueDate, '2026-12-18 18:00')
  assert.equal(changed.responses.length, 1)
  assert.equal(changed.responses[0].review?.decision, '退回')
  assert.equal(changed.history.at(-1)?.action, '调整归属单位')
  assert.equal(changed.history.at(-1)?.fromUnit, '县公安局')
  assert.equal(changed.history.at(-1)?.toUnit, '县教育局')
  assert.equal(changed.history.at(-1)?.fromAssigneeId, responsible.id)
  assert.equal(changed.history.at(-1)?.reason, '经核实应由教育部门办理')
  assert.equal(changed.history.at(-1)?.operator.id, admin.id)
  const notification = db.workflow!.notifications!.at(-1)!
  assert.equal(notification.type, '任务归属调整')
  assert.ok(notification.recipientIds.includes(responsible.id))
  assert.ok(notification.recipientIds.includes(oldAdmin.id))
  assert.ok(notification.recipientIds.includes(newAdmin.id))
  assert.throws(() => workflow(db, actorOf(responsible)).getTask(task.id), /无权/)
})

test('责任人或单位管理员申请延期，平台管理员批准后更新截止时间并通知相关人员', () => {
  const { db, task, responsible } = prepareAssigned()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const responsibleActor = actorOf(responsible)
  assert.throws(
    () =>
      workflow(db, responsibleActor).requestExtension(
        task.id,
        { proposedDueDate: '2026-12-20 18:00', reason: ' ' },
        '2026-12-16 11:00'
      ),
    /原因/
  )
  assert.throws(
    () =>
      workflow(db, responsibleActor).requestExtension(
        task.id,
        { proposedDueDate: '2026-12-17 18:00', reason: '提前完成' },
        '2026-12-16 11:00'
      ),
    /晚于|延期/
  )
  assert.throws(
    () =>
      workflow(db, admin).requestExtension(
        task.id,
        { proposedDueDate: '2026-12-20 18:00', reason: '平台申请' },
        '2026-12-16 11:00'
      ),
    /责任人|管理员|申请/
  )
  const requested = workflow(db, responsibleActor).requestExtension(
    task.id,
    { proposedDueDate: '2026-12-20 18:00', reason: '需补充走访记录' },
    '2026-12-16 11:10'
  )
  assert.equal(requested.dueDate, '2026-12-18 18:00')
  assert.equal(requested.requests.length, 1)
  const request = requested.requests[0]
  assert.equal(request.type, '延期')
  assert.equal(request.status, '待处理')
  assert.equal(request.proposedDueDate, '2026-12-20 18:00')
  assert.equal(request.reason, '需补充走访记录')
  assert.equal(request.operator.id, responsible.id)
  assert.equal(request.at, '2026-12-16 11:10')
  assert.equal(requested.history.at(-1)?.action, '申请延期')
  const requestNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(requestNotice.type, '延期申请')
  assert.ok(requestNotice.recipientIds.includes(admin.id))
  assert.ok(requestNotice.recipientIds.includes('admin-2'))
  assert.throws(
    () =>
      workflow(db, responsibleActor).requestExtension(
        task.id,
        { proposedDueDate: '2026-12-21 18:00', reason: '再次申请' },
        '2026-12-16 11:20'
      ),
    /待处理|已有/
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).decideExtension(
        task.id,
        request.id,
        { decision: '批准', reason: '同意' },
        '2026-12-16 12:00'
      ),
    /平台管理员/
  )
  assert.throws(
    () =>
      workflow(db, admin).decideExtension(
        task.id,
        request.id,
        { decision: '批准', reason: ' ' },
        '2026-12-16 12:00'
      ),
    /原因/
  )
  const approved = workflow(db, admin).decideExtension(
    task.id,
    request.id,
    { decision: '批准', reason: '情况属实，同意延期' },
    '2026-12-16 12:10'
  )
  assert.equal(approved.dueDate, '2026-12-20 18:00')
  assert.equal(approved.state, '办理中')
  assert.equal(approved.requests[0].status, '已批准')
  assert.equal(approved.requests[0].decision?.decision, '批准')
  assert.equal(approved.requests[0].decision?.reason, '情况属实，同意延期')
  assert.equal(approved.requests[0].decision?.operator.id, admin.id)
  assert.equal(approved.requests[0].decision?.at, '2026-12-16 12:10')
  const approvedHistory = approved.history.at(-1)!
  assert.equal(approvedHistory.action, '批准延期')
  assert.equal(approvedHistory.beforeDueDate, '2026-12-18 18:00')
  assert.equal(approvedHistory.afterDueDate, '2026-12-20 18:00')
  assert.equal(approvedHistory.reason, '情况属实，同意延期')
  assert.equal(approvedHistory.operator.id, admin.id)
  const approvedNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(approvedNotice.type, '任务延期')
  assert.ok(approvedNotice.recipientIds.includes(responsible.id))
  assert.ok(approvedNotice.recipientIds.includes(unitAdmin.id))
  assert.throws(
    () =>
      workflow(db, admin).decideExtension(
        task.id,
        request.id,
        { decision: '拒绝', reason: '重复处理' },
        '2026-12-16 12:20'
      ),
    /已处理/
  )
})

test('平台管理员拒绝延期保持原截止时间并通知申请人，单位管理员也可申请延期', () => {
  const { db, task, responsible } = prepareAssigned()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const requested = workflow(db, unitAdmin).requestExtension(
    task.id,
    { proposedDueDate: '2026-12-21 18:00', reason: '走访对象外出' },
    '2026-12-16 11:00'
  )
  const request = requested.requests.at(-1)!
  assert.equal(request.operator.id, unitAdmin.id)
  const rejected = workflow(db, admin).decideExtension(
    task.id,
    request.id,
    { decision: '拒绝', reason: '未说明需要延期的充分理由' },
    '2026-12-16 12:00'
  )
  assert.equal(rejected.dueDate, '2026-12-18 18:00')
  assert.equal(rejected.state, '办理中')
  assert.equal(rejected.requests[0].status, '已拒绝')
  assert.equal(rejected.requests[0].decision?.decision, '拒绝')
  assert.equal(rejected.history.at(-1)?.action, '拒绝延期')
  assert.equal(rejected.history.at(-1)?.reason, '未说明需要延期的充分理由')
  const notice = db.workflow!.notifications!.at(-1)!
  assert.equal(notice.type, '延期拒绝')
  assert.ok(notice.recipientIds.includes(responsible.id))
  assert.ok(notice.recipientIds.includes(unitAdmin.id))
  assert.equal(rejected.dueDate, '2026-12-18 18:00')
})

test('平台管理员可填写原因撤销任务并保留已有反馈，单位管理员只能申请撤销', () => {
  const { db, task, responsible } = prepareAssigned()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const responsibleActor = actorOf(responsible)
  workflow(db, responsibleActor).submitResponse(
    task.id,
    { explanation: '已完成初步核查', result: '已完成' },
    '2026-12-16 11:00'
  )
  workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '退回', comment: '需继续核查' },
    '2026-12-16 12:00'
  )
  const [firstResponsible] = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )
  assert.throws(
    () => workflow(db, unitAdmin).cancelTask(task.id, { reason: '越权撤销' }, '2026-12-16 13:00'),
    /平台管理员/
  )
  assert.throws(
    () => workflow(db, admin).cancelTask(task.id, { reason: ' ' }, '2026-12-16 13:00'),
    /原因/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(firstResponsible)).requestCancellation(
        task.id,
        { reason: '责任人申请' },
        '2026-12-16 13:00'
      ),
    /管理员|申请/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(staffOf('unit_admin', '县教育局'))).requestCancellation(
        task.id,
        { reason: '其他单位申请' },
        '2026-12-16 13:00'
      ),
    /本单位|分管单位/
  )
  assert.throws(
    () => workflow(db, unitAdmin).requestCancellation(task.id, { reason: ' ' }, '2026-12-16 13:00'),
    /原因/
  )
  const requested = workflow(db, unitAdmin).requestCancellation(
    task.id,
    { reason: '对象已迁出辖区' },
    '2026-12-16 13:10'
  )
  assert.equal(requested.state, '办理中')
  assert.equal(requested.requests.length, 1)
  const request = requested.requests[0]
  assert.equal(request.type, '撤销')
  assert.equal(request.status, '待处理')
  assert.equal(request.reason, '对象已迁出辖区')
  assert.equal(request.operator.id, unitAdmin.id)
  assert.equal(requested.history.at(-1)?.action, '申请撤销')
  const requestNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(requestNotice.type, '撤销申请')
  assert.ok(requestNotice.recipientIds.includes(admin.id))
  assert.ok(requestNotice.recipientIds.includes('admin-2'))
  assert.throws(
    () =>
      workflow(db, unitAdmin).requestCancellation(
        task.id,
        { reason: '重复申请' },
        '2026-12-16 13:20'
      ),
    /待处理|已有/
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).decideCancellation(
        task.id,
        request.id,
        { decision: '批准', reason: '同意撤销' },
        '2026-12-16 14:00'
      ),
    /平台管理员/
  )
  const canceled = workflow(db, admin).decideCancellation(
    task.id,
    request.id,
    { decision: '批准', reason: '已核实对象迁出' },
    '2026-12-16 14:10'
  )
  assert.equal(canceled.state, '已撤销')
  assert.equal(canceled.responses.length, 1)
  assert.equal(canceled.responses[0].explanation, '已完成初步核查')
  assert.equal(canceled.responses[0].review?.decision, '退回')
  assert.equal(canceled.requests[0].status, '已批准')
  assert.equal(canceled.requests[0].decision?.operator.id, admin.id)
  assert.equal(canceled.requests[0].decision?.reason, '已核实对象迁出')
  const history = canceled.history.at(-1)!
  assert.equal(history.action, '撤销任务')
  assert.equal(history.reason, '已核实对象迁出')
  assert.equal(history.operator.id, admin.id)
  const notice = db.workflow!.notifications!.at(-1)!
  assert.equal(notice.type, '任务撤销')
  assert.ok(notice.recipientIds.includes(responsible.id))
  assert.ok(notice.recipientIds.includes(unitAdmin.id))
  assert.throws(
    () => workflow(db, admin).cancelTask(task.id, { reason: '重复撤销' }, '2026-12-16 14:20'),
    /已撤销|不可|终结/
  )
  assert.throws(
    () =>
      workflow(db, unitAdmin).assignTask(
        task.id,
        { assigneeId: responsible.id },
        '2026-12-16 14:30'
      ),
    /待分派|状态/
  )
  assert.throws(
    () =>
      workflow(db, responsibleActor).submitResponse(
        task.id,
        { explanation: '撤销后提交', result: '已完成' },
        '2026-12-16 14:30'
      ),
    /办理中|状态/
  )
})

test('平台管理员可直接撤销任务，也可拒绝撤销申请使任务保持原状态', () => {
  const direct = prepareAssigned()
  const directAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const directResponsible = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )[0]
  assert.throws(
    () => workflow(direct.db, admin).cancelTask(direct.task.id, { reason: '' }, '2026-12-16 14:00'),
    /原因/
  )
  const canceled = workflow(direct.db, admin).cancelTask(
    direct.task.id,
    { reason: '预警已由其他流程处理' },
    '2026-12-16 14:10'
  )
  assert.equal(canceled.state, '已撤销')
  assert.equal(canceled.history.at(-1)?.action, '撤销任务')
  assert.equal(canceled.history.at(-1)?.reason, '预警已由其他流程处理')
  const directNotice = direct.db.workflow!.notifications!.at(-1)!
  assert.equal(directNotice.type, '任务撤销')
  assert.ok(directNotice.recipientIds.includes(directResponsible.id))
  assert.ok(directNotice.recipientIds.includes(directAdmin.id))

  const second = prepareAssigned()
  const secondAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const secondResponsible = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )[0]
  const requested = workflow(second.db, secondAdmin).requestCancellation(
    second.task.id,
    { reason: '对象已迁出' },
    '2026-12-16 14:00'
  )
  const request = requested.requests[0]
  assert.throws(
    () =>
      workflow(second.db, admin).decideCancellation(
        second.task.id,
        request.id,
        { decision: '拒绝', reason: ' ' },
        '2026-12-16 14:10'
      ),
    /原因/
  )
  const rejected = workflow(second.db, admin).decideCancellation(
    second.task.id,
    request.id,
    { decision: '拒绝', reason: '仍需继续办理' },
    '2026-12-16 14:20'
  )
  assert.equal(rejected.state, '办理中')
  assert.equal(rejected.requests[0].status, '已拒绝')
  assert.equal(rejected.requests[0].decision?.decision, '拒绝')
  assert.equal(rejected.history.at(-1)?.action, '拒绝撤销')
  assert.equal(rejected.history.at(-1)?.reason, '仍需继续办理')
  const notice = second.db.workflow!.notifications!.at(-1)!
  assert.equal(notice.type, '撤销拒绝')
  assert.ok(notice.recipientIds.includes(secondResponsible.id))
  assert.ok(notice.recipientIds.includes(secondAdmin.id))
})

test('任务到期前提醒责任人和单位管理员，逾期提醒并升级通知平台管理员', () => {
  const { db, task, responsible } = prepareAssigned()
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  assert.throws(() => workflow(db, unitAdmin).runDueReminders('2026-12-17 19:00'), /平台管理员/)
  const beforeCount = db.workflow!.notifications!.length
  assert.deepEqual(workflow(db, admin).runDueReminders('2026-12-16 12:00'), [])
  assert.equal(db.workflow!.notifications!.length, beforeCount)
  const beforeDue = workflow(db, admin).runDueReminders('2026-12-17 19:00')
  assert.equal(beforeDue.length, 1)
  const dueNotice = beforeDue[0]
  assert.equal(dueNotice.type, '任务临期提醒')
  assert.equal(dueNotice.taskId, task.id)
  assert.equal(dueNotice.dueDate, '2026-12-18 18:00')
  assert.ok(dueNotice.recipientIds.includes(responsible.id))
  assert.ok(dueNotice.recipientIds.includes(unitAdmin.id))
  assert.equal(dueNotice.recipientIds.includes(admin.id), false)
  assert.equal(workflow(db, admin).runDueReminders('2026-12-17 19:00').length, 0)
  const overdue = workflow(db, admin).runDueReminders('2026-12-18 18:30')
  assert.equal(overdue.length, 1)
  const overdueNotice = overdue[0]
  assert.equal(overdueNotice.type, '任务逾期提醒')
  assert.equal(overdueNotice.taskId, task.id)
  assert.ok(overdueNotice.recipientIds.includes(responsible.id))
  assert.ok(overdueNotice.recipientIds.includes(unitAdmin.id))
  assert.ok(overdueNotice.recipientIds.includes(admin.id))
  assert.ok(overdueNotice.recipientIds.includes('admin-2'))
  assert.equal(workflow(db, admin).runDueReminders('2026-12-18 18:30').length, 0)
  const repeated = workflow(db, admin).runDueReminders('2026-12-19 18:31')
  assert.equal(repeated.length, 1)
  assert.equal(repeated[0].type, '任务逾期提醒')
  assert.ok(repeated[0].recipientIds.includes(admin.id))
})

test('到期提醒支持配置提前时点、重复间隔和渠道，且不提醒已办结或已撤销任务', () => {
  const configurable = prepareAssigned('县公安局', '2026-12-20 18:00')
  const configNotice = workflow(configurable.db, admin).runDueReminders('2026-12-18 19:00', {
    leadHours: 48,
    repeatHours: 12,
    channel: '短信'
  })
  assert.equal(configNotice.length, 1)
  assert.equal(configNotice[0].type, '任务临期提醒')
  assert.equal(configNotice[0].channel, '短信')
  assert.equal(
    workflow(configurable.db, admin).runDueReminders('2026-12-19 06:00', {
      leadHours: 48,
      repeatHours: 12,
      channel: '短信'
    }).length,
    0
  )
  assert.equal(
    workflow(configurable.db, admin).runDueReminders('2026-12-19 08:00', {
      leadHours: 48,
      repeatHours: 12,
      channel: '短信'
    }).length,
    1
  )

  const completed = prepareAssigned('县公安局', '2026-12-18 18:00')
  const completedAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  workflow(completed.db, actorOf(completed.responsible)).submitResponse(
    completed.task.id,
    { explanation: '已办结', result: '已完成' },
    '2026-12-16 11:00'
  )
  workflow(completed.db, completedAdmin).reviewTask(
    completed.task.id,
    { decision: '通过' },
    '2026-12-16 12:00'
  )
  assert.equal(
    workflow(completed.db, admin)
      .runDueReminders('2026-12-19 10:00')
      .filter((item) => item.taskId === completed.task.id).length,
    0
  )
  const canceled = prepareAssigned('县公安局', '2026-12-18 18:00')
  workflow(canceled.db, admin).cancelTask(
    canceled.task.id,
    { reason: '不再需要办理' },
    '2026-12-16 12:00'
  )
  assert.equal(
    workflow(canceled.db, admin)
      .runDueReminders('2026-12-19 10:00')
      .filter((item) => item.taskId === canceled.task.id).length,
    0
  )
})

test('待分派任务也提醒单位管理员，逾期升级通知平台管理员，公共逾期规则保持一致', () => {
  const { db, task } = prepareTask(database(), '县公安局', '2026-12-18 18:00')
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  assert.equal(task.state, '待分派')
  const beforeDue = workflow(db, admin).runDueReminders('2026-12-17 19:00')
  assert.equal(beforeDue.length, 1)
  const notice = beforeDue[0]
  assert.equal(notice.type, '任务临期提醒')
  assert.equal(notice.taskId, task.id)
  assert.ok(notice.recipientIds.includes(unitAdmin.id))
  assert.equal(notice.recipientIds.includes(admin.id), false)
  assert.equal(notice.recipientIds.includes(staffOf('responsible', '县公安局').id), false)
  const overdue = workflow(db, admin).runDueReminders('2026-12-18 18:30')
  assert.equal(overdue.length, 1)
  assert.equal(overdue[0].type, '任务逾期提醒')
  assert.ok(overdue[0].recipientIds.includes(unitAdmin.id))
  assert.ok(overdue[0].recipientIds.includes(admin.id))
  assert.ok(overdue[0].recipientIds.includes('admin-2'))
  assert.equal(isOverdueTask(task, new Date('2026-12-17 19:00').getTime()), false)
  assert.equal(isOverdueTask(task, new Date('2026-12-18 18:30').getTime()), true)
  assert.equal(isOverdueTask({ ...task, state: '已办结' }, 0), false)
  assert.equal(isOverdueTask({ ...task, state: '已撤销' }, 0), false)
})

function prepareCompleted(unit = '县公安局') {
  const prepared = prepareAssigned(unit)
  const unitAdmin = actorOf(staffOf('unit_admin', unit))
  workflow(prepared.db, actorOf(prepared.responsible)).submitResponse(
    prepared.task.id,
    { explanation: '已完成全部核查', result: '已完成' },
    '2026-12-16 11:00'
  )
  const completed = workflow(prepared.db, unitAdmin).reviewTask(
    prepared.task.id,
    { decision: '通过', comment: '符合要求' },
    '2026-12-16 12:00'
  )
  return { ...prepared, unitAdmin, completed }
}

test('经手已办结任务的人可查看并追加跟进，任务保持已办结', () => {
  const { db, task, responsible, unitAdmin, completed } = prepareCompleted()
  assert.equal(completed.state, '已办结')
  const unitAdminMember = staffOf('unit_admin', '县公安局')
  assert.equal(workflow(db, admin).getTask(task.id).state, '已办结')
  assert.equal(workflow(db, unitAdmin).getTask(task.id).id, task.id)
  assert.equal(workflow(db, actorOf(responsible)).getTask(task.id).id, task.id)
  assert.throws(
    () => workflow(db, actorOf(staffOf('unit_admin', '县教育局'))).getTask(task.id),
    /无权/
  )
  const otherResponsible = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )[1]
  assert.throws(() => workflow(db, actorOf(otherResponsible)).getTask(task.id), /无权/)
  assert.throws(
    () => workflow(db, admin).addFollowUp(task.id, { note: ' ' }, '2026-12-17 09:00'),
    /内容|跟进/
  )
  assert.throws(
    () =>
      workflow(db, actorOf(otherResponsible)).addFollowUp(
        task.id,
        { note: '无关人员跟进' },
        '2026-12-17 09:00'
      ),
    /无权/
  )
  const adminFollow = workflow(db, admin).addFollowUp(
    task.id,
    { note: '平台管理员补充回访情况' },
    '2026-12-17 09:10'
  )
  const unitFollow = workflow(db, unitAdmin).addFollowUp(
    task.id,
    { note: '单位管理员登记后续进展' },
    '2026-12-17 09:20'
  )
  const personFollow = workflow(db, actorOf(responsible)).addFollowUp(
    task.id,
    { note: '责任人电话回访情况' },
    '2026-12-17 09:30'
  )
  assert.equal(adminFollow.state, '已办结')
  assert.equal(unitFollow.state, '已办结')
  assert.equal(personFollow.state, '已办结')
  assert.equal(personFollow.followUps.length, 3)
  assert.equal(personFollow.followUps[0].note, '平台管理员补充回访情况')
  assert.equal(personFollow.followUps[0].operator.id, admin.id)
  assert.equal(personFollow.followUps[2].operator.id, responsible.id)
  assert.equal(personFollow.followUps[2].at, '2026-12-17 09:30')
  assert.deepEqual(
    personFollow.history.slice(-3).map((item) => item.action),
    ['追加跟进', '追加跟进', '追加跟进']
  )
  assert.equal(personFollow.dueDate, '2026-12-18 18:00')
  assert.equal(personFollow.responses.length, 1)
  assert.equal(personFollow.responses[0].review?.decision, '通过')
  assert.ok(unitAdminMember)

  const active = prepareAssigned()
  assert.throws(
    () =>
      workflow(active.db, admin).addFollowUp(
        active.task.id,
        { note: '办理中不能追加跟进' },
        '2026-12-17 09:40'
      ),
    /已办结/
  )
  assert.throws(
    () =>
      workflow(active.db, admin).createRelatedTask(
        active.task.id,
        {
          title: '后续任务',
          requirements: '继续办理',
          unit: '县公安局',
          dueDate: '2026-12-25 18:00',
          reason: '提前创建'
        },
        '2026-12-17 09:50'
      ),
    /已办结|已撤销/
  )
})

test('平台管理员可在已办结任务上创建关联新任务，原任务保持办结并留存跟进', () => {
  const { db, task, unitAdmin, completed, responsible } = prepareCompleted()
  workflow(db, admin).addFollowUp(task.id, { note: '已办结后继续观察' }, '2026-12-17 09:00')
  assert.equal(completed.state, '已办结')
  assert.throws(
    () =>
      workflow(db, unitAdmin).createRelatedTask(
        task.id,
        {
          title: '开展二次核查',
          requirements: '核实最新情况',
          unit: '县公安局',
          dueDate: '2026-12-25 18:00',
          reason: '出现新情况'
        },
        '2026-12-17 10:00'
      ),
    /平台管理员/
  )
  assert.throws(
    () =>
      workflow(db, admin).createRelatedTask(
        task.id,
        {
          title: '开展二次核查',
          requirements: '核实最新情况',
          unit: '县公安局',
          dueDate: '2026-12-25 18:00',
          reason: ' '
        },
        '2026-12-17 10:00'
      ),
    /原因/
  )
  assert.throws(
    () =>
      workflow(db, admin).createRelatedTask(
        task.id,
        {
          title: '开展二次核查',
          requirements: '核实最新情况',
          unit: '县公安局',
          dueDate: '',
          reason: '出现新情况'
        },
        '2026-12-17 10:00'
      ),
    /截止时间/
  )
  const related = workflow(db, admin).createRelatedTask(
    task.id,
    {
      title: '开展二次核查',
      requirements: '核实最新情况并提交记录',
      unit: '县公安局',
      dueDate: '2026-12-25 18:00',
      reason: '出现新情况，需要正式跟进'
    },
    '2026-12-17 10:10'
  )
  assert.notEqual(related.id, task.id)
  assert.equal(related.alertId, task.alertId)
  assert.equal(related.state, '待分派')
  assert.equal(related.assigneeId, null)
  assert.equal(related.relatedTaskId, task.id)
  assert.equal(related.title, '开展二次核查')
  assert.equal(related.dueDate, '2026-12-25 18:00')
  assert.equal(related.history[0].action, '创建任务')
  assert.equal(related.history[0].relatedTaskId, task.id)
  assert.equal(related.history[0].reason, '出现新情况，需要正式跟进')
  assert.equal(related.history[0].operator.id, admin.id)
  assert.equal(task.state, '已办结')
  assert.equal(task.followUps.length, 1)
  assert.equal(task.responses.length, 1)
  const sourceHistory = task.history.at(-1)!
  assert.equal(sourceHistory.action, '创建关联任务')
  assert.equal(sourceHistory.relatedTaskId, related.id)
  assert.equal(sourceHistory.reason, '出现新情况，需要正式跟进')
  assert.equal(sourceHistory.operator.id, admin.id)
  assert.ok(db.workflow!.tasks.some((item) => item.id === related.id))
  assert.ok(workflow(db, actorOf(responsible)).getTask(task.id).followUps.length === 1)

  const canceled = prepareAssigned()
  workflow(canceled.db, admin).cancelTask(
    canceled.task.id,
    { reason: '转交其他渠道' },
    '2026-12-16 12:00'
  )
  const fromCanceled = workflow(canceled.db, admin).createRelatedTask(
    canceled.task.id,
    {
      title: '正式跟进任务',
      requirements: '按新渠道重新办理',
      unit: '县公安局',
      dueDate: '2026-12-25 18:00',
      reason: '撤销后仍需正式办理'
    },
    '2026-12-16 13:00'
  )
  assert.equal(fromCanceled.relatedTaskId, canceled.task.id)
  assert.equal(fromCanceled.state, '待分派')
  assert.equal(canceled.task.state, '已撤销')
})

test('改派或跨单位调整后曾经办已办结任务的原责任人和原单位管理员仍可查看并追加跟进', () => {
  const reassigned = prepareAssigned()
  const reassignedAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const [first, second] = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )
  workflow(reassigned.db, reassignedAdmin).reassignTask(
    reassigned.task.id,
    { assigneeId: second.id, reason: '原责任人无法继续' },
    '2026-12-16 11:00'
  )
  workflow(reassigned.db, actorOf(second)).submitResponse(
    reassigned.task.id,
    { explanation: '已完成', result: '已完成' },
    '2026-12-16 12:00'
  )
  workflow(reassigned.db, reassignedAdmin).reviewTask(
    reassigned.task.id,
    { decision: '通过' },
    '2026-12-16 13:00'
  )
  assert.equal(workflow(reassigned.db, actorOf(first)).getTask(reassigned.task.id).state, '已办结')
  const followed = workflow(reassigned.db, actorOf(first)).addFollowUp(
    reassigned.task.id,
    { note: '原责任人补充说明' },
    '2026-12-16 14:00'
  )
  assert.equal(followed.followUps.length, 1)

  const moved = prepareAssigned()
  const oldAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const newAdmin = actorOf(staffOf('unit_admin', '县教育局'))
  const newResponsible = actorOf(staffOf('responsible', '县教育局'))
  workflow(moved.db, admin).changeTaskUnit(
    moved.task.id,
    { unit: '县教育局', reason: '改由教育部门办理' },
    '2026-12-16 11:00'
  )
  workflow(moved.db, newAdmin).assignTask(
    moved.task.id,
    { assigneeId: newResponsible.id },
    '2026-12-16 11:10'
  )
  workflow(moved.db, newResponsible).submitResponse(
    moved.task.id,
    { explanation: '教育部门已完成', result: '已完成' },
    '2026-12-16 12:00'
  )
  workflow(moved.db, newAdmin).reviewTask(moved.task.id, { decision: '通过' }, '2026-12-16 13:00')
  assert.equal(workflow(moved.db, oldAdmin).getTask(moved.task.id).state, '已办结')
  const oldAdminFollowed = workflow(moved.db, oldAdmin).addFollowUp(
    moved.task.id,
    { note: '原单位管理员补充历史情况' },
    '2026-12-16 14:00'
  )
  assert.equal(oldAdminFollowed.followUps.length, 1)
})

test('任务变更、延期、撤销、跟进、关联任务和提醒持久化，并拒绝非法变更数据', () => {
  const storage = memory()
  const first = repository(storage)
  const initial = first.load()
  const seededTaskCount = initial.workflow!.tasks.length
  const seededNotificationCount = initial.workflow!.notifications!.length
  let completedId = ''
  let canceledId = ''
  let relatedId = ''
  const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
  const firstResponsible = staffOf('responsible', '县公安局')
  const secondResponsible = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )[1]
  first.change((current) => {
    const person = current.rows.find((row) => row.kind === 'person' && row.active)!
    const flow = workflow(current, admin)
    const alert = flow.registerAlert(
      {
        source: { department: '县公安局', recordId: 'SR-PERSIST-3' },
        category: '防犯罪',
        level: '中风险',
        personId: person.id
      },
      '2026-12-16 08:00'
    )
    const created = flow.evaluateAlert(
      alert.id,
      {
        outcome: '形成任务',
        explanation: '需要办理',
        tasks: [
          {
            title: '核查情况',
            requirements: '提交核查记录',
            unit: '县公安局',
            dueDate: '2026-12-18 18:00'
          },
          {
            title: '协助劝导',
            requirements: '上门劝导',
            unit: '县公安局',
            dueDate: '2026-12-18 18:00'
          }
        ]
      },
      '2026-12-16 09:00'
    )
    completedId = created.tasks[0].id
    canceledId = created.tasks[1].id
    workflow(current, unitAdmin).assignTask(
      completedId,
      { assigneeId: firstResponsible.id },
      '2026-12-16 10:00'
    )
    workflow(current, unitAdmin).reassignTask(
      completedId,
      { assigneeId: secondResponsible.id, reason: '原责任人临时抽调' },
      '2026-12-16 10:30'
    )
    const extensionRequest = workflow(current, actorOf(secondResponsible))
      .requestExtension(
        completedId,
        { proposedDueDate: '2026-12-20 18:00', reason: '需补充走访' },
        '2026-12-16 11:00'
      )
      .requests.at(-1)!
    workflow(current, admin).decideExtension(
      completedId,
      extensionRequest.id,
      { decision: '批准', reason: '同意延期' },
      '2026-12-16 11:30'
    )
    workflow(current, actorOf(secondResponsible)).submitResponse(
      completedId,
      { explanation: '已完成核查', result: '已完成' },
      '2026-12-16 12:00'
    )
    workflow(current, unitAdmin).reviewTask(
      completedId,
      { decision: '通过', comment: '核查完整' },
      '2026-12-16 12:30'
    )
    workflow(current, admin).addFollowUp(
      completedId,
      { note: '办结后继续观察' },
      '2026-12-16 13:00'
    )
    relatedId = workflow(current, admin).createRelatedTask(
      completedId,
      {
        title: '二次核查',
        requirements: '核实最新情况',
        unit: '县公安局',
        dueDate: '2026-12-25 18:00',
        reason: '发现新线索'
      },
      '2026-12-16 13:30'
    ).id

    workflow(current, unitAdmin).assignTask(
      canceledId,
      { assigneeId: firstResponsible.id },
      '2026-12-16 10:00'
    )
    workflow(current, actorOf(firstResponsible)).submitResponse(
      canceledId,
      { explanation: '已完成劝导', result: '已完成' },
      '2026-12-16 11:00'
    )
    workflow(current, unitAdmin).reviewTask(
      canceledId,
      { decision: '退回', comment: '需补充记录' },
      '2026-12-16 11:30'
    )
    workflow(current, admin).runDueReminders('2026-12-17 19:00', {
      leadHours: 24,
      repeatHours: 24,
      channel: '短信'
    })
    const cancellationRequest = workflow(current, unitAdmin)
      .requestCancellation(canceledId, { reason: '对象已迁出' }, '2026-12-17 20:00')
      .requests.at(-1)!
    workflow(current, admin).decideCancellation(
      canceledId,
      cancellationRequest.id,
      { decision: '批准', reason: '已核实迁出' },
      '2026-12-17 20:30'
    )
  })

  const reloaded = repository(storage).load()
  const completed = reloaded.workflow!.tasks.find((item) => item.id === completedId)!
  assert.equal(completed.state, '已办结')
  assert.equal(completed.assigneeId, secondResponsible.id)
  assert.equal(completed.dueDate, '2026-12-20 18:00')
  assert.equal(completed.responses.length, 1)
  assert.equal(completed.followUps.length, 1)
  assert.equal(completed.followUps[0].note, '办结后继续观察')
  assert.equal(completed.requests.length, 1)
  assert.equal(completed.requests[0].status, '已批准')
  assert.equal(completed.requests[0].decision?.reason, '同意延期')
  assert.deepEqual(
    completed.history.map((item) => item.action),
    [
      '创建任务',
      '指派责任人',
      '改派责任人',
      '申请延期',
      '批准延期',
      '提交反馈',
      '审核通过',
      '追加跟进',
      '创建关联任务'
    ]
  )
  assert.equal(
    completed.history.find((item) => item.action === '改派责任人')?.fromAssigneeId,
    firstResponsible.id
  )
  assert.equal(
    completed.history.find((item) => item.action === '改派责任人')?.toAssigneeId,
    secondResponsible.id
  )
  assert.equal(
    completed.history.find((item) => item.action === '改派责任人')?.reason,
    '原责任人临时抽调'
  )
  assert.equal(completed.history.at(-1)?.relatedTaskId, relatedId)
  const related = reloaded.workflow!.tasks.find((item) => item.id === relatedId)!
  assert.equal(related.relatedTaskId, completedId)
  assert.equal(related.state, '待分派')
  assert.equal(related.alertId, completed.alertId)
  const canceled = reloaded.workflow!.tasks.find((item) => item.id === canceledId)!
  assert.equal(canceled.state, '已撤销')
  assert.equal(canceled.responses.length, 1)
  assert.equal(canceled.responses[0].review?.decision, '退回')
  assert.equal(canceled.requests[0].type, '撤销')
  assert.equal(canceled.requests[0].status, '已批准')
  assert.equal(canceled.requests[0].decision?.operator.id, admin.id)
  assert.equal(canceled.history.at(-1)?.action, '撤销任务')
  assert.ok(
    reloaded.workflow!.notifications!.some(
      (item) =>
        item.type === '任务临期提醒' &&
        item.taskId === canceledId &&
        item.channel === '短信' &&
        item.dueDate === '2026-12-18 18:00'
    )
  )
  const key = [...storage.values.keys()][0]
  const base = JSON.parse(storage.getItem(key)!)
  const restored = first.reset()
  assert.equal(restored.workflow?.tasks.length, seededTaskCount)
  assert.equal(restored.workflow?.notifications?.length, seededNotificationCount)
  assert.ok(!restored.workflow!.tasks.some((item) => item.id === completedId))
  const tamper = (mutate: (data: any) => void, expected: RegExp) => {
    const copy = JSON.parse(JSON.stringify(base))
    mutate(copy)
    storage.setItem(key, JSON.stringify(copy))
    assert.throws(() => repository(storage).load(), expected)
  }
  tamper((data) => {
    const target = data.workflow.tasks.find((item: any) => item.id === completedId)
    target.followUps[0].note = ''
  }, /追加跟进.*内容|缺少内容/)
  tamper((data) => {
    const target = data.workflow.tasks.find((item: any) => item.id === canceledId)
    target.requests[0].status = '待处理'
  }, /处理结论|重复|已处理/)
  tamper((data) => {
    const target = data.workflow.tasks.find((item: any) => item.id === completedId)
    target.relatedTaskId = 'RW-404'
  }, /关联任务不存在/)
  tamper((data) => {
    const target = data.workflow.tasks.find((item: any) => item.id === completedId)
    const record = target.history.find((item: any) => item.action === '改派责任人')
    record.reason = ''
  }, /改派.*原因|缺少原因/)
  tamper((data) => {
    const target = data.workflow.tasks.find((item: any) => item.id === canceledId)
    target.followUps.push({
      id: 'GJ-999',
      at: '2026-12-17 21:00',
      operator: { id: 'admin-1', name: '平台管理员', role: 'platform_admin' },
      note: '已撤销任务追加跟进'
    })
  }, /已办结/)
  tamper((data) => {
    const target = data.workflow.tasks.find((item: any) => item.id === completedId)
    const record = target.history.find((item: any) => item.action === '追加跟进')
    record.note = ''
  }, /追加跟进.*内容|缺少内容/)
  tamper((data) => {
    const notice = data.workflow.notifications.find((item: any) => item.type === '任务临期提醒')
    notice.recipientIds = []
  }, /接收人/)
})
