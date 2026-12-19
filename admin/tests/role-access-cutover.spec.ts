import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../src/business/seed'
import { repository } from '../src/business/repository'
import { demoStaff, workflow } from '../src/business/workflow'
import { canAccessPath, menusForRole, roleHomePath } from '../src/router/routes/staticRoutes'
import type { Actor, StaffMember } from '../src/business/workflow'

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
const admin = actorOf(staffOf('platform_admin'))
const unitAdmin = actorOf(staffOf('unit_admin', '县公安局'))
const otherUnitAdmin = actorOf(staffOf('unit_admin', '县教育局'))
const responsible = actorOf(staffOf('responsible', '县公安局'))
const otherResponsible = actorOf(staffOf('responsible', '县教育局'))
const womenResponsible = actorOf(staffOf('responsible', '县妇联'))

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
function nextSource(label: string) {
  return { department: '县公安局', recordId: `SR-05-${label}-${++sourceCounter}` }
}
const taskInput = (title: string, unit = '县公安局', dueDate = '2026-12-20 18:00') => ({
  title,
  requirements: `${title}办理要求`,
  unit,
  dueDate
})
function activePerson(db: ReturnType<typeof database>, index = 0) {
  const person = db.rows.filter((row) => row.kind === 'person' && row.active)[index]
  assert.ok(person)
  return person
}
function createAlertWithTasks(
  db: ReturnType<typeof database>,
  label: string,
  tasks = [taskInput('核查情况')]
) {
  const flow = workflow(db, admin)
  const alert = flow.registerAlert(
    {
      source: nextSource(label),
      category: '防犯罪',
      level: '中风险',
      personId: activePerson(db).id,
      time: '2026-12-16 08:00',
      place: '西屏街道'
    },
    '2026-12-16 09:00'
  )
  const result = flow.evaluateAlert(
    alert.id,
    { outcome: '形成任务', explanation: '需要跟进', tasks },
    '2026-12-16 09:10'
  )
  return { alert, tasks: result.tasks }
}

test('操作人身份必须与人员目录一致，伪造角色、单位、编号或姓名均被拒绝', () => {
  const db = database()
  const alertBefore = db.workflow!.alerts.length
  const taskBefore = db.workflow!.tasks.length
  assert.throws(
    () =>
      workflow(db, { ...unitAdmin, role: 'platform_admin' }).registerAlert({
        source: nextSource('spoof-role'),
        category: '防犯罪',
        level: '中风险'
      }),
    /人员目录不一致/
  )
  assert.throws(
    () =>
      workflow(db, { ...responsible, unit: '县教育局' }).submitResponse('RW-1', {
        explanation: '伪造单位',
        result: '已完成'
      }),
    /人员目录不一致/
  )
  assert.throws(
    () =>
      workflow(db, { ...admin, id: 'admin-404' }).registerAlert({
        source: nextSource('spoof-id'),
        category: '防犯罪',
        level: '中风险'
      }),
    /不存在于人员目录/
  )
  assert.throws(
    () => workflow(db, { ...admin, name: '伪造管理员' }).listAlertViews(),
    /人员目录不一致/
  )
  assert.throws(
    () => workflow(db, { ...unitAdmin, unit: undefined }).listTaskViews(),
    /人员目录不一致/
  )
  // 伪造身份没有写入任何预警或任务
  assert.equal(db.workflow!.alerts.length, alertBefore)
  assert.equal(db.workflow!.tasks.length, taskBefore)
  const realFlow = workflow(db, admin)
  const created = realFlow.registerAlert(
    {
      source: nextSource('real'),
      category: '防犯罪',
      level: '中风险',
      personId: activePerson(db).id
    },
    '2026-12-16 10:00'
  )
  assert.ok(created.id)
  assert.equal(db.workflow!.alerts.length, alertBefore + 1)
  assert.equal(db.workflow!.tasks.length, taskBefore)
})

