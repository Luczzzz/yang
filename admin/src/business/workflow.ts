import { categories, levels, localTime } from './model'
import type { Category, Database, RiskLevel } from './model'

export const roles = ['platform_admin', 'unit_admin', 'responsible'] as const
export type Role = (typeof roles)[number]
export type Actor = { id: string; name: string; role: Role; unit?: string }
export type Operator = { id: string; name: string; role: Role }

export type AlertIdentityStatus = '待核实' | '待评估' | '身份无法确认'
export type EvaluationOutcome = '无需形成任务' | '形成任务'
export type TaskState = '待分派' | '办理中' | '待审核' | '已办结' | '已撤销'

export type AlertSource = { department: string; recordId: string }

export type VerificationRecord = {
  at: string
  operator: Operator
  action: '登记预警' | '关联人员' | '身份无法确认' | '重新打开核实'
  personId?: string
  reason?: string
}

export type EvaluationRecord = {
  outcome: EvaluationOutcome
  explanation: string
  operator: Operator
  at: string
  taskIds: string[]
}

export type RiskCorrection = {
  at: string
  operator: Operator
  reason: string
  before: { category: Category; level: RiskLevel }
  after: { category: Category; level: RiskLevel }
}

export type WorkflowAlert = {
  id: string
  source: AlertSource
  category: Category
  level: RiskLevel
  time: string
  place: string
  personId: string | null
  identityStatus: AlertIdentityStatus
  verificationHistory: VerificationRecord[]
  evaluations: EvaluationRecord[]
  corrections: RiskCorrection[]
  createdAt: string
  updatedAt: string
}

export type WorkflowTask = {
  id: string
  alertId: string
  title: string
  requirements: string
  unit: string
  dueDate: string
  state: TaskState
  createdAt: string
  updatedAt: string
}

export type WorkflowState = { alerts: WorkflowAlert[]; tasks: WorkflowTask[] }

export type RegisterAlertInput = {
  source: AlertSource
  category: Category
  level: RiskLevel
  time?: string
  place?: string
  personId?: string | null
}

export type TaskInput = {
  title: string
  requirements: string
  unit: string
  dueDate: string
}

export type EvaluateAlertInput =
  | { outcome: '无需形成任务'; explanation: string }
  | { outcome: '形成任务'; explanation?: string; tasks: TaskInput[] }

export type CorrectRiskInput = {
  category?: Category
  level?: RiskLevel
  reason: string
}

export function emptyWorkflow(): WorkflowState {
  return { alerts: [], tasks: [] }
}

function ensureWorkflow(db: Database): WorkflowState {
  if (!db.workflow) db.workflow = emptyWorkflow()
  return db.workflow
}

function operatorOf(actor: Actor): Operator {
  return { id: actor.id, name: actor.name, role: actor.role }
}

function requirePlatformAdmin(actor: Actor, action: string) {
  if (actor.role !== 'platform_admin') throw Error(`仅平台管理员可以${action}`)
}

function validTime(value: string) {
  return Boolean(value) && Number.isFinite(new Date(value.replace(' ', 'T')).getTime())
}

const identityStatuses = ['待核实', '待评估', '身份无法确认'] as const
const evaluationOutcomes = ['无需形成任务', '形成任务'] as const
const taskStates = ['待分派', '办理中', '待审核', '已办结', '已撤销'] as const
const verificationActions = ['登记预警', '关联人员', '身份无法确认', '重新打开核实'] as const

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function validOperator(value: unknown): value is Operator {
  return (
    isRecord(value) &&
    nonEmpty(value.id) &&
    nonEmpty(value.name) &&
    roles.includes(value.role as Role)
  )
}

