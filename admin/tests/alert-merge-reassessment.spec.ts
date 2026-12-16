import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../src/business/seed'
import { repository } from '../src/business/repository'
import { demoStaff, workflow } from '../src/business/workflow'
import type { Actor, StaffMember } from '../src/business/workflow'

const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
const unitAdmin: Actor = { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' }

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

function freshAlert(db = database(), label = 'A') {
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  return workflow(db, admin).registerAlert(
    {
      source: { department: '县公安局', recordId: `SR-M-${label}-${++sourceCounter}` },
      category: '防犯罪',
      level: '中风险',
      personId: person.id,
      time: '2026-12-16 08:00',
      place: '西屏街道'
    },
    '2026-12-16 09:00'
  )
}

const taskInput = (title: string, unit = '县公安局') => ({
  title,
  requirements: `${title}办理要求`,
  unit,
  dueDate: '2026-12-18 18:00'
})

test('平台管理员可合并尚未创建任务的预警，保留原预警与来源并需重新评估', () => {
  const db = database()
  const flow = workflow(db, admin)
  const main = freshAlert(db, 'main')
  const duplicate = freshAlert(db, 'dup')
  flow.evaluateAlert(
    main.id,
    { outcome: '无需形成任务', explanation: '初评无需任务' },
    '2026-12-16 09:10'
  )
  flow.evaluateAlert(
    duplicate.id,
    { outcome: '无需形成任务', explanation: '重复线索' },
    '2026-12-16 09:15'
  )
  assert.throws(
    () => workflow(db, unitAdmin).mergeAlerts(main.id, { mergedAlertIds: [duplicate.id] }),
    /平台管理员/
  )
  const merged = flow.mergeAlerts(
    main.id,
    { mergedAlertIds: [duplicate.id], reason: '同一事件重复来源' },
    '2026-12-16 09:20'
  )
  assert.deepEqual(merged.mergedAlertIds, [duplicate.id])
  assert.equal(merged.needsReevaluation, true)
  assert.equal(merged.source.recordId, main.source.recordId)
  assert.equal(merged.evaluations.length, 1)
  assert.equal(merged.evaluations[0].explanation, '初评无需任务')
  const mainMerge = merged.mergeHistory!.at(-1)!
  assert.equal(mainMerge.action, '合并预警')
  assert.equal(mainMerge.operator.id, admin.id)
  assert.equal(mainMerge.at, '2026-12-16 09:20')
  assert.equal(mainMerge.mainAlertId, main.id)
  assert.deepEqual(mainMerge.mergedAlertIds, [duplicate.id])
  assert.equal(mainMerge.reason, '同一事件重复来源')

  const restoredSource = flow.getAlert(duplicate.id)
  assert.equal(restoredSource.mergedIntoAlertId, main.id)
  assert.equal(restoredSource.source.recordId, duplicate.source.recordId)
  assert.equal(restoredSource.evaluations.length, 1)
  assert.equal(restoredSource.evaluations[0].explanation, '重复线索')
  const childMerge = restoredSource.mergeHistory!.at(-1)!
  assert.equal(childMerge.action, '合并预警')
  assert.equal(childMerge.operator.id, admin.id)
  assert.equal(childMerge.at, '2026-12-16 09:20')

  const reevaluated = flow.reassessAlert(
    main.id,
    { outcome: '无需形成任务', explanation: '合并复核后仍无需任务' },
    '2026-12-16 09:30'
  )
  assert.equal(reevaluated.alert.needsReevaluation, false)
  assert.equal(reevaluated.alert.evaluations.length, 2)
  assert.equal(reevaluated.alert.evaluations[0].explanation, '初评无需任务')
  assert.equal(reevaluated.alert.evaluations[1].explanation, '合并复核后仍无需任务')
})

test('有关联任务的预警不可参与合并，合并关系需完整且记录操作历史', () => {
  const db = database()
  const flow = workflow(db, admin)
  const withTask = freshAlert(db, 'task')
  const clean = freshAlert(db, 'clean')
  flow.evaluateAlert(
    withTask.id,
    { outcome: '形成任务', explanation: '需要办理', tasks: [taskInput('核查情况')] },
    '2026-12-16 09:10'
  )
  assert.throws(
    () => flow.mergeAlerts(withTask.id, { mergedAlertIds: [clean.id] }, '2026-12-16 09:20'),
    /任务/
  )
  assert.throws(
    () => flow.mergeAlerts(clean.id, { mergedAlertIds: [withTask.id] }, '2026-12-16 09:20'),
    /任务/
  )
  assert.equal(clean.mergedAlertIds?.length ?? 0, 0)
  assert.equal(flow.getAlert(withTask.id).mergedIntoAlertId ?? null, null)
  assert.throws(
    () => flow.mergeAlerts(clean.id, { mergedAlertIds: [clean.id] }, '2026-12-16 09:25'),
    /合并|重复|自身/
  )
  assert.throws(
    () => flow.mergeAlerts(clean.id, { mergedAlertIds: ['YJ-404'] }, '2026-12-16 09:25'),
    /预警不存在/
  )

  const third = freshAlert(db, 'third')
  const merged = flow.mergeAlerts(clean.id, { mergedAlertIds: [third.id] }, '2026-12-16 09:30')
  assert.equal(merged.mergedAlertIds?.length, 1)
})

test('撤销合并恢复原预警并保留合并与撤销合并的关系历史', () => {
  const db = database()
  const flow = workflow(db, admin)
  const main = freshAlert(db, 'main')
  const duplicate = freshAlert(db, 'dup')
  flow.mergeAlerts(
    main.id,
    { mergedAlertIds: [duplicate.id], reason: '同一事件' },
    '2026-12-16 09:20'
  )
  assert.throws(
    () => workflow(db, unitAdmin).reverseMerge(main.id, {}, '2026-12-16 09:25'),
    /平台管理员/
  )
  const reversed = flow.reverseMerge(main.id, {}, '2026-12-16 09:30')
  assert.equal(reversed.mergedAlertIds?.length, 0)
  assert.equal(reversed.mergedIntoAlertId ?? null, null)
  const restored = flow.getAlert(duplicate.id)
  assert.equal(restored.mergedIntoAlertId, null)
  assert.equal(restored.source.recordId, duplicate.source.recordId)
  const mainReversal = reversed.mergeHistory!.at(-1)!
  assert.equal(mainReversal.action, '撤销合并')
  assert.equal(mainReversal.operator.id, admin.id)
  assert.equal(mainReversal.at, '2026-12-16 09:30')
  assert.equal(mainReversal.mainAlertId, main.id)
  assert.deepEqual(mainReversal.mergedAlertIds, [duplicate.id])
  const childReversal = restored.mergeHistory!.at(-1)!
  assert.equal(childReversal.action, '撤销合并')
  assert.equal(childReversal.operator.id, admin.id)
  assert.equal(childReversal.at, '2026-12-16 09:30')
  assert.deepEqual(
    reversed.mergeHistory!.map((item) => item.action),
    ['合并预警', '撤销合并']
  )
  assert.throws(() => flow.reverseMerge(main.id, {}, '2026-12-16 09:40'), /没有可撤销的合并/)
})

test('主预警已有任务时撤销合并必须逐项指定任务归属，无法确定的留在主预警并记录原因', () => {
  const db = database()
  const flow = workflow(db, admin)
  const main = freshAlert(db, 'main')
  const duplicate = freshAlert(db, 'dup')
  const unrelated = freshAlert(db, 'unrelated')
  flow.evaluateAlert(
    main.id,
    { outcome: '无需形成任务', explanation: '合并前初评' },
    '2026-12-16 09:10'
  )
  flow.mergeAlerts(
    main.id,
    { mergedAlertIds: [duplicate.id], reason: '同一事件' },
    '2026-12-16 09:20'
  )
  const created = flow.reassessAlert(
    main.id,
    {
      outcome: '形成任务',
      explanation: '合并后需办理',
      tasks: [taskInput('核查主线索'), taskInput('核查关联线索')]
    },
    '2026-12-16 09:30'
  )
  const [firstTask, secondTask] = created.tasks
  const responsible = actorOf(staffOf('responsible', '县公安局'))
  workflow(db, unitAdmin).assignTask(
    firstTask.id,
    { assigneeId: responsible.id },
    '2026-12-16 10:00'
  )

  assert.throws(() => flow.reverseMerge(main.id, {}, '2026-12-16 10:10'), /任务归属/)
  assert.throws(
    () =>
      flow.reverseMerge(
        main.id,
        { taskAssignments: [{ taskId: firstTask.id, alertId: duplicate.id }] },
        '2026-12-16 10:10'
      ),
    /任务归属/
  )
  assert.throws(
    () =>
      flow.reverseMerge(
        main.id,
        {
          taskAssignments: [
            { taskId: firstTask.id, alertId: duplicate.id },
            { taskId: secondTask.id, alertId: main.id }
          ]
        },
        '2026-12-16 10:10'
      ),
    /原因/
  )
  assert.throws(
    () =>
      flow.reverseMerge(
        main.id,
        {
          taskAssignments: [
            { taskId: firstTask.id, alertId: unrelated.id },
            { taskId: secondTask.id, alertId: main.id, reason: '暂无法确定' }
          ]
        },
        '2026-12-16 10:10'
      ),
    /任务归属|恢复的原预警|主预警/
  )
  assert.throws(
    () =>
      flow.reverseMerge(
        main.id,
        {
          taskAssignments: [
            { taskId: firstTask.id, alertId: duplicate.id },
            { taskId: firstTask.id, alertId: duplicate.id },
            { taskId: secondTask.id, alertId: main.id, reason: '暂无法确定' }
          ]
        },
        '2026-12-16 10:10'
      ),
    /重复/
  )
  assert.equal(flow.getAlert(main.id).mergedAlertIds?.length, 1)

  const reversed = flow.reverseMerge(
    main.id,
    {
      taskAssignments: [
        { taskId: firstTask.id, alertId: duplicate.id },
        { taskId: secondTask.id, alertId: main.id, reason: '来源暂时无法区分' }
      ]
    },
    '2026-12-16 10:20'
  )
  assert.equal(reversed.mergedAlertIds?.length, 0)
  assert.equal(flow.getAlert(duplicate.id).mergedIntoAlertId, null)
  const first = db.workflow!.tasks.find((task) => task.id === firstTask.id)!
  const second = db.workflow!.tasks.find((task) => task.id === secondTask.id)!
  assert.equal(first.alertId, duplicate.id)
  assert.equal(second.alertId, main.id)
  assert.equal(first.history.at(-1)?.action, '调整预警归属')
  assert.equal(first.history.at(-1)?.fromAlertId, main.id)
  assert.equal(first.history.at(-1)?.toAlertId, duplicate.id)
  assert.equal(first.history.at(-1)?.operator.id, admin.id)
  assert.equal(first.history.at(-1)?.at, '2026-12-16 10:20')
  assert.equal(second.history.at(-1)?.action, '调整预警归属')
  assert.equal(second.history.at(-1)?.fromAlertId, main.id)
  assert.equal(second.history.at(-1)?.toAlertId, main.id)
  assert.equal(second.history.at(-1)?.reason, '来源暂时无法区分')
  const reversal = reversed.mergeHistory!.at(-1)!
  assert.equal(reversal.action, '撤销合并')
  assert.equal(reversal.taskAssignments?.length, 2)
  assert.equal(reversal.taskAssignments?.[1].reason, '来源暂时无法区分')
  const notice = db.workflow!.notifications!.at(-1)!
  assert.equal(notice.type, '任务归属调整')
  assert.equal(notice.taskId, firstTask.id)
  assert.equal(notice.alertId, duplicate.id)
})

test('重新评估改为无需形成任务时保留先前评估，并逐项决定是否撤销已有任务', () => {
  const db = database()
  const flow = workflow(db, admin)
  const alert = freshAlert(db, 'reassess')
  const created = flow.evaluateAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '初评需要办理',
      tasks: [taskInput('核查线索'), taskInput('走访学校', '县教育局')]
    },
    '2026-12-16 09:10'
  )
  const [firstTask, secondTask] = created.tasks
  const responsible = actorOf(staffOf('responsible', '县公安局'))
  const unitAdminActor = actorOf(staffOf('unit_admin', '县公安局'))
  workflow(db, unitAdminActor).assignTask(
    firstTask.id,
    { assigneeId: responsible.id },
    '2026-12-16 09:20'
  )
  workflow(db, responsible).submitResponse(
    firstTask.id,
    { explanation: '已核查', result: '已完成' },
    '2026-12-16 09:30'
  )

  assert.throws(
    () =>
      flow.reassessAlert(
        alert.id,
        { outcome: '无需形成任务', explanation: '新信息表明无需任务' },
        '2026-12-16 10:00'
      ),
    /逐项|任务/
  )
  assert.throws(
    () =>
      flow.reassessAlert(
        alert.id,
        {
          outcome: '无需形成任务',
          explanation: '新信息表明无需任务',
          taskDecisions: [{ taskId: firstTask.id, cancel: false }]
        },
        '2026-12-16 10:00'
      ),
    /逐项|任务/
  )
  assert.throws(
    () =>
      flow.reassessAlert(
        alert.id,
        {
          outcome: '无需形成任务',
          explanation: '新信息表明无需任务',
          taskDecisions: [
            { taskId: firstTask.id, cancel: true },
            { taskId: secondTask.id, cancel: false }
          ]
        },
        '2026-12-16 10:00'
      ),
    /原因/
  )
  assert.throws(
    () =>
      flow.reassessAlert(
        alert.id,
        {
          outcome: '无需形成任务',
          explanation: '新信息表明无需任务',
          taskDecisions: [
            { taskId: firstTask.id, cancel: false },
            { taskId: firstTask.id, cancel: false },
            { taskId: secondTask.id, cancel: false }
          ]
        },
        '2026-12-16 10:00'
      ),
    /重复/
  )
  assert.throws(
    () =>
      flow.reassessAlert(
        alert.id,
        {
          outcome: '无需形成任务',
          explanation: '新信息表明无需任务',
          taskDecisions: [
            { taskId: firstTask.id, cancel: false },
            { taskId: secondTask.id, cancel: false },
            { taskId: 'RW-404', cancel: false }
          ]
        },
        '2026-12-16 10:00'
      ),
    /任务不存在/
  )
  assert.equal(alert.evaluations.length, 1)
  assert.equal(firstTask.state, '待审核')

  const reevaluated = flow.reassessAlert(
    alert.id,
    {
      outcome: '无需形成任务',
      explanation: '新信息表明无需任务',
      taskDecisions: [
        { taskId: firstTask.id, cancel: true, reason: '新信息排除风险' },
        { taskId: secondTask.id, cancel: false }
      ]
    },
    '2026-12-16 10:10'
  )
  assert.equal(reevaluated.alert.evaluations.length, 2)
  assert.equal(reevaluated.alert.evaluations[0].outcome, '形成任务')
  assert.deepEqual(reevaluated.alert.evaluations[0].taskIds, [firstTask.id, secondTask.id])
  assert.equal(reevaluated.alert.evaluations[1].outcome, '无需形成任务')
  assert.equal(reevaluated.alert.evaluations[1].explanation, '新信息表明无需任务')
  assert.deepEqual(reevaluated.alert.evaluations[1].taskIds, [])
  assert.equal(firstTask.state, '已撤销')
  assert.equal(firstTask.responses.length, 1)
  assert.equal(firstTask.responses[0].explanation, '已核查')
  assert.equal(firstTask.history.at(-1)?.action, '撤销任务')
  assert.equal(firstTask.history.at(-1)?.reason, '新信息排除风险')
  assert.equal(firstTask.history.at(-1)?.operator.id, admin.id)
  assert.equal(firstTask.history.at(-1)?.at, '2026-12-16 10:10')
  assert.equal(secondTask.state, '待分派')
  assert.equal(secondTask.history.length, 1)
  const cancelNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(cancelNotice.type, '任务撤销')
  assert.equal(cancelNotice.taskId, firstTask.id)
  assert.ok(cancelNotice.recipientIds.includes(responsible.id))
  assert.ok(cancelNotice.recipientIds.includes(unitAdminActor.id))
  assert.throws(
    () =>
      workflow(db, unitAdmin).reassessAlert(
        alert.id,
        { outcome: '无需形成任务', explanation: '越权' },
        '2026-12-16 10:20'
      ),
    /平台管理员/
  )
})