test('预警与来源信息仅平台管理员可读，任务投影不泄露预警来源、人员或他人任务', () => {
  const db = database()
  const platform = workflow(db, admin)
  const alerts = platform.listAlertViews()
  assert.equal(alerts.length, db.workflow!.alerts.length)
  assert.ok(alerts.every((item) => item.source.department && item.source.recordId))
  const view = platform.getAlertView(alerts[0].id)
  const originalTitle = view.tasks[0]?.title
  const originalSource = view.source.department
  view.source.department = '篡改部门'
  if (view.tasks[0]) view.tasks[0].title = '篡改任务'
  view.evaluations.push({
    outcome: '无需形成任务',
    explanation: '篡改',
    operator: { id: 'admin-1', name: '平台管理员', role: 'platform_admin' },
    at: '2026-12-16 00:00',
    taskIds: []
  })
  const fresh = platform.getAlertView(alerts[0].id)
  assert.equal(fresh.source.department, originalSource)
  assert.equal(fresh.tasks[0]?.title, originalTitle)
  assert.equal(fresh.evaluations.length, alerts[0].evaluations.length)

  for (const actor of [unitAdmin, responsible, womenResponsible]) {
    const scoped = workflow(db, actor)
    assert.throws(() => scoped.listAlertViews(), /平台管理员/)
    assert.throws(() => scoped.getAlertView(alerts[0].id), /平台管理员/)
    assert.throws(() => scoped.getAlert(alerts[0].id), /平台管理员/)
    const tasks = scoped.listTaskViews()
    for (const task of tasks) {
      assert.equal(task.alert, null)
      assert.equal('alertId' in task, false)
      const raw = JSON.stringify(task)
      assert.equal(raw.includes('"source"'), false)
      assert.equal(raw.includes('"recordId"'), false)
    }
  }

  const policeTasks = workflow(db, unitAdmin).listTaskViews()
  assert.ok(policeTasks.length > 0)
  assert.ok(policeTasks.every((task) => task.unit === '县公安局' || task.state === '已办结'))
  const otherAdminTasks = workflow(db, otherUnitAdmin).listTaskViews()
  assert.ok(otherAdminTasks.length > 0)
  assert.ok(otherAdminTasks.every((task) => task.unit === '县教育局' || task.state === '已办结'))
  const policeIds = new Set(policeTasks.map((task) => task.id))
  for (const task of otherAdminTasks) {
    if (task.unit === '县教育局' && task.state !== '已办结') {
      assert.equal(policeIds.has(task.id), false)
      assert.throws(() => workflow(db, unitAdmin).getTaskView(task.id), /无权查看/)
    }
  }

  for (const actor of [unitAdmin, responsible]) {
    const scoped = workflow(db, actor)
    const notifications = scoped.listNotifications()
    const expectedIds = new Set(
      (db.workflow!.notifications ?? [])
        .filter((item) => item.recipientIds.includes(actor.id))
        .map((item) => item.id)
    )
    assert.ok(notifications.every((item) => expectedIds.has(item.id)))
    assert.equal(new Set(notifications.map((item) => item.id)).size, notifications.length)
    assert.ok(notifications.every((item) => !('alertId' in item)))
    if (notifications.length > 0) {
      const notice = notifications[0]
      notice.message = '篡改通知'
      const again = scoped.listNotifications().find((item) => item.id === notice.id)!
      assert.notEqual(again.message, '篡改通知')
    }
  }
})