export function workflow(db: Database, actor: Actor) {
  const state = ensureWorkflow(db)
  return {
    getAlert(alertId: string): WorkflowAlert {
      requirePlatformAdmin(actor, '查看预警来源')
      return findAlert(state, alertId)
    },

    registerAlert(input: RegisterAlertInput, now = localTime()): WorkflowAlert {
      requirePlatformAdmin(actor, '登记预警')
      const department = input.source?.department?.trim() ?? ''
      const recordId = input.source?.recordId?.trim() ?? ''
      if (!department || !recordId) throw Error('请填写来源部门和来源记录')
      if (
        state.alerts.some(
          (item) => item.source.department === department && item.source.recordId === recordId
        )
      )
        throw Error('该来源记录已形成预警')
      if (!categories.includes(input.category)) throw Error('请选择业务维度')
      if (!levels.includes(input.level)) throw Error('请选择风险等级')
      const time = (input.time ?? now).trim()
      if (!validTime(time)) throw Error('请选择触发时间')
      const place = input.place?.trim() ?? ''
      let personId: string | null = null
      if (input.personId) {
        const person = db.rows.find((row) => row.id === input.personId)
        if (person?.kind !== 'person' || !person.active) throw Error('请选择启用中的人员档案')
        personId = person.id
      }
      const alert: WorkflowAlert = {
        id: `YJ-${db.next++}`,
        source: { department, recordId },
        category: input.category,
        level: input.level,
        time,
        place,
        personId,
        identityStatus: personId ? '待评估' : '待核实',
        verificationHistory: [
          {
            at: now,
            operator: operatorOf(actor),
            action: '登记预警',
            ...(personId ? { personId } : {})
          }
        ],
        evaluations: [],
        corrections: [],
        createdAt: now,
        updatedAt: now
      }
      state.alerts.push(alert)
      return alert
    },

    verifyIdentity(alertId: string, personId: string, now = localTime()): WorkflowAlert {
      requirePlatformAdmin(actor, '核实预警关联人员')
      const alert = findAlert(state, alertId)
      if (alert.identityStatus === '身份无法确认') throw Error('请先重新打开核实')
      if (alert.identityStatus !== '待核实') throw Error('仅待核实状态的预警可以关联人员')
      const person = db.rows.find((row) => row.id === personId)
      if (person?.kind !== 'person' || !person.active) throw Error('请选择启用中的人员档案')
      alert.personId = person.id
      alert.identityStatus = '待评估'
      alert.updatedAt = now
      alert.verificationHistory.push({
        at: now,
        operator: operatorOf(actor),
        action: '关联人员',
        personId: person.id
      })
      return alert
    },

    markIdentityUnconfirmed(alertId: string, reason: string, now = localTime()): WorkflowAlert {
      requirePlatformAdmin(actor, '结束身份核实')
      const alert = findAlert(state, alertId)
      if (alert.identityStatus !== '待核实') throw Error('仅待核实状态的预警可以结束身份核实')
      const note = (reason ?? '').trim()
      if (!note) throw Error('请填写身份无法确认的说明')
      alert.identityStatus = '身份无法确认'
      alert.updatedAt = now
      alert.verificationHistory.push({
        at: now,
        operator: operatorOf(actor),
        action: '身份无法确认',
        reason: note
      })
      return alert
    },

    reopenIdentityVerification(alertId: string, now = localTime()): WorkflowAlert {
      requirePlatformAdmin(actor, '重新打开核实')
      const alert = findAlert(state, alertId)
      if (alert.identityStatus !== '身份无法确认') throw Error('仅身份无法确认的预警可重新打开核实')
      alert.identityStatus = '待核实'
      alert.updatedAt = now
      alert.verificationHistory.push({
        at: now,
        operator: operatorOf(actor),
        action: '重新打开核实'
      })
      return alert
    },

    evaluateAlert(
      alertId: string,
      input: EvaluateAlertInput,
      now = localTime()
    ): { alert: WorkflowAlert; tasks: WorkflowTask[] } {
      requirePlatformAdmin(actor, '评估预警')
      const alert = findAlert(state, alertId)
      if (alert.identityStatus !== '待评估') throw Error('请先核实预警关联人员后再评估')
      if (alert.evaluations.length > 0) throw Error('该预警已完成评估')
      if (input.outcome !== '无需形成任务' && input.outcome !== '形成任务')
        throw Error('请选择评估结论')
      const explanation = (input.explanation ?? '').trim()
      if (input.outcome === '无需形成任务') {
        if (!explanation) throw Error('请填写无需形成任务的说明')
        const extraTasks = 'tasks' in input && Array.isArray(input.tasks) ? input.tasks : []
        if (extraTasks.length > 0) throw Error('无需形成任务不能创建任务')
        const record: EvaluationRecord = {
          outcome: input.outcome,
          explanation,
          operator: operatorOf(actor),
          at: now,
          taskIds: []
        }
        alert.evaluations.push(record)
        alert.updatedAt = now
        return { alert, tasks: [] }
      }
      const rawTasks = input.tasks ?? []
      if (rawTasks.length === 0) throw Error('形成任务必须至少创建一项任务')
      const prepared = rawTasks.map((task) => {
        const item: Partial<TaskInput> = task ?? {}
        const title = item.title?.trim() ?? ''
        const requirements = item.requirements?.trim() ?? ''
        const unit = item.unit?.trim() ?? ''
        const dueDate = item.dueDate?.trim() ?? ''
        if (!title) throw Error('请填写任务标题')
        if (!requirements) throw Error('请填写任务办理要求')
        if (!unit) throw Error('请选择分管单位')
        if (!validTime(dueDate)) throw Error('请填写有效的任务截止时间')
        return { title, requirements, unit, dueDate }
      })
      const tasks: WorkflowTask[] = prepared.map((item) => ({
        id: `RW-${db.next++}`,
        alertId: alert.id,
        ...item,
        state: '待分派',
        createdAt: now,
        updatedAt: now
      }))
      state.tasks.push(...tasks)
      const record: EvaluationRecord = {
        outcome: input.outcome,
        explanation,
        operator: operatorOf(actor),
        at: now,
        taskIds: tasks.map((task) => task.id)
      }
      alert.evaluations.push(record)
      alert.updatedAt = now
      return { alert, tasks }
    },

    correctAlertRisk(alertId: string, input: CorrectRiskInput, now = localTime()): WorkflowAlert {
      requirePlatformAdmin(actor, '更正风险类别或等级')
      const alert = findAlert(state, alertId)
      const reason = (input.reason ?? '').trim()
      if (!reason) throw Error('请填写更正原因')
      const category = input.category ?? alert.category
      const level = input.level ?? alert.level
      if (!categories.includes(category)) throw Error('请选择业务维度')
      if (!levels.includes(level)) throw Error('请选择风险等级')
      if (category === alert.category && level === alert.level)
        throw Error('风险类别或等级未发生变化')
      const before = { category: alert.category, level: alert.level }
      const after = { category, level }
      alert.category = category
      alert.level = level
      alert.updatedAt = now
      alert.corrections.push({
        at: now,
        operator: operatorOf(actor),
        reason,
        before,
        after
      })
      return alert
    }
  }
}