test('重新评估撤销任务时通知全部历任与现任责任人及经手管理员', () => {
  const db = database()
  const flow = workflow(db, admin)
  const alert = freshAlert(db, 'reassess-involved')
  const task = flow.evaluateAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '需要办理',
      tasks: [taskInput('核查线索')]
    },
    '2026-12-16 09:10'
  ).tasks[0]
  const [firstResponsible, secondResponsible] = demoStaff.filter(
    (item) => item.role === 'responsible' && item.unit === '县公安局'
  )
  const unitAdminActor = actorOf(staffOf('unit_admin', '县公安局'))
  workflow(db, unitAdminActor).assignTask(
    task.id,
    { assigneeId: firstResponsible.id },
    '2026-12-16 09:20'
  )
  workflow(db, unitAdminActor).reassignTask(
    task.id,
    { assigneeId: secondResponsible.id, reason: '原责任人临时抽调' },
    '2026-12-16 09:30'
  )
  flow.reassessAlert(
    alert.id,
    {
      outcome: '无需形成任务',
      explanation: '新信息排除风险',
      taskDecisions: [{ taskId: task.id, cancel: true, reason: '无需继续办理' }]
    },
    '2026-12-16 10:00'
  )
  const notice = db.workflow!.notifications!.at(-1)!
  assert.equal(notice.type, '任务撤销')
  assert.equal(notice.taskId, task.id)
  assert.ok(notice.recipientIds.includes(firstResponsible.id))
  assert.ok(notice.recipientIds.includes(secondResponsible.id))
  assert.ok(notice.recipientIds.includes(unitAdminActor.id))
})