test('任务读取限定当前任务与历史经手已办结任务，历史经手包含实际操作记录', () => {
  const db = database()
  const { alert, tasks } = createAlertWithTasks(db, 'history', [
    taskInput('跨单位办理任务', '县公安局')
  ])
  const task = tasks[0]
  workflow(db, unitAdmin).assignTask(task.id, { assigneeId: responsible.id }, '2026-12-16 10:00')
  workflow(db, responsible).submitResponse(
    task.id,
    { explanation: '已核查', result: '已完成' },
    '2026-12-16 11:00'
  )
  workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '退回', comment: '请补充材料' },
    '2026-12-16 12:00'
  )
  workflow(db, admin).changeTaskUnit(
    task.id,
    { unit: '县教育局', reason: '经核实应由教育部门办理' },
    '2026-12-16 13:00'
  )
  // 跨单位调整后原单位管理员不再有当前单位权限，且任务尚未办结
  assert.throws(() => workflow(db, unitAdmin).getTaskView(task.id), /无权查看/)
  assert.throws(() => workflow(db, responsible).getTaskView(task.id), /无权查看|任务不存在/)
  workflow(db, otherUnitAdmin).assignTask(
    task.id,
    { assigneeId: otherResponsible.id },
    '2026-12-16 14:00'
  )
  workflow(db, otherResponsible).submitResponse(
    task.id,
    { explanation: '教育部门已完成核查', result: '已完成' },
    '2026-12-16 15:00'
  )
  const completed = workflow(db, otherUnitAdmin).reviewTask(
    task.id,
    { decision: '通过', comment: '符合要求' },
    '2026-12-16 16:00'
  )
  assert.equal(completed.state, '已办结')
  // 原单位管理员、原责任人、新单位管理员均可查看已办结历史任务并追加跟进
  assert.equal(workflow(db, unitAdmin).getTaskView(task.id).state, '已办结')
  assert.equal(workflow(db, responsible).getTaskView(task.id).state, '已办结')
  assert.equal(workflow(db, otherUnitAdmin).getTaskView(task.id).state, '已办结')
  const followed = workflow(db, unitAdmin).addFollowUp(
    task.id,
    { note: '原单位管理员补充历史办理情况' },
    '2026-12-17 09:00'
  )
  assert.equal(followed.state, '已办结')
  assert.equal(workflow(db, unitAdmin).getTaskView(task.id).followUps.length, 1)
  assert.throws(
    () => workflow(db, actorOf(staffOf('unit_admin', '辖区派出所'))).getTaskView(task.id),
    /无权查看/
  )
  assert.ok(
    workflow(db, unitAdmin)
      .listTaskViews()
      .some((item) => item.id === task.id)
  )
  assert.ok(
    workflow(db, responsible)
      .listTaskViews()
      .some((item) => item.id === task.id)
  )
  assert.equal(workflow(db, admin).getTaskView(task.id).alert?.id, alert.id)
})

test('角色操作限制在业务工作流入口生效', () => {
  const db = database()
  const { alert, tasks } = createAlertWithTasks(db, 'permissions', [
    taskInput('公安任务', '县公安局'),
    taskInput('妇联任务', '县妇联')
  ])
  const [policeTask, womenTask] = tasks
  const unitAdminFlow = workflow(db, unitAdmin)
  const responsibleFlow = workflow(db, responsible)
  for (const actor of [unitAdmin, responsible, womenResponsible]) {
    const scoped = workflow(db, actor)
    assert.throws(
      () =>
        scoped.registerAlert({
          source: nextSource(`restricted-${actor.id}`),
          category: '防犯罪',
          level: '中风险'
        }),
      /平台管理员/
    )
    assert.throws(
      () => scoped.evaluateAlert(alert.id, { outcome: '无需形成任务', explanation: '越权' }),
      /平台管理员/
    )
    assert.throws(
      () => scoped.correctAlertRisk(alert.id, { level: '低风险', reason: '越权' }),
      /平台管理员/
    )
    assert.throws(() => scoped.mergeAlerts(alert.id, { mergedAlertIds: [] }), /平台管理员/)
    assert.throws(
      () => scoped.reassessAlert(alert.id, { outcome: '无需形成任务', explanation: '越权' }),
      /平台管理员/
    )
    assert.throws(() => scoped.addTask(alert.id, taskInput('越权补建'), '越权'), /平台管理员/)
    assert.throws(
      () => scoped.recordSourceChange(alert.id, { type: '更正', description: '越权' }),
      /平台管理员/
    )
    assert.throws(
      () => scoped.changeTaskUnit(policeTask.id, { unit: '县教育局', reason: '越权' }),
      /平台管理员/
    )
    assert.throws(() => scoped.cancelTask(policeTask.id, { reason: '越权' }), /平台管理员/)
    assert.throws(() => scoped.runDueReminders('2026-12-16 12:00'), /平台管理员/)
  }
  // 单位管理员不能操作其他单位任务
  assert.throws(
    () => workflow(db, otherUnitAdmin).assignTask(policeTask.id, { assigneeId: responsible.id }),
    /本单位|分管单位/
  )
  assert.throws(
    () => unitAdminFlow.assignTask(womenTask.id, { assigneeId: womenResponsible.id }),
    /本单位|分管单位/
  )
  // 平台管理员不能代替有管理员的单位指派
  assert.throws(
    () =>
      workflow(db, admin).assignTask(
        policeTask.id,
        { assigneeId: responsible.id, reason: '代为指派' },
        '2026-12-16 10:00'
      ),
    /已有管理员|不能代为/
  )
  // 无管理员单位平台管理员可代为指派，但必须填写原因
  assert.throws(
    () => workflow(db, admin).assignTask(womenTask.id, { assigneeId: womenResponsible.id }),
    /原因/
  )
  assert.throws(() => unitAdminFlow.listAssignableStaff('县教育局'), /本单位/)
  assert.throws(() => responsibleFlow.listAssignableStaff('县公安局'), /管理员/)
  assert.equal(workflow(db, admin).listAssignableStaff('县妇联').length, 2)
  const assignedWomen = workflow(db, admin).assignTask(
    womenTask.id,
    { assigneeId: womenResponsible.id, reason: '该单位暂无管理员' },
    '2026-12-16 10:10'
  )
  assert.equal(assignedWomen.state, '办理中')
  assert.equal(assignedWomen.history.at(-1)?.onBehalf, true)

  unitAdminFlow.assignTask(policeTask.id, { assigneeId: responsible.id }, '2026-12-16 10:00')
  // 责任人只能办理自己的任务，不能审核、改派或提交撤销申请
  assert.throws(
    () =>
      workflow(db, actorOf(staffOf('responsible', '县公安局'))).assignTask(policeTask.id, {
        assigneeId: responsible.id
      }),
    /管理员|指派/
  )
  assert.throws(
    () => responsibleFlow.reviewTask(policeTask.id, { decision: '通过' }),
    /管理员|审核/
  )
  assert.throws(
    () =>
      responsibleFlow.reassignTask(policeTask.id, { assigneeId: responsible.id, reason: '越权' }),
    /管理员|改派/
  )
  assert.throws(
    () => responsibleFlow.requestCancellation(policeTask.id, { reason: '越权' }),
    /管理员|申请/
  )
  assert.throws(
    () =>
      workflow(db, otherResponsible).submitResponse(policeTask.id, {
        explanation: '非责任人提交',
        result: '已完成'
      }),
    /责任人|指派/
  )
  assert.throws(
    () =>
      unitAdminFlow.submitResponse(policeTask.id, {
        explanation: '管理员不能代提交',
        result: '已完成'
      }),
    /责任人/
  )
  // 单位管理员不能跨单位审核/延期/申请撤销
  assert.throws(
    () => workflow(db, otherUnitAdmin).reviewTask(policeTask.id, { decision: '通过' }),
    /本单位|状态|审核/
  )
  assert.throws(
    () =>
      workflow(db, otherUnitAdmin).requestExtension(policeTask.id, {
        proposedDueDate: '2026-12-25 18:00',
        reason: '跨单位'
      }),
    /本单位|分管单位/
  )
})