function findAlert(state: WorkflowState, id: string) {
  const alert = state.alerts.find((item) => item.id === id)
  if (!alert) throw Error('预警不存在')
  return alert
}

export function validateWorkflow(db: Database) {
  if (db.workflow === undefined) return
  const state: any = db.workflow
  if (!isRecord(state) || !Array.isArray(state.alerts) || !Array.isArray(state.tasks))
    throw Error('业务流程数据格式错误')
  const alertIds = new Set<string>()
  const taskIds = new Set<string>()
  const taskMap = new Map<string, any>()
  const sources = new Set<string>()

  for (const task of state.tasks) {
    if (!isRecord(task)) throw Error('任务记录格式错误')
    if (!nonEmpty(task.id) || taskIds.has(task.id)) throw Error('任务编号格式错误')
    taskIds.add(task.id)
    taskMap.set(task.id, task)
    if (!nonEmpty(task.alertId)) throw Error('任务缺少所属预警')
    if (!nonEmpty(task.title)) throw Error('任务缺少标题')
    if (!nonEmpty(task.requirements)) throw Error('任务缺少办理要求')
    if (!nonEmpty(task.unit)) throw Error('任务缺少分管单位')
    if (!nonEmpty(task.dueDate) || !validTime(task.dueDate)) throw Error('任务截止时间格式错误')
    if (!taskStates.includes(task.state)) throw Error('任务状态格式错误')
    if (!nonEmpty(task.createdAt) || !nonEmpty(task.updatedAt)) throw Error('任务时间格式错误')
  }

  for (const alert of state.alerts) {
    if (!isRecord(alert)) throw Error('预警记录格式错误')
    if (!nonEmpty(alert.id) || alertIds.has(alert.id)) throw Error('预警编号格式错误')
    alertIds.add(alert.id)
    if (
      !isRecord(alert.source) ||
      !nonEmpty(alert.source.department) ||
      !nonEmpty(alert.source.recordId)
    )
      throw Error('预警缺少来源信息')
    const sourceKey = `${alert.source.department}\u0000${alert.source.recordId}`
    if (sources.has(sourceKey)) throw Error('来源记录重复形成预警')
    sources.add(sourceKey)
    if (!categories.includes(alert.category)) throw Error('预警业务维度格式错误')
    if (!levels.includes(alert.level)) throw Error('预警风险等级格式错误')
    if (!nonEmpty(alert.time) || !validTime(alert.time)) throw Error('预警触发时间格式错误')
    if (typeof alert.place !== 'string') throw Error('预警触发地点格式错误')
    if (alert.personId !== null && typeof alert.personId !== 'string')
      throw Error('预警人员格式错误')
    if (
      alert.personId !== null &&
      !db.rows.some((row) => row.id === alert.personId && row.kind === 'person')
    )
      throw Error('预警关联人员不存在')
    if (!identityStatuses.includes(alert.identityStatus)) throw Error('预警核实状态格式错误')
    if (!Array.isArray(alert.verificationHistory)) throw Error('预警核实历史格式错误')
    for (const record of alert.verificationHistory) {
      if (!isRecord(record)) throw Error('预警核实历史格式错误')
      if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('核实时间格式错误')
      if (!validOperator(record.operator)) throw Error('核实操作人格式错误')
      if (!verificationActions.includes(record.action)) throw Error('核实动作格式错误')
      if (record.action === '关联人员' && !nonEmpty(record.personId))
        throw Error('核实记录缺少关联人员')
      if (record.action === '身份无法确认' && !nonEmpty(record.reason))
        throw Error('身份无法确认缺少说明')
    }
    if (!Array.isArray(alert.evaluations)) throw Error('预警评估历史格式错误')
    for (const record of alert.evaluations) {
      if (!isRecord(record)) throw Error('预警评估历史格式错误')
      if (!evaluationOutcomes.includes(record.outcome)) throw Error('评估结论格式错误')
      if (typeof record.explanation !== 'string') throw Error('评估说明格式错误')
      if (!validOperator(record.operator)) throw Error('评估操作人格式错误')
      if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('评估时间格式错误')
      if (!Array.isArray(record.taskIds)) throw Error('评估关联任务格式错误')
      if (record.outcome === '无需形成任务') {
        if (!nonEmpty(record.explanation)) throw Error('无需形成任务缺少说明')
        if (record.taskIds.length > 0) throw Error('无需形成任务不能关联任务')
      } else if (record.taskIds.length < 1) throw Error('形成任务评估至少关联一项任务')
      for (const taskId of record.taskIds) {
        if (!nonEmpty(taskId)) throw Error('评估关联任务格式错误')
        const task = taskMap.get(taskId)
        if (!task || task.alertId !== alert.id) throw Error('评估关联的任务不存在')
      }
    }
    if (!Array.isArray(alert.corrections)) throw Error('预警更正历史格式错误')
    for (const record of alert.corrections) {
      if (!isRecord(record)) throw Error('预警更正历史格式错误')
      if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('更正时间格式错误')
      if (!validOperator(record.operator)) throw Error('更正操作人格式错误')
      if (!nonEmpty(record.reason)) throw Error('更正记录缺少原因')
      if (!isRecord(record.before) || !isRecord(record.after)) throw Error('更正前后值格式错误')
      if (
        !categories.includes(record.before.category) ||
        !levels.includes(record.before.level) ||
        !categories.includes(record.after.category) ||
        !levels.includes(record.after.level)
      )
        throw Error('更正前后值格式错误')
      if (
        record.before.category === record.after.category &&
        record.before.level === record.after.level
      )
        throw Error('更正记录未发生变化')
    }
    if (!nonEmpty(alert.createdAt) || !nonEmpty(alert.updatedAt)) throw Error('预警时间格式错误')
    if (alert.identityStatus === '待评估') {
      if (!nonEmpty(alert.personId)) throw Error('待评估预警缺少关联人员')
    } else {
      if (alert.personId !== null) throw Error('未核实预警不应关联人员')
      if (alert.evaluations.length > 0) throw Error('未核实预警不应存在评估记录')
    }
  }

  for (const task of state.tasks) {
    if (!alertIds.has(task.alertId)) throw Error('任务关联的预警不存在')
  }
}