test('来源变更决定为重新评估预警时标记待重新评估，并在完成重新评估后清除', () => {
  const db = database()
  const flow = workflow(db, admin)
  const alert = freshAlert(db, 'source-reevaluate')
  flow.evaluateAlert(
    alert.id,
    { outcome: '无需形成任务', explanation: '初评无需任务' },
    '2026-12-16 09:10'
  )
  const changed = flow.recordSourceChange(
    alert.id,
    { type: '更正', description: '来源记录时间更正', reason: '部门补录' },
    '2026-12-16 09:20'
  )
  const changeId = changed.sourceChanges!.at(-1)!.id
  const decided = flow.decideSourceChange(
    alert.id,
    changeId,
    { decision: '重新评估预警', note: '更正后需复核评估依据' },
    '2026-12-16 09:30'
  )
  assert.equal(decided.needsReevaluation, true)
  assert.equal(flow.getAlertView(alert.id).needsReevaluation, true)
  assert.throws(
    () => flow.addTask(alert.id, taskInput('补建'), '待重新评估时补建', '2026-12-16 09:35'),
    /重新评估/
  )
  const reassessed = flow.reassessAlert(
    alert.id,
    { outcome: '无需形成任务', explanation: '复核后仍无需任务' },
    '2026-12-16 09:40'
  )
  assert.equal(reassessed.alert.needsReevaluation, false)
  assert.equal(flow.getAlertView(alert.id).needsReevaluation, false)
  assert.equal(reassessed.alert.evaluations.length, 2)
})