test('端到端：未核实来源经核实评估为多单位任务，经指派与退回反馈后办结，评估与任务进度分离', () => {
  const db = database()
  const person = activePerson(db, 1)
  const flow = workflow(db, admin)
  const alert = flow.registerAlert(
    {
      source: nextSource('e2e-unverified'),
      category: '防性侵',
      level: '高风险',
      time: '2026-12-16 08:00',
      place: '西屏商务酒店'
    },
    '2026-12-16 09:00'
  )
  assert.equal(alert.identityStatus, '待核实')
  assert.equal(alert.personId, null)
  assert.throws(
    () => flow.evaluateAlert(alert.id, { outcome: '无需形成任务', explanation: '未核实' }),
    /核实/
  )
  flow.verifyIdentity(alert.id, person.id, '2026-12-16 09:10')
  const evaluated = flow.evaluateAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '需公安与教育分别办理',
      tasks: [
        taskInput('核查场所线索', '县公安局', '2026-12-18 18:00'),
        taskInput('开展学生家访', '县教育局', '2026-12-19 18:00')
      ]
    },
    '2026-12-16 09:20'
  )
  const [policeTask, eduTask] = evaluated.tasks
  assert.equal(evaluated.alert.evaluations.at(-1)?.outcome, '形成任务')
  assert.equal(flow.getAlertView(alert.id).tasks.length, 2)
  assert.equal(flow.getAlertView(alert.id).taskProgress.pendingAssignment, 2)
  assert.equal(flow.getAlertView(alert.id).latestEvaluation?.outcome, '形成任务')

  workflow(db, unitAdmin).assignTask(
    policeTask.id,
    { assigneeId: responsible.id },
    '2026-12-16 10:00'
  )
  workflow(db, otherUnitAdmin).assignTask(
    eduTask.id,
    { assigneeId: otherResponsible.id },
    '2026-12-16 10:05'
  )
  assert.ok(
    workflow(db, responsible)
      .listTaskViews()
      .some((item) => item.id === policeTask.id)
  )
  assert.ok(
    !workflow(db, responsible)
      .listTaskViews()
      .some((item) => item.id === eduTask.id)
  )

  workflow(db, responsible).submitResponse(
    policeTask.id,
    { explanation: '已初步联系场所，尚未完成现场核查', result: '已完成' },
    '2026-12-16 11:00'
  )
  assert.equal(workflow(db, responsible).getTaskView(policeTask.id).state, '待审核')
  workflow(db, unitAdmin).reviewTask(
    policeTask.id,
    { decision: '退回', comment: '请补充现场核查照片说明' },
    '2026-12-16 12:00'
  )
  const returned = flow.getTaskView(policeTask.id)
  assert.equal(returned.state, '办理中')
  assert.equal(returned.dueDate, '2026-12-18 18:00')
  assert.equal(returned.responses.length, 1)
  assert.equal(returned.responses[0].review?.decision, '退回')
  assert.equal(flow.getAlertView(alert.id).latestEvaluation?.outcome, '形成任务')

  workflow(db, responsible).submitResponse(
    policeTask.id,
    { explanation: '已补充现场核查照片及说明', result: '已完成' },
    '2026-12-16 13:00'
  )
  const completed = workflow(db, unitAdmin).reviewTask(
    policeTask.id,
    { decision: '通过', comment: '材料完整' },
    '2026-12-16 14:00'
  )
  assert.equal(completed.state, '已办结')
  assert.equal(completed.responses.length, 2)
  const alertView = flow.getAlertView(alert.id)
  assert.equal(alertView.latestEvaluation?.outcome, '形成任务')
  assert.equal(alertView.evaluations.length, 1)
  assert.equal(alertView.taskProgress.total, 2)
  assert.equal(alertView.taskProgress.completed, 1)
  assert.equal(alertView.taskProgress.inProgress, 1)
  // 责任人可查看并追加跟进已办结任务，任务保持已办结
  const followed = workflow(db, responsible).addFollowUp(
    policeTask.id,
    { note: '办结后回访场所整改情况' },
    '2026-12-17 09:00'
  )
  assert.equal(followed.state, '已办结')
})