test('无需形成任务评估后允许补建任务并保留原评估结论', () => {
  const db = database()
  const flow = workflow(db, admin)
  const alert = freshAlert(db, 'add-task-no-task')
  flow.evaluateAlert(
    alert.id,
    { outcome: '无需形成任务', explanation: '初评无需任务' },
    '2026-12-16 09:10'
  )
  const added = flow.addTask(
    alert.id,
    taskInput('补建核查', '县教育局'),
    '新线索出现需补充核查',
    '2026-12-16 09:30'
  )
  const view = flow.getAlertView(alert.id)
  assert.equal(view.latestEvaluation?.outcome, '无需形成任务')
  assert.deepEqual(view.latestEvaluation?.taskIds, [])
  assert.equal(view.evaluations.length, 1)
  assert.equal(view.tasks.length, 1)
  assert.equal(view.tasks[0].id, added.id)
  assert.equal(added.history[0].action, '创建任务')
  assert.equal(added.history[0].reason, '新线索出现需补充核查')
})

test('重新评估不自动变更任务状态，改判为形成任务时保留先前评估并创建新任务', () => {
  const db = database()
  const baselineTasks = db.workflow!.tasks.length
  const flow = workflow(db, admin)
  const alert = freshAlert(db, 'reassess-keep')
  const created = flow.evaluateAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '初评需要办理',
      tasks: [taskInput('核查线索')]
    },
    '2026-12-16 09:10'
  )
  const task = created.tasks[0]
  flow.reassessAlert(
    alert.id,
    {
      outcome: '无需形成任务',
      explanation: '暂不形成任务',
      taskDecisions: [{ taskId: task.id, cancel: false }]
    },
    '2026-12-16 09:20'
  )
  assert.equal(task.state, '待分派')
  assert.equal(task.alertId, alert.id)
  assert.equal(task.history.length, 1)
  assert.equal(alert.evaluations.length, 2)

  const changed = flow.reassessAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '新信息需要继续办理',
      tasks: [taskInput('补充核查', '县教育局')]
    },
    '2026-12-16 09:30'
  )
  assert.equal(changed.alert.evaluations.length, 3)
  assert.equal(changed.alert.evaluations[0].outcome, '形成任务')
  assert.equal(changed.alert.evaluations[1].outcome, '无需形成任务')
  assert.equal(changed.alert.evaluations[2].outcome, '形成任务')
  assert.equal(changed.tasks.length, 1)
  assert.deepEqual(changed.alert.evaluations[2].taskIds, [changed.tasks[0].id])
  assert.equal(changed.tasks[0].alertId, alert.id)
  assert.equal(db.workflow!.tasks.length, baselineTasks + 2)
  assert.equal(task.state, '待分派')

  const finished = freshAlert(db, 'reassess-finished')
  const finishedTasks = flow.evaluateAlert(
    finished.id,
    {
      outcome: '形成任务',
      explanation: '需要办理',
      tasks: [taskInput('核查并办结')]
    },
    '2026-12-16 09:40'
  ).tasks
  const finishedTask = finishedTasks[0]
  const responsible = actorOf(staffOf('responsible', '县公安局'))
  const unitAdminActor = actorOf(staffOf('unit_admin', '县公安局'))
  workflow(db, unitAdminActor).assignTask(
    finishedTask.id,
    { assigneeId: responsible.id },
    '2026-12-16 09:45'
  )
  workflow(db, responsible).submitResponse(
    finishedTask.id,
    { explanation: '已完成', result: '已完成' },
    '2026-12-16 09:50'
  )
  workflow(db, unitAdminActor).reviewTask(finishedTask.id, { decision: '通过' }, '2026-12-16 09:55')
  assert.equal(finishedTask.state, '已办结')
  assert.throws(
    () =>
      flow.reassessAlert(
        finished.id,
        {
          outcome: '无需形成任务',
          explanation: '改判',
          taskDecisions: [{ taskId: finishedTask.id, cancel: true, reason: '不再需要' }]
        },
        '2026-12-16 10:00'
      ),
    /已办结/
  )
  assert.equal(finishedTask.state, '已办结')
})