test('端到端：合并预警创建任务后拆分，逐项确认任务归属并保留无法确定来源的原因', () => {
  const db = database()
  const flow = workflow(db, admin)
  const person = activePerson(db, 2)
  const main = flow.registerAlert(
    {
      source: nextSource('split-main'),
      category: '防犯罪',
      level: '中风险',
      personId: person.id
    },
    '2026-12-16 08:00'
  )
  const duplicate = flow.registerAlert(
    {
      source: nextSource('split-dup'),
      category: '防犯罪',
      level: '中风险',
      personId: person.id
    },
    '2026-12-16 08:05'
  )
  flow.evaluateAlert(
    main.id,
    { outcome: '无需形成任务', explanation: '初评无需任务' },
    '2026-12-16 08:10'
  )
  flow.evaluateAlert(
    duplicate.id,
    { outcome: '无需形成任务', explanation: '重复线索' },
    '2026-12-16 08:15'
  )
  flow.mergeAlerts(
    main.id,
    { mergedAlertIds: [duplicate.id], reason: '同一事件' },
    '2026-12-16 08:20'
  )
  assert.equal(flow.getAlertView(main.id).needsReevaluation, true)
  const created = flow.reassessAlert(
    main.id,
    {
      outcome: '形成任务',
      explanation: '合并后发现需办理',
      tasks: [taskInput('核查主线索'), taskInput('核查关联线索')]
    },
    '2026-12-16 08:30'
  )
  const [movedTask, retainedTask] = created.tasks
  assert.equal(flow.getAlertView(main.id).taskProgress.total, 2)
  const reversed = flow.reverseMerge(
    main.id,
    {
      taskAssignments: [
        { taskId: movedTask.id, alertId: duplicate.id },
        { taskId: retainedTask.id, alertId: main.id, reason: '来源暂时无法区分' }
      ],
      reason: '核实为两起事件'
    },
    '2026-12-16 08:40'
  )
  assert.deepEqual(reversed.mergedAlertIds, [])
  assert.equal(flow.getAlertView(duplicate.id).mergedIntoAlertId ?? null, null)
  const mainView = flow.getAlertView(main.id)
  const dupView = flow.getAlertView(duplicate.id)
  assert.deepEqual(
    mainView.tasks.map((task) => task.id),
    [retainedTask.id]
  )
  assert.deepEqual(
    dupView.tasks.map((task) => task.id),
    [movedTask.id]
  )
  assert.equal(mainView.evaluations.at(-1)?.outcome, '形成任务')
  assert.equal(flow.getTaskView(retainedTask.id).history.at(-1)?.action, '调整预警归属')
  assert.equal(flow.getTaskView(retainedTask.id).history.at(-1)?.reason, '来源暂时无法区分')
  assert.equal(flow.getTaskView(movedTask.id).history.at(-1)?.toAlertId, duplicate.id)
  assert.deepEqual(
    mainView.mergeHistory.map((item) => item.action),
    ['合并预警', '撤销合并']
  )
  // 拆分后无法确定原来源的任务仍留在主预警，且原预警来源均可追溯
  assert.equal(flow.getAlert(main.id).source.department, '县公安局')
  assert.notEqual(main.source.recordId, duplicate.source.recordId)
  const notifications = workflow(db, unitAdmin).listNotifications()
  assert.ok(notifications.some((item) => item.type === '任务归属调整'))
})

test('来源数据更正处理决定保留审计且不自动改写预警结论或任务状态', () => {
  const db = database()
  const { alert, tasks } = createAlertWithTasks(db, 'source-decision')
  const task = tasks[0]
  workflow(db, unitAdmin).assignTask(task.id, { assigneeId: responsible.id }, '2026-12-16 10:00')
  const flow = workflow(db, admin)
  const changed = flow.recordSourceChange(
    alert.id,
    { type: '更正', description: '来源记录时间更正', reason: '部门补录' },
    '2026-12-16 10:10'
  )
  const changeId = changed.sourceChanges!.at(-1)!.id
  const before = {
    category: alert.category,
    level: alert.level,
    identityStatus: alert.identityStatus,
    evaluations: JSON.parse(JSON.stringify(alert.evaluations)),
    taskState: task.state,
    taskAlertId: task.alertId
  }
  assert.throws(
    () =>
      workflow(db, unitAdmin).decideSourceChange(
        alert.id,
        changeId,
        { decision: '维持现有预警与任务' },
        '2026-12-16 10:20'
      ),
    /平台管理员/
  )
  assert.throws(
    () =>
      flow.decideSourceChange(
        alert.id,
        changeId,
        { decision: '无效决定' as never },
        '2026-12-16 10:20'
      ),
    /处理决定/
  )
  assert.throws(
    () =>
      flow.decideSourceChange(
        alert.id,
        'LY-404',
        { decision: '维持现有预警与任务' },
        '2026-12-16 10:20'
      ),
    /不存在/
  )
  const decided = flow.decideSourceChange(
    alert.id,
    changeId,
    { decision: '重新评估预警', note: '时间变化需复核评估依据' },
    '2026-12-16 10:30'
  )
  const record = decided.sourceChanges!.find((item) => item.id === changeId)!
  assert.equal(record.decision?.decision, '重新评估预警')
  assert.equal(record.decision?.note, '时间变化需复核评估依据')
  assert.equal(record.decision?.operator.id, admin.id)
  assert.equal(record.decision?.at, '2026-12-16 10:30')
  assert.throws(
    () =>
      flow.decideSourceChange(
        alert.id,
        changeId,
        { decision: '维持现有预警与任务' },
        '2026-12-16 10:40'
      ),
    /已处理/
  )
  assert.equal(decided.category, before.category)
  assert.equal(decided.level, before.level)
  assert.equal(decided.identityStatus, before.identityStatus)
  assert.deepEqual(decided.evaluations, before.evaluations)
  assert.equal(db.workflow!.tasks.find((item) => item.id === task.id)!.state, before.taskState)
  assert.equal(db.workflow!.tasks.find((item) => item.id === task.id)!.alertId, before.taskAlertId)
  const notice = workflow(db, admin).listNotifications().at(-1)!
  assert.equal(notice.type, '来源记录更正')
  assert.ok(notice.recipientIds.includes(admin.id))

  const storage = memory()
  const repo = repository(storage)
  const loaded = repo.load()
  let alertId = ''
  let selectedChangeId = ''
  repo.change((current) => {
    const currentFlow = workflow(current, admin)
    const created = currentFlow.registerAlert(
      {
        source: nextSource('persist-decision'),
        category: '防犯罪',
        level: '中风险',
        personId: activePerson(current).id
      },
      '2026-12-16 08:00'
    )
    alertId = created.id
    const updated = currentFlow.recordSourceChange(
      created.id,
      { type: '撤回', description: '上游撤回原始记录', reason: '部门撤回' },
      '2026-12-16 08:10'
    )
    selectedChangeId = updated.sourceChanges!.at(-1)!.id
    currentFlow.decideSourceChange(
      created.id,
      selectedChangeId,
      { decision: '维持现有预警与任务', note: '暂不影响现有结论' },
      '2026-12-16 08:20'
    )
  })
  const reloaded = repository(storage).load()
  const persisted = workflow(reloaded, admin)
    .getAlertView(alertId)
    .sourceChanges.find((item) => item.id === selectedChangeId)!
  assert.equal(persisted.decision?.decision, '维持现有预警与任务')
  assert.equal(persisted.decision?.operator.id, admin.id)
  // 重载后角色投影仍按权限过滤，伪造身份仍被拒绝
  assert.throws(() => workflow(reloaded, unitAdmin).listAlertViews(), /平台管理员/)
  assert.throws(
    () => workflow(reloaded, { ...unitAdmin, role: 'platform_admin' }).listAlertViews(),
    /人员目录不一致/
  )
  assert.ok(workflow(reloaded, admin).getAlertView(alertId).source.recordId)
  assert.ok(
    workflow(reloaded, responsible)
      .listTaskViews()
      .every((task) => task.alert === null)
  )
  assert.ok(loaded.workflow!.alerts.length > 0)
  // 仓储加载校验来源变更处理决定
  const key = [...storage.values.keys()][0]
  const tampered = JSON.parse(storage.getItem(key)!)
  const target = tampered.workflow.alerts.find((item: any) => item.id === alertId)
  target.sourceChanges[0].decision.decision = '无效决定'
  storage.setItem(key, JSON.stringify(tampered))
  assert.throws(() => repository(storage).load(), /来源数据变更处理决定/)
})