test('平台管理员可在初始评估后补建任务并记录原因，既有评估与任务历史保留', () => {
  const db = database()
  const baselineTasks = db.workflow!.tasks.length
  const flow = workflow(db, admin)
  const alert = freshAlert(db, 'add-task')
  assert.throws(
    () => flow.addTask(alert.id, taskInput('补建任务'), '需要补办', '2026-12-16 09:05'),
    /评估/
  )
  const first = flow.evaluateAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '初评需要办理',
      tasks: [taskInput('初始任务')]
    },
    '2026-12-16 09:10'
  ).tasks[0]
  const originalEvaluation = JSON.parse(JSON.stringify(alert.evaluations))
  const originalHistory = JSON.parse(JSON.stringify(first.history))

  assert.throws(
    () =>
      workflow(db, unitAdmin).addTask(alert.id, taskInput('补建任务'), '补充', '2026-12-16 09:20'),
    /平台管理员/
  )
  assert.throws(
    () => flow.addTask(alert.id, taskInput('补建任务'), ' ', '2026-12-16 09:20'),
    /原因/
  )
  assert.throws(
    () =>
      flow.addTask(alert.id, { ...taskInput('补建任务'), title: ' ' }, '补充', '2026-12-16 09:20'),
    /标题/
  )
  assert.equal(db.workflow!.tasks.length, baselineTasks + 1)

  const added = flow.addTask(
    alert.id,
    taskInput('补充核查', '县教育局'),
    '新信息需要补充核查',
    '2026-12-16 09:30'
  )
  assert.equal(added.alertId, alert.id)
  assert.equal(added.state, '待分派')
  assert.equal(added.title, '补充核查')
  assert.equal(added.unit, '县教育局')
  assert.equal(added.history.length, 1)
  assert.equal(added.history[0].action, '创建任务')
  assert.equal(added.history[0].reason, '新信息需要补充核查')
  assert.equal(added.history[0].operator.id, admin.id)
  assert.equal(added.history[0].at, '2026-12-16 09:30')
  assert.equal(added.history[0].alertId, alert.id)
  assert.deepEqual(alert.evaluations, originalEvaluation)
  assert.equal(alert.evaluations.length, 1)
  assert.deepEqual(first.history, originalHistory)
  assert.equal(db.workflow!.tasks.length, baselineTasks + 2)
  assert.equal(first.alertId, alert.id)
})