test('人员档案、宣教活动与走访记录仅平台管理员可访问路由与菜单', () => {
  assert.equal(roleHomePath('platform_admin'), '/workbench')
  const platformPaths = menusForRole('platform_admin').map((menu) => menu.path)
  for (const path of ['/workbench', '/alerts', '/tasks', '/person', '/activity', '/visit', '/questionnaires']) {
    assert.ok(platformPaths.includes(path))
    assert.equal(canAccessPath(path, 'platform_admin'), true)
  }
  for (const role of ['unit_admin', 'responsible'] as const) {
    assert.deepEqual(
      menusForRole(role).map((menu) => menu.path),
      ['/workbench', '/tasks']
    )
    for (const path of ['/alerts', '/person', '/activity', '/visit', '/questionnaires']) {
      assert.equal(canAccessPath(path, role), false)
    }
    assert.equal(canAccessPath('/workbench', role), true)
    assert.equal(canAccessPath('/tasks', role), true)
    assert.equal(roleHomePath(role), '/workbench')
  }
})

test('公共任务读取返回脱敏克隆投影，不泄露预警来源、无关单位历史或可篡改原数据', () => {
  const db = database()
  const { alert, tasks } = createAlertWithTasks(db, 'sanitize')
  const task = tasks[0]
  workflow(db, unitAdmin).assignTask(task.id, { assigneeId: responsible.id }, '2026-12-16 10:00')
  workflow(db, responsible).submitResponse(
    task.id,
    { explanation: '已核查', result: '已完成' },
    '2026-12-16 11:00'
  )
  workflow(db, unitAdmin).reviewTask(
    task.id,
    { decision: '退回', comment: '请补充材料' },
    '2026-12-16 12:00'
  )
  workflow(db, admin).changeTaskUnit(
    task.id,
    { unit: '县教育局', reason: '应由教育部门办理' },
    '2026-12-16 13:00'
  )
  workflow(db, otherUnitAdmin).assignTask(
    task.id,
    { assigneeId: otherResponsible.id },
    '2026-12-16 14:00'
  )
  workflow(db, otherResponsible).submitResponse(
    task.id,
    { explanation: '教育部门已完成', result: '已完成' },
    '2026-12-16 15:00'
  )
  workflow(db, otherUnitAdmin).reviewTask(task.id, { decision: '通过' }, '2026-12-16 16:00')
  const platformTask = workflow(db, admin).getTask(task.id)
  platformTask.title = '篡改标题'
  platformTask.history[0].action = '审核通过'
  assert.equal(db.workflow!.tasks.find((item) => item.id === task.id)!.title, task.title)
  assert.equal(
    db.workflow!.tasks.find((item) => item.id === task.id)!.history[0].action,
    '创建任务'
  )

  const oldAdminTask = workflow(db, unitAdmin).getTask(task.id)
  assert.equal('alertId' in oldAdminTask, false)
  assert.equal('relatedTaskId' in oldAdminTask, false)
  const oldAdminRaw = JSON.stringify(oldAdminTask)
  assert.equal(oldAdminRaw.includes('"source"'), false)
  assert.equal(oldAdminRaw.includes('"recordId"'), false)
  assert.equal(oldAdminRaw.includes(alert.source.recordId), false)
  assert.equal(oldAdminRaw.includes(otherResponsible.id), false)
  assert.equal(oldAdminRaw.includes(otherUnitAdmin.id), false)
  assert.equal('fromAlertId' in oldAdminTask.history[0], false)
  assert.ok(oldAdminTask.history.some((item) => item.operator.id === unitAdmin.id))
  oldAdminTask.state = '办理中'
  assert.equal(db.workflow!.tasks.find((item) => item.id === task.id)!.state, '已办结')

  const oldResponsibleTask = workflow(db, responsible).getTask(task.id)
  const oldResponsibleRaw = JSON.stringify(oldResponsibleTask)
  assert.equal(oldResponsibleRaw.includes(otherResponsible.id), false)
  assert.equal(oldResponsibleRaw.includes(otherUnitAdmin.id), false)
  assert.equal(oldResponsibleRaw.includes('"alertId"'), false)
  assert.ok(oldResponsibleTask.responses.every((item) => item.operator.id === responsible.id))
  assert.ok(oldResponsibleTask.responses.every((item) => item.explanation === '已核查'))

  const newAdminTask = workflow(db, otherUnitAdmin).getTask(task.id)
  const newAdminRaw = JSON.stringify(newAdminTask)
  assert.equal(newAdminRaw.includes(responsible.id), false)
  assert.equal(newAdminRaw.includes(unitAdmin.id), false)
  assert.equal(newAdminRaw.includes('"alertId"'), false)
  assert.ok(newAdminTask.history.some((item) => item.operator.id === otherUnitAdmin.id))
  assert.ok(newAdminTask.responses.every((item) => item.operator.id === otherResponsible.id))

  const oldAdminView = workflow(db, unitAdmin).getTaskView(task.id)
  const oldAdminViewRaw = JSON.stringify(oldAdminView)
  assert.equal(oldAdminViewRaw.includes(otherResponsible.id), false)
  assert.equal(oldAdminViewRaw.includes(otherUnitAdmin.id), false)
  assert.equal(oldAdminView.alert, null)
})

test('业务工作流只读调用不初始化或改写数据库，首次变更才挂载工作流状态', () => {
  const db: any = { next: 1, rows: [] }
  const flow = workflow(db, admin)
  const capabilities = flow.getCapabilities()
  assert.equal(capabilities.canViewRecords, true)
  assert.equal(capabilities.canManageRecords, true)
  assert.deepEqual(flow.listTaskViews(), [])
  assert.equal('workflow' in db, false)
  assert.equal(workflow(db, unitAdmin).getCapabilities().canViewRecords, false)
  assert.equal('workflow' in db, false)
  const created = flow.registerAlert(
    {
      source: { department: '县公安局', recordId: 'SR-READ-ONLY' },
      category: '防犯罪',
      level: '中风险'
    },
    '2026-12-16 09:00'
  )
  assert.ok(db.workflow)
  assert.equal(db.workflow.alerts.length, 1)
  assert.equal(db.workflow.alerts[0].id, created.id)
})