test('来源数据更正或撤回记录审计并提示平台管理员，不自动改变预警结论或任务状态', () => {
  const db = database()
  const flow = workflow(db, admin)
  const alert = freshAlert(db, 'source-change')
  const task = flow.evaluateAlert(
    alert.id,
    {
      outcome: '形成任务',
      explanation: '需要办理',
      tasks: [taskInput('核查来源')]
    },
    '2026-12-16 09:10'
  ).tasks[0]
  const unitAdminActor = actorOf(staffOf('unit_admin', '县公安局'))
  const responsible = actorOf(staffOf('responsible', '县公安局'))
  workflow(db, unitAdminActor).assignTask(
    task.id,
    { assigneeId: responsible.id },
    '2026-12-16 09:20'
  )
  const before = {
    source: { ...alert.source },
    category: alert.category,
    level: alert.level,
    identityStatus: alert.identityStatus,
    evaluations: JSON.parse(JSON.stringify(alert.evaluations)),
    taskState: task.state,
    taskHistory: JSON.parse(JSON.stringify(task.history)),
    taskAlertId: task.alertId
  }

  assert.throws(
    () =>
      workflow(db, unitAdmin).recordSourceChange(
        alert.id,
        { type: '更正', description: '越权' },
        '2026-12-16 09:30'
      ),
    /平台管理员/
  )
  assert.throws(
    () => flow.recordSourceChange(alert.id, { type: '更正', description: ' ' }, '2026-12-16 09:30'),
    /说明/
  )
  assert.throws(
    () =>
      flow.recordSourceChange(
        alert.id,
        { type: '错误类型' as never, description: '无效类型' },
        '2026-12-16 09:30'
      ),
    /类型/
  )

  const corrected = flow.recordSourceChange(
    alert.id,
    {
      type: '更正',
      description: '来源记录的触发时间由 08:00 更正为 09:00',
      reason: '医院补录更正'
    },
    '2026-12-16 09:40'
  )
  assert.equal(corrected.sourceChanges?.length, 1)
  const correction = corrected.sourceChanges![0]
  assert.equal(correction.type, '更正')
  assert.equal(correction.description, '来源记录的触发时间由 08:00 更正为 09:00')
  assert.equal(correction.reason, '医院补录更正')
  assert.equal(correction.operator.id, admin.id)
  assert.equal(correction.at, '2026-12-16 09:40')
  assert.ok(correction.id)
  const correctionNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(correctionNotice.type, '来源记录更正')
  assert.equal(correctionNotice.alertId, alert.id)
  assert.ok(correctionNotice.recipientIds.includes(admin.id))
  assert.ok(correctionNotice.recipientIds.includes('admin-2'))
  assert.ok(correctionNotice.message.includes('来源记录'))

  const withdrawn = flow.recordSourceChange(
    alert.id,
    {
      type: '撤回',
      description: '来源部门撤回原始记录',
      reason: '上游数据撤销'
    },
    '2026-12-16 09:50'
  )
  assert.equal(withdrawn.sourceChanges?.length, 2)
  assert.equal(withdrawn.sourceChanges![1].type, '撤回')
  const withdrawalNotice = db.workflow!.notifications!.at(-1)!
  assert.equal(withdrawalNotice.type, '来源记录撤回')
  assert.ok(withdrawalNotice.recipientIds.includes(admin.id))

  assert.deepEqual(withdrawn.source, before.source)
  assert.equal(withdrawn.category, before.category)
  assert.equal(withdrawn.level, before.level)
  assert.equal(withdrawn.identityStatus, before.identityStatus)
  assert.deepEqual(withdrawn.evaluations, before.evaluations)
  const currentTask = db.workflow!.tasks.find((item) => item.id === task.id)!
  assert.equal(currentTask.state, before.taskState)
  assert.deepEqual(currentTask.history, before.taskHistory)
  assert.equal(currentTask.alertId, before.taskAlertId)
})

test('合并拆分、改判、补建任务与来源变更关系和历史持久化并可重置', () => {
  const storage = memory()
  const first = repository(storage)
  const db = first.load()
  const baselineAlerts = db.workflow!.alerts.length
  const baselineTasks = db.workflow!.tasks.length
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  let mainId = ''
  let duplicateId = ''
  let movedTaskId = ''
  let retainedTaskId = ''
  let addedTaskId = ''
  first.change((current) => {
    const flow = workflow(current, admin)
    const main = flow.registerAlert(
      {
        source: { department: '县公安局', recordId: 'SR-PERSIST-MAIN' },
        category: '防犯罪',
        level: '中风险',
        personId: person.id
      },
      '2026-12-16 08:00'
    )
    const duplicate = flow.registerAlert(
      {
        source: { department: '县教育局', recordId: 'SR-PERSIST-DUP' },
        category: '防犯罪',
        level: '中风险',
        personId: person.id
      },
      '2026-12-16 08:05'
    )
    mainId = main.id
    duplicateId = duplicate.id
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
    const created = flow.reassessAlert(
      main.id,
      {
        outcome: '形成任务',
        explanation: '合并后需要办理',
        tasks: [taskInput('核查主线索'), taskInput('核查关联线索', '县教育局')]
      },
      '2026-12-16 08:30'
    )
    movedTaskId = created.tasks[0].id
    retainedTaskId = created.tasks[1].id
    flow.reverseMerge(
      main.id,
      {
        taskAssignments: [
          { taskId: movedTaskId, alertId: duplicate.id },
          { taskId: retainedTaskId, alertId: main.id, reason: '来源无法区分' }
        ]
      },
      '2026-12-16 08:40'
    )
    addedTaskId = flow.addTask(
      duplicate.id,
      taskInput('恢复后补充'),
      '恢复独立预警后补充核查',
      '2026-12-16 08:50'
    ).id
    flow.reassessAlert(
      main.id,
      {
        outcome: '无需形成任务',
        explanation: '最终无需任务',
        taskDecisions: [{ taskId: retainedTaskId, cancel: true, reason: '线索已排除' }]
      },
      '2026-12-16 09:00'
    )
    flow.recordSourceChange(
      main.id,
      { type: '更正', description: '来源记录触发时间已更正' },
      '2026-12-16 09:10'
    )
  })

  const reloaded = repository(storage).load()
  assert.equal(reloaded.workflow?.alerts.length, baselineAlerts + 2)
  assert.equal(reloaded.workflow?.tasks.length, baselineTasks + 3)
  const main = reloaded.workflow!.alerts.find((item) => item.id === mainId)!
  const duplicate = reloaded.workflow!.alerts.find((item) => item.id === duplicateId)!
  assert.deepEqual(main.mergedAlertIds, [])
  assert.equal(main.mergedIntoAlertId, null)
  assert.equal(main.needsReevaluation, false)
  assert.equal(duplicate.mergedIntoAlertId, null)
  assert.deepEqual(
    main.mergeHistory!.map((item) => item.action),
    ['合并预警', '撤销合并']
  )
  assert.deepEqual(
    duplicate.mergeHistory!.map((item) => item.action),
    ['合并预警', '撤销合并']
  )
  assert.equal(main.evaluations.length, 3)
  assert.deepEqual(
    main.evaluations.map((item) => item.outcome),
    ['无需形成任务', '形成任务', '无需形成任务']
  )
  assert.deepEqual(main.evaluations[1].taskIds, [movedTaskId, retainedTaskId])
  assert.equal(duplicate.evaluations.length, 1)
  assert.equal(main.sourceChanges?.length, 1)
  assert.equal(main.sourceChanges?.[0].type, '更正')
  assert.equal(duplicate.source.recordId, 'SR-PERSIST-DUP')
  assert.equal(main.source.recordId, 'SR-PERSIST-MAIN')

  const moved = reloaded.workflow!.tasks.find((item) => item.id === movedTaskId)!
  const retained = reloaded.workflow!.tasks.find((item) => item.id === retainedTaskId)!
  const added = reloaded.workflow!.tasks.find((item) => item.id === addedTaskId)!
  assert.equal(moved.alertId, duplicateId)
  assert.equal(moved.history.at(-1)?.action, '调整预警归属')
  assert.equal(moved.history.at(-1)?.fromAlertId, mainId)
  assert.equal(moved.history.at(-1)?.toAlertId, duplicateId)
  assert.equal(retained.alertId, mainId)
  assert.equal(retained.state, '已撤销')
  assert.equal(retained.history.at(-1)?.action, '撤销任务')
  assert.equal(retained.history.at(-1)?.reason, '线索已排除')
  assert.equal(added.alertId, duplicateId)
  assert.equal(added.history[0].action, '创建任务')
  assert.equal(added.history[0].reason, '恢复独立预警后补充核查')
  assert.ok(reloaded.workflow!.notifications!.some((item) => item.type === '任务归属调整'))
  assert.ok(reloaded.workflow!.notifications!.some((item) => item.type === '任务撤销'))
  assert.ok(reloaded.workflow!.notifications!.some((item) => item.type === '来源记录更正'))

  const restored = first.reset()
  assert.equal(restored.workflow?.alerts.length, baselineAlerts)
  assert.equal(restored.workflow?.tasks.length, baselineTasks)
  assert.ok(!restored.workflow!.alerts.some((item) => item.id === mainId))
  assert.equal(repository(storage).load().workflow?.alerts.length, baselineAlerts)
})

test('仓储加载时校验合并关系、任务归属历史与来源变更记录', () => {
  const storage = memory()
  const first = repository(storage)
  const db = first.load()
  const person = db.rows.find((row) => row.kind === 'person' && row.active)!
  let mainId = ''
  let duplicateId = ''
  first.change((current) => {
    const flow = workflow(current, admin)
    const main = flow.registerAlert(
      {
        source: { department: '县公安局', recordId: 'SR-VAL-MAIN' },
        category: '防犯罪',
        level: '中风险',
        personId: person.id
      },
      '2026-12-16 08:00'
    )
    const duplicate = flow.registerAlert(
      {
        source: { department: '县教育局', recordId: 'SR-VAL-DUP' },
        category: '防犯罪',
        level: '中风险',
        personId: person.id
      },
      '2026-12-16 08:05'
    )
    mainId = main.id
    duplicateId = duplicate.id
    flow.evaluateAlert(
      main.id,
      { outcome: '无需形成任务', explanation: '初评无需任务' },
      '2026-12-16 08:10'
    )
    flow.mergeAlerts(
      main.id,
      { mergedAlertIds: [duplicate.id], reason: '同一事件' },
      '2026-12-16 08:20'
    )
  })
  const key = [...storage.values.keys()][0]
  const mergeBase = JSON.parse(storage.getItem(key)!)
  const tamper = (base: any, mutate: (data: any) => void, expected: RegExp) => {
    const copy = JSON.parse(JSON.stringify(base))
    mutate(copy)
    storage.setItem(key, JSON.stringify(copy))
    assert.throws(() => repository(storage).load(), expected)
  }
  const alertOf = (data: any, id: string) =>
    data.workflow.alerts.find((item: any) => item.id === id)
  const operator = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }

  tamper(
    mergeBase,
    (data) => {
      alertOf(data, duplicateId).mergedIntoAlertId = null
    },
    /合并关系不一致/
  )
  tamper(
    mergeBase,
    (data) => {
      alertOf(data, mainId).mergedAlertIds.push('YJ-404')
    },
    /合并的预警不存在/
  )
  tamper(
    mergeBase,
    (data) => {
      alertOf(data, mainId).mergeHistory[0].action = '错误动作'
    },
    /合并动作/
  )
  tamper(
    mergeBase,
    (data) => {
      alertOf(data, mainId).mergeHistory[0].operator = { id: 'x' }
    },
    /合并操作人/
  )
  tamper(
    mergeBase,
    (data) => {
      alertOf(data, mainId).mergeHistory[0].taskAssignments = [
        { taskId: 'RW-404', alertId: duplicateId }
      ]
    },
    /任务不存在/
  )
  tamper(
    mergeBase,
    (data) => {
      alertOf(data, mainId).needsReevaluation = 'yes'
    },
    /重新评估标记/
  )
  tamper(
    mergeBase,
    (data) => {
      alertOf(data, mainId).sourceChanges = [
        {
          id: 'LY-1',
          at: '2026-12-16 09:00',
          operator,
          type: '错误类型',
          description: '测试'
        }
      ]
    },
    /来源数据变更类型/
  )
  tamper(
    mergeBase,
    (data) => {
      alertOf(data, mainId).sourceChanges = [
        {
          id: 'LY-1',
          at: '2026-12-16 09:00',
          operator,
          type: '更正',
          description: ' '
        }
      ]
    },
    /来源数据变更缺少说明/
  )

  const splitStorage = memory()
  const splitRepo = repository(splitStorage)
  const splitDb = splitRepo.load()
  const splitPerson = splitDb.rows.find((row) => row.kind === 'person' && row.active)!
  let splitMainId = ''
  let splitDupId = ''
  let movedTaskId = ''
  let retainedTaskId = ''
  splitRepo.change((current) => {
    const flow = workflow(current, admin)
    const main = flow.registerAlert(
      {
        source: { department: '县公安局', recordId: 'SR-VAL2-MAIN' },
        category: '防犯罪',
        level: '中风险',
        personId: splitPerson.id
      },
      '2026-12-16 08:00'
    )
    const duplicate = flow.registerAlert(
      {
        source: { department: '县教育局', recordId: 'SR-VAL2-DUP' },
        category: '防犯罪',
        level: '中风险',
        personId: splitPerson.id
      },
      '2026-12-16 08:05'
    )
    splitMainId = main.id
    splitDupId = duplicate.id
    flow.evaluateAlert(
      main.id,
      { outcome: '无需形成任务', explanation: '初评无需任务' },
      '2026-12-16 08:10'
    )
    flow.mergeAlerts(
      main.id,
      { mergedAlertIds: [duplicate.id], reason: '同一事件' },
      '2026-12-16 08:20'
    )
    const tasks = flow.reassessAlert(
      main.id,
      {
        outcome: '形成任务',
        explanation: '合并后需要办理',
        tasks: [taskInput('任务一'), taskInput('任务二')]
      },
      '2026-12-16 08:30'
    ).tasks
    movedTaskId = tasks[0].id
    retainedTaskId = tasks[1].id
    flow.reverseMerge(
      main.id,
      {
        taskAssignments: [
          { taskId: movedTaskId, alertId: duplicate.id },
          { taskId: retainedTaskId, alertId: main.id, reason: '来源无法区分' }
        ]
      },
      '2026-12-16 08:40'
    )
    flow.recordSourceChange(
      main.id,
      { type: '撤回', description: '来源部门撤回原始记录' },
      '2026-12-16 08:50'
    )
  })
  const splitKey = [...splitStorage.values.keys()][0]
  const splitBase = JSON.parse(splitStorage.getItem(splitKey)!)
  const splitTamper = (mutate: (data: any) => void, expected: RegExp) => {
    const copy = JSON.parse(JSON.stringify(splitBase))
    mutate(copy)
    splitStorage.setItem(splitKey, JSON.stringify(copy))
    assert.throws(() => repository(splitStorage).load(), expected)
  }
  const taskOf = (data: any, id: string) => data.workflow.tasks.find((item: any) => item.id === id)

  splitTamper((data) => {
    const task = taskOf(data, movedTaskId)
    const record = task.history.find((item: any) => item.action === '调整预警归属')
    delete record.fromAlertId
  }, /缺少预警/)
  splitTamper((data) => {
    const task = taskOf(data, movedTaskId)
    const record = task.history.find((item: any) => item.action === '调整预警归属')
    record.fromAlertId = 'YJ-404'
  }, /原预警不存在/)
  splitTamper((data) => {
    const task = taskOf(data, movedTaskId)
    task.history = task.history.filter((item: any) => item.action !== '调整预警归属')
  }, /评估关联的任务不存在/)
  splitTamper((data) => {
    const task = taskOf(data, retainedTaskId)
    const record = task.history.find((item: any) => item.action === '调整预警归属')
    delete record.reason
  }, /留在主预警缺少原因/)
  splitTamper((data) => {
    const task = taskOf(data, retainedTaskId)
    task.history.push({
      id: 'LS-99999',
      at: '2026-12-16 09:00',
      operator,
      action: '撤销任务'
    })
  }, /撤销任务缺少原因/)
  assert.ok(splitMainId)
  assert.ok(splitDupId)
})

test('合并后未评估的主预警可初次评估并清除待重新评估标记，已合并原预警不可单独评估', () => {
  const db = database()
  const flow = workflow(db, admin)
  const main = freshAlert(db, 'unevaluated-main')
  const duplicate = freshAlert(db, 'unevaluated-dup')
  flow.mergeAlerts(
    main.id,
    { mergedAlertIds: [duplicate.id], reason: '同一事件' },
    '2026-12-16 09:20'
  )
  assert.equal(main.needsReevaluation, true)
  assert.throws(
    () =>
      flow.evaluateAlert(
        duplicate.id,
        { outcome: '无需形成任务', explanation: '不应单独评估' },
        '2026-12-16 09:25'
      ),
    /主预警|已合并/
  )
  flow.evaluateAlert(
    main.id,
    { outcome: '无需形成任务', explanation: '合并后复核无需任务' },
    '2026-12-16 09:30'
  )
  assert.equal(main.needsReevaluation, false)
  assert.equal(main.evaluations.length, 1)
})
