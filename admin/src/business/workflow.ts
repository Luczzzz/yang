import { categories, levels, localTime } from './model'
import type { Category, Database, RiskLevel } from './model'

export const roles = ['platform_admin', 'unit_admin', 'responsible'] as const
export type Role = (typeof roles)[number]
export type Actor = { id: string; name: string; role: Role; unit?: string }
export type Operator = { id: string; name: string; role: Role }

export type StaffMember = { id: string; name: string; role: Role; unit?: string }

export const roleLabels: Record<Role, string> = {
  platform_admin: '平台管理员',
  unit_admin: '分管单位管理员',
  responsible: '责任人'
}

export const demoStaff: StaffMember[] = [
  { id: 'admin-1', name: '平台管理员', role: 'platform_admin' },
  { id: 'admin-2', name: '周明', role: 'platform_admin' },
  { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' },
  { id: 'person-1', name: '责任人', role: 'responsible', unit: '县公安局' },
  { id: 'person-2', name: '陈警官', role: 'responsible', unit: '县公安局' },
  { id: 'admin-edu', name: '王老师', role: 'unit_admin', unit: '县教育局' },
  { id: 'resp-edu-1', name: '李老师', role: 'responsible', unit: '县教育局' },
  { id: 'resp-edu-2', name: '张老师', role: 'responsible', unit: '县教育局' },
  { id: 'resp-women-1', name: '徐女士', role: 'responsible', unit: '县妇联' },
  { id: 'resp-women-2', name: '何女士', role: 'responsible', unit: '县妇联' },
  { id: 'admin-xiping', name: '叶主任', role: 'unit_admin', unit: '西屏街道办' },
  { id: 'resp-xiping-1', name: '刘网格', role: 'responsible', unit: '西屏街道办' },
  { id: 'resp-xiping-2', name: '潘网格', role: 'responsible', unit: '西屏街道办' },
  { id: 'admin-police', name: '郑所长', role: 'unit_admin', unit: '辖区派出所' },
  { id: 'resp-police-1', name: '周民警', role: 'responsible', unit: '辖区派出所' },
  { id: 'resp-police-2', name: '吴民警', role: 'responsible', unit: '辖区派出所' },
  { id: 'admin-grid', name: '金站长', role: 'unit_admin', unit: '社区网格站' },
  { id: 'resp-grid-1', name: '黄网格员', role: 'responsible', unit: '社区网格站' },
  { id: 'resp-grid-2', name: '胡网格员', role: 'responsible', unit: '社区网格站' },
  { id: 'admin-civil', name: '杨科长', role: 'unit_admin', unit: '县民政局' },
  { id: 'resp-civil-1', name: '许社工', role: 'responsible', unit: '县民政局' },
  { id: 'resp-civil-2', name: '何社工', role: 'responsible', unit: '县民政局' },
  { id: 'resp-youth-1', name: '孙干事', role: 'responsible', unit: '团县委' },
  { id: 'resp-youth-2', name: '蒋干事', role: 'responsible', unit: '团县委' }
]

export function initialStaff(): StaffMember[] {
  return demoStaff.map((item) => ({ ...item }))
}

export function staffDirectory(db: Database): StaffMember[] {
  const members = db.workflow?.staff ?? initialStaff()
  return members.map((item) => ({ ...item }))
}

export function actorFromStaff(member: StaffMember): Actor {
  return member.unit
    ? { id: member.id, name: member.name, role: member.role, unit: member.unit }
    : { id: member.id, name: member.name, role: member.role }
}

export type AlertIdentityStatus = '待核实' | '待评估' | '身份无法确认'
export type EvaluationOutcome = '无需形成任务' | '形成任务'
export type TaskState = '待分派' | '办理中' | '待审核' | '已办结' | '已撤销'
export type TaskResponseResult = '已完成' | '无法完成' | '不适用'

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

export type TaskOwnershipDecision = {
  taskId: string
  alertId: string
  reason?: string
}

export type AlertMergeRecord = {
  id: string
  at: string
  operator: Operator
  action: '合并预警' | '撤销合并'
  mainAlertId: string
  mergedAlertIds: string[]
  reason?: string
  taskAssignments?: TaskOwnershipDecision[]
}

export type SourceChangeType = '更正' | '撤回'
export type SourceChangeDecision = '维持现有预警与任务' | '重新评估预警' | '调整关联任务'

export type SourceChangeDecisionRecord = {
  at: string
  operator: Operator
  decision: SourceChangeDecision
  note?: string
}

export type SourceChangeRecord = {
  id: string
  at: string
  operator: Operator
  type: SourceChangeType
  description: string
  reason?: string
  decision?: SourceChangeDecisionRecord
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
  mergedAlertIds?: string[]
  mergedIntoAlertId?: string | null
  mergeHistory?: AlertMergeRecord[]
  needsReevaluation?: boolean
  sourceChanges?: SourceChangeRecord[]
  createdAt: string
  updatedAt: string
}

export type TaskReview = {
  at: string
  operator: Operator
  decision: '通过' | '退回'
  comment: string
}

export type TaskResponse = {
  id: string
  at: string
  operator: Operator
  explanation: string
  result: TaskResponseResult
  reason?: string
  review?: TaskReview
}

export type TaskHistoryAction =
  | '创建任务'
  | '指派责任人'
  | '提交反馈'
  | '审核通过'
  | '审核退回'
  | '改派责任人'
  | '调整归属单位'
  | '申请延期'
  | '批准延期'
  | '拒绝延期'
  | '申请撤销'
  | '撤销任务'
  | '拒绝撤销'
  | '追加跟进'
  | '创建关联任务'
  | '调整预警归属'

export type TaskHistoryRecord = {
  id: string
  at: string
  operator: Operator
  action: TaskHistoryAction
  note?: string
  reason?: string
  fromAssigneeId?: string | null
  toAssigneeId?: string | null
  fromUnit?: string
  toUnit?: string
  responseId?: string
  comment?: string
  beforeDueDate?: string
  afterDueDate?: string
  relatedTaskId?: string
  alertId?: string
  requestId?: string
  fromAlertId?: string
  toAlertId?: string
  onBehalf?: boolean
}

export type NotificationType =
  | '任务分派'
  | '任务待审核'
  | '重新提交反馈'
  | '任务退回'
  | '任务办结'
  | '任务改派'
  | '任务归属调整'
  | '延期申请'
  | '任务延期'
  | '延期拒绝'
  | '撤销申请'
  | '任务撤销'
  | '撤销拒绝'
  | '任务临期提醒'
  | '任务逾期提醒'
  | '来源记录更正'
  | '来源记录撤回'

export type WorkflowNotification = {
  id: string
  at: string
  type: NotificationType
  recipientIds: string[]
  message: string
  taskId?: string
  alertId?: string
  dueDate?: string
  channel?: string
}

export type TaskChangeRequestType = '延期' | '撤销'
export type TaskChangeRequestStatus = '待处理' | '已批准' | '已拒绝'
export type TaskChangeRequestDecision = {
  at: string
  operator: Operator
  decision: '批准' | '拒绝'
  reason: string
}
export type TaskChangeRequest = {
  id: string
  type: TaskChangeRequestType
  at: string
  operator: Operator
  reason: string
  proposedDueDate?: string
  status: TaskChangeRequestStatus
  decision?: TaskChangeRequestDecision
}

export type TaskFollowUp = {
  id: string
  at: string
  operator: Operator
  note: string
}

export type WorkflowTask = {
  id: string
  alertId: string
  title: string
  requirements: string
  unit: string
  dueDate: string
  state: TaskState
  assigneeId: string | null
  responses: TaskResponse[]
  requests: TaskChangeRequest[]
  followUps: TaskFollowUp[]
  relatedTaskId?: string
  history: TaskHistoryRecord[]
  createdAt: string
  updatedAt: string
}

export type WorkflowState = {
  alerts: WorkflowAlert[]
  tasks: WorkflowTask[]
  staff?: StaffMember[]
  notifications?: WorkflowNotification[]
}

export type AssignTaskInput = { assigneeId: string; reason?: string }
export type ReassignTaskInput = { assigneeId: string; reason: string }
export type ChangeTaskUnitInput = { unit: string; reason: string }
export type RequestExtensionInput = { proposedDueDate: string; reason: string }
export type DecideRequestInput = { decision: '批准' | '拒绝'; reason: string }
export type RequestCancellationInput = { reason: string }
export type CancelTaskInput = { reason: string }
export type ReminderConfig = { leadHours?: number; repeatHours?: number; channel?: string }
export type FollowUpInput = { note: string }
export type RelatedTaskInput = TaskInput & { reason: string }
export type SubmitResponseInput = {
  explanation: string
  result: TaskResponseResult
  reason?: string
}
export type ReviewTaskInput = { decision: '通过' | '退回'; comment?: string }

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

export type MergeAlertsInput = {
  mergedAlertIds: string[]
  reason?: string
}

export type ReverseMergeInput = {
  taskAssignments?: TaskOwnershipDecision[]
  reason?: string
}

export type TaskCancellationDecision = {
  taskId: string
  cancel: boolean
  reason?: string
}

export type SourceChangeInput = {
  type: SourceChangeType
  description: string
  reason?: string
}

export type ReassessAlertInput =
  | { outcome: '无需形成任务'; explanation: string; taskDecisions?: TaskCancellationDecision[] }
  | { outcome: '形成任务'; explanation?: string; tasks: TaskInput[] }

export type DecideSourceChangeInput = {
  decision: SourceChangeDecision
  note?: string
}

export type TaskSummary = {
  id: string
  title: string
  requirements: string
  unit: string
  dueDate: string
  state: TaskState
  assigneeId: string | null
  assigneeName: string | null
  relatedTaskId?: string
  createdAt: string
  updatedAt: string
}

export type TaskProgress = {
  total: number
  pendingAssignment: number
  inProgress: number
  pendingReview: number
  completed: number
  canceled: number
  overdue: number
}

export type AlertTaskBrief = {
  id: string
  taskId: string
  alertId: string
  reason?: string
}

export type AlertView = Omit<
  WorkflowAlert,
  'verificationHistory' | 'evaluations' | 'corrections' | 'sourceChanges' | 'mergeHistory'
> & {
  personName: string | null
  personActive: boolean
  verificationHistory: VerificationRecord[]
  evaluations: EvaluationRecord[]
  corrections: RiskCorrection[]
  sourceChanges: SourceChangeRecord[]
  mergeHistory: AlertMergeRecord[]
  latestEvaluation: EvaluationRecord | null
  tasks: TaskSummary[]
  taskProgress: TaskProgress
  mergedAlerts: {
    id: string
    source: AlertSource
    category: Category
    level: RiskLevel
    identityStatus: AlertIdentityStatus
    mergedIntoAlertId: string | null
    needsReevaluation: boolean
  }[]
  mergedIntoMain: {
    id: string
    source: AlertSource
    category: Category
    level: RiskLevel
  } | null
}

export type TaskHistoryView = TaskHistoryRecord & {
  fromAssigneeName?: string
  toAssigneeName?: string
}

export type TaskPermissions = {
  canAssign: boolean
  canAssignOnBehalf: boolean
  canReassign: boolean
  canChangeUnit: boolean
  canSubmitResponse: boolean
  canReview: boolean
  canRequestExtension: boolean
  canRequestCancellation: boolean
  canCancel: boolean
  canDecideExtension: boolean
  canDecideCancellation: boolean
  canAddFollowUp: boolean
  canCreateRelatedTask: boolean
  canViewAlert: boolean
}

export type TaskView = {
  id: string
  title: string
  requirements: string
  unit: string
  dueDate: string
  state: TaskState
  assigneeId: string | null
  assigneeName: string | null
  responses: TaskResponse[]
  requests: TaskChangeRequest[]
  followUps: TaskFollowUp[]
  relatedTaskId?: string
  relatedTask: TaskSummary | null
  history: TaskHistoryView[]
  createdAt: string
  updatedAt: string
  alertId?: string
  alert: {
    id: string
    source: AlertSource
    category: Category
    level: RiskLevel
    time: string
    place: string
    personId: string | null
    personName: string | null
    identityStatus: AlertIdentityStatus
    latestEvaluation: EvaluationRecord | null
    needsReevaluation: boolean
    mergedIntoAlertId: string | null
  } | null
  permissions: TaskPermissions
}

export type NotificationView = WorkflowNotification & {
  taskTitle?: string
}

export function emptyWorkflow(): WorkflowState {
  return { alerts: [], tasks: [], staff: initialStaff(), notifications: [] }
}

function ensureWorkflow(db: Database): WorkflowState {
  if (!db.workflow) db.workflow = emptyWorkflow()
  const state = db.workflow
  if (!state.staff) state.staff = initialStaff()
  if (!state.notifications) state.notifications = []
  return state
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

function timeMs(value: string) {
  return new Date(value.replace(' ', 'T')).getTime()
}

const identityStatuses = ['待核实', '待评估', '身份无法确认'] as const
const evaluationOutcomes = ['无需形成任务', '形成任务'] as const
const taskStates = ['待分派', '办理中', '待审核', '已办结', '已撤销'] as const
const verificationActions = ['登记预警', '关联人员', '身份无法确认', '重新打开核实'] as const
const responseResults = ['已完成', '无法完成', '不适用'] as const
const reviewDecisions = ['通过', '退回'] as const
const taskHistoryActions = [
  '创建任务',
  '指派责任人',
  '提交反馈',
  '审核通过',
  '审核退回',
  '改派责任人',
  '调整归属单位',
  '申请延期',
  '批准延期',
  '拒绝延期',
  '申请撤销',
  '撤销任务',
  '拒绝撤销',
  '追加跟进',
  '创建关联任务',
  '调整预警归属'
] as const
const notificationTypes = [
  '任务分派',
  '任务待审核',
  '重新提交反馈',
  '任务退回',
  '任务办结',
  '任务改派',
  '任务归属调整',
  '延期申请',
  '任务延期',
  '延期拒绝',
  '撤销申请',
  '任务撤销',
  '撤销拒绝',
  '任务临期提醒',
  '任务逾期提醒',
  '来源记录更正',
  '来源记录撤回'
] as const
const requestTypes = ['延期', '撤销'] as const
const requestStatuses = ['待处理', '已批准', '已拒绝'] as const
const requestDecisions = ['批准', '拒绝'] as const
const mergeActions = ['合并预警', '撤销合并'] as const
const sourceChangeTypes = ['更正', '撤回'] as const
const sourceChangeDecisions = ['维持现有预警与任务', '重新评估预警', '调整关联任务'] as const

function staffMembers(state: WorkflowState): StaffMember[] {
  return state.staff ?? []
}

function unitAdmins(state: WorkflowState, unit: string): StaffMember[] {
  return staffMembers(state).filter((item) => item.role === 'unit_admin' && item.unit === unit)
}

function platformAdmins(state: WorkflowState): StaffMember[] {
  return staffMembers(state).filter((item) => item.role === 'platform_admin')
}

function taskRecipients(state: WorkflowState, task: WorkflowTask, extra: string[] = []) {
  const ids = new Set<string>()
  if (task.assigneeId) ids.add(task.assigneeId)
  const admins = unitAdmins(state, task.unit)
  for (const admin of admins) ids.add(admin.id)
  if (admins.length === 0) for (const admin of platformAdmins(state)) ids.add(admin.id)
  for (const id of extra) ids.add(id)
  return [...ids]
}

function reviewRecipients(state: WorkflowState, task: WorkflowTask) {
  const admins = unitAdmins(state, task.unit)
  return (admins.length > 0 ? admins : platformAdmins(state)).map((item) => item.id)
}

function involvedRecipients(state: WorkflowState, task: WorkflowTask, extra: string[] = []) {
  const ids = new Set(taskRecipients(state, task, extra))
  const known = new Set(staffMembers(state).map((item) => item.id))
  const add = (id: string | null | undefined) => {
    if (id && known.has(id)) ids.add(id)
  }
  for (const record of task.history) {
    add(record.fromAssigneeId)
    add(record.toAssigneeId)
    add(record.operator.id)
    if (record.fromUnit) for (const admin of unitAdmins(state, record.fromUnit)) add(admin.id)
    if (record.toUnit) for (const admin of unitAdmins(state, record.toUnit)) add(admin.id)
  }
  return [...ids]
}

function pushNotification(
  db: Database,
  state: WorkflowState,
  notification: Omit<WorkflowNotification, 'id'> & { recipientIds: string[] }
) {
  const list = state.notifications ?? (state.notifications = [])
  const record: WorkflowNotification = { id: `TZ-${db.next++}`, ...notification }
  list.push(record)
  return record
}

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

function alertHasTasks(state: WorkflowState, alertId: string) {
  return state.tasks.some((task) => task.alertId === alertId)
}

function normalizeTaskInput(task: TaskInput) {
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
}

function makeTask(
  db: Database,
  alertId: string,
  item: ReturnType<typeof normalizeTaskInput>,
  operator: Operator,
  now: string,
  extra: Pick<TaskHistoryRecord, 'reason' | 'note'> = {}
): WorkflowTask {
  return {
    id: `RW-${db.next++}`,
    alertId,
    ...item,
    state: '待分派',
    assigneeId: null,
    responses: [],
    requests: [],
    followUps: [],
    history: [
      {
        id: `LS-${db.next++}`,
        at: now,
        operator,
        action: '创建任务',
        alertId,
        ...extra
      }
    ],
    createdAt: now,
    updatedAt: now
  }
}

export function workflow(db: Database, rawActor: Actor) {
  const state = ensureWorkflow(db)
  const actor = resolveActor(state, rawActor)
  return {
    getAlert(alertId: string): WorkflowAlert {
      requirePlatformAdmin(actor, '查看预警来源')
      return findAlert(state, alertId)
    },

    listAlertViews(): AlertView[] {
      requirePlatformAdmin(actor, '查看预警来源')
      return state.alerts.map((alert) => buildAlertView(db, state, alert))
    },

    getAlertView(alertId: string): AlertView {
      requirePlatformAdmin(actor, '查看预警来源')
      return buildAlertView(db, state, findAlert(state, alertId))
    },

    getTask(taskId: string): WorkflowTask {
      const task = findTask(state, taskId)
      requireTaskAccess(actor, task)
      return task
    },

    listTaskViews(): TaskView[] {
      return state.tasks
        .filter((task) => taskAccessible(actor, task))
        .map((task) => buildTaskView(db, state, actor, task))
    },

    getTaskView(taskId: string): TaskView {
      const task = findTask(state, taskId)
      requireTaskAccess(actor, task)
      return buildTaskView(db, state, actor, task)
    },

    listNotifications(): NotificationView[] {
      const taskMap = new Map(state.tasks.map((task) => [task.id, task]))
      return (state.notifications ?? [])
        .filter((item) => item.recipientIds.includes(actor.id))
        .map((item) => {
          const task = item.taskId ? taskMap.get(item.taskId) : undefined
          const safeTask = task && taskAccessible(actor, task) ? task : undefined
          const view: NotificationView = {
            ...clone(item),
            ...(safeTask ? { taskTitle: safeTask.title } : {})
          }
          if (actor.role !== 'platform_admin') {
            delete view.alertId
            if (!safeTask) delete view.taskId
          }
          return view
        })
    },

    listAssignableStaff(unit: string): StaffMember[] {
      if (actor.role !== 'unit_admin' && actor.role !== 'platform_admin')
        throw Error('仅管理员可以查看可指派人员')
      if (actor.role === 'unit_admin' && actor.unit !== unit)
        throw Error('仅本单位管理员可以查看本单位责任人')
      if (actor.role === 'platform_admin' && unitAdmins(state, unit).length > 0)
        throw Error('该单位已有管理员，不能代为指派责任人')
      return staffMembers(state)
        .filter((item) => item.role === 'responsible' && item.unit === unit)
        .map((item) => ({ ...item }))
    },

    getCapabilities() {
      return {
        role: actor.role,
        canViewAlerts: actor.role === 'platform_admin',
        canRegisterAlert: actor.role === 'platform_admin',
        canVerifyAlert: actor.role === 'platform_admin',
        canEvaluateAlert: actor.role === 'platform_admin',
        canMergeAlerts: actor.role === 'platform_admin',
        canRecordSourceChange: actor.role === 'platform_admin',
        canRunDueReminders: actor.role === 'platform_admin'
      }
    },

    runDueReminders(now = localTime(), config: ReminderConfig = {}): WorkflowNotification[] {
      requirePlatformAdmin(actor, '生成任务到期提醒')
      if (!validTime(now)) throw Error('提醒时间格式错误')
      const leadHours = config.leadHours ?? 24
      const repeatHours = config.repeatHours ?? 24
      const channel = (config.channel ?? '站内').trim()
      if (!Number.isFinite(leadHours) || leadHours <= 0) throw Error('提醒提前时点配置无效')
      if (!Number.isFinite(repeatHours) || repeatHours <= 0) throw Error('提醒重复间隔配置无效')
      if (!channel) throw Error('提醒渠道配置无效')
      const nowMs = timeMs(now)
      const created: WorkflowNotification[] = []
      for (const task of state.tasks) {
        if (task.state !== '办理中' && task.state !== '待审核') continue
        const dueMs = timeMs(task.dueDate)
        const overdue = nowMs > dueMs
        const approaching = !overdue && dueMs - nowMs <= leadHours * 3600000
        if (!overdue && !approaching) continue
        const type: NotificationType = overdue ? '任务逾期提醒' : '任务临期提醒'
        const last = (state.notifications ?? [])
          .filter(
            (item) => item.taskId === task.id && item.type === type && item.dueDate === task.dueDate
          )
          .at(-1)
        if (last) {
          const elapsed = nowMs - timeMs(last.at)
          if (elapsed >= 0 && elapsed < repeatHours * 3600000) continue
          if (elapsed < 0) continue
        }
        const recipients = new Set(taskRecipients(state, task))
        if (overdue)
          for (const platformAdmin of platformAdmins(state)) recipients.add(platformAdmin.id)
        const notification = pushNotification(db, state, {
          at: now,
          type,
          taskId: task.id,
          alertId: task.alertId,
          recipientIds: [...recipients],
          dueDate: task.dueDate,
          channel,
          message: overdue
            ? `任务「${task.title}」已逾期，截止时间${task.dueDate}`
            : `任务「${task.title}」即将到期，截止时间${task.dueDate}`
        })
        created.push(notification)
      }
      return created
    },

    assignTask(taskId: string, input: AssignTaskInput, now = localTime()): WorkflowTask {
      const task = findTask(state, taskId)
      const reason = (input?.reason ?? '').trim()
      let onBehalf = false
      if (actor.role === 'unit_admin') {
        if (actor.unit !== task.unit) throw Error('仅本单位管理员可以指派责任人')
      } else if (actor.role === 'platform_admin') {
        if (unitAdmins(state, task.unit).length > 0)
          throw Error('该单位已有管理员，不能代为指派责任人')
        if (!reason) throw Error('代为指派责任人必须填写原因')
        onBehalf = true
      } else {
        throw Error('仅分管单位管理员或平台管理员可以指派责任人')
      }
      if (task.state !== '待分派') throw Error('仅待分派的任务可以指派责任人')
      const assignee = staffMembers(state).find(
        (item) => item.id === (input?.assigneeId ?? '').trim()
      )
      if (!assignee || assignee.role !== 'responsible' || assignee.unit !== task.unit)
        throw Error('请选择任务所属单位的责任人')
      task.assigneeId = assignee.id
      task.state = '办理中'
      task.updatedAt = now
      task.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '指派责任人',
        toAssigneeId: assignee.id,
        ...(reason ? { reason } : {}),
        ...(onBehalf ? { onBehalf: true } : {})
      })
      pushNotification(db, state, {
        at: now,
        type: '任务分派',
        taskId: task.id,
        alertId: task.alertId,
        recipientIds: taskRecipients(state, task),
        message: `任务「${task.title}」已分派给${assignee.name}`
      })
      return task
    },

    reassignTask(taskId: string, input: ReassignTaskInput, now = localTime()): WorkflowTask {
      const task = findTask(state, taskId)
      const reason = (input?.reason ?? '').trim()
      let onBehalf = false
      if (actor.role === 'unit_admin') {
        if (actor.unit !== task.unit) throw Error('仅本单位管理员可以改派责任人')
      } else if (actor.role === 'platform_admin') {
        if (unitAdmins(state, task.unit).length > 0)
          throw Error('该单位已有管理员，不能代为改派责任人')
        if (!reason) throw Error('代为改派责任人必须填写原因')
        onBehalf = true
      } else {
        throw Error('仅分管单位管理员可以改派责任人')
      }
      if (!reason) throw Error('请填写改派原因')
      if (task.state !== '办理中') throw Error('仅办理中的任务可以改派责任人')
      const assignee = staffMembers(state).find(
        (item) => item.id === (input?.assigneeId ?? '').trim()
      )
      if (!assignee || assignee.role !== 'responsible' || assignee.unit !== task.unit)
        throw Error('请选择任务所属单位的责任人')
      if (assignee.id === task.assigneeId) throw Error('改派责任人不能与原责任人相同')
      const previousAssigneeId = task.assigneeId
      task.assigneeId = assignee.id
      task.updatedAt = now
      task.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '改派责任人',
        fromAssigneeId: previousAssigneeId,
        toAssigneeId: assignee.id,
        reason,
        ...(onBehalf ? { onBehalf: true } : {})
      })
      const extra = previousAssigneeId ? [previousAssigneeId] : []
      pushNotification(db, state, {
        at: now,
        type: '任务改派',
        taskId: task.id,
        alertId: task.alertId,
        recipientIds: taskRecipients(state, task, extra),
        message: `任务「${task.title}」已改派给${assignee.name}`
      })
      return task
    },

    changeTaskUnit(taskId: string, input: ChangeTaskUnitInput, now = localTime()): WorkflowTask {
      requirePlatformAdmin(actor, '调整任务归属单位')
      const task = findTask(state, taskId)
      const unit = (input?.unit ?? '').trim()
      const reason = (input?.reason ?? '').trim()
      if (!reason) throw Error('请填写归属单位调整原因')
      if (!unit) throw Error('请选择分管单位')
      if (unit === task.unit) throw Error('任务已属于该分管单位')
      if (task.state === '已办结' || task.state === '已撤销')
        throw Error('已办结或已撤销任务不能调整归属单位')
      if (task.state === '待审核') throw Error('待审核任务请先完成审核后再调整归属单位')
      const oldUnit = task.unit
      const oldAssigneeId = task.assigneeId
      const recipients = new Set(taskRecipients(state, task))
      for (const adminMember of unitAdmins(state, unit)) recipients.add(adminMember.id)
      if (unitAdmins(state, unit).length === 0)
        for (const platformAdmin of platformAdmins(state)) recipients.add(platformAdmin.id)
      task.unit = unit
      task.assigneeId = null
      task.state = '待分派'
      task.updatedAt = now
      task.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '调整归属单位',
        fromUnit: oldUnit,
        toUnit: unit,
        fromAssigneeId: oldAssigneeId,
        toAssigneeId: null,
        reason
      })
      pushNotification(db, state, {
        at: now,
        type: '任务归属调整',
        taskId: task.id,
        alertId: task.alertId,
        recipientIds: [...recipients],
        message: `任务「${task.title}」分管单位由${oldUnit}调整为${unit}`
      })
      return task
    },

    requestExtension(
      taskId: string,
      input: RequestExtensionInput,
      now = localTime()
    ): WorkflowTask {
      const task = findTask(state, taskId)
      if (actor.role === 'responsible') {
        if (task.assigneeId !== actor.id) throw Error('仅任务责任人可以申请延期')
      } else if (actor.role === 'unit_admin') {
        if (actor.unit !== task.unit) throw Error('仅本单位管理员可以申请延期')
      } else {
        throw Error('仅任务责任人或分管单位管理员可以申请延期')
      }
      if (task.state === '已办结' || task.state === '已撤销')
        throw Error('已办结或已撤销任务不能申请延期')
      const proposedDueDate = (input?.proposedDueDate ?? '').trim()
      const reason = (input?.reason ?? '').trim()
      if (!reason) throw Error('请填写延期原因')
      if (!validTime(proposedDueDate)) throw Error('请填写有效的延期截止时间')
      if (timeMs(proposedDueDate) <= timeMs(task.dueDate))
        throw Error('延期截止时间必须晚于当前截止时间')
      if (task.requests.some((item) => item.type === '延期' && item.status === '待处理'))
        throw Error('已有待处理的延期申请')
      const platformIds = platformAdmins(state).map((item) => item.id)
      if (platformIds.length === 0) throw Error('缺少平台管理员')
      const request: TaskChangeRequest = {
        id: `SQ-${db.next++}`,
        type: '延期',
        at: now,
        operator: operatorOf(actor),
        reason,
        proposedDueDate,
        status: '待处理'
      }
      task.requests.push(request)
      task.updatedAt = now
      task.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '申请延期',
        beforeDueDate: task.dueDate,
        afterDueDate: proposedDueDate,
        reason,
        requestId: request.id
      })
      pushNotification(db, state, {
        at: now,
        type: '延期申请',
        taskId: task.id,
        alertId: task.alertId,
        recipientIds: platformIds,
        message: `任务「${task.title}」申请延期至${proposedDueDate}`
      })
      return task
    },

    decideExtension(
      taskId: string,
      requestId: string,
      input: DecideRequestInput,
      now = localTime()
    ): WorkflowTask {
      requirePlatformAdmin(actor, '处理延期申请')
      const task = findTask(state, taskId)
      const request = task.requests.find((item) => item.id === requestId && item.type === '延期')
      if (!request) throw Error('延期申请不存在')
      if (request.status !== '待处理') throw Error('该延期申请已处理')
      if (task.state === '已办结' || task.state === '已撤销')
        throw Error('已办结或已撤销任务无法处理延期申请')
      if (!requestDecisions.includes(input?.decision as '批准' | '拒绝'))
        throw Error('请选择延期处理结论')
      const reason = (input?.reason ?? '').trim()
      if (!reason) throw Error('请填写延期处理原因')
      const decision = input.decision
      const proposedDueDate = (request.proposedDueDate ?? '').trim()
      if (decision === '批准') {
        if (!validTime(proposedDueDate)) throw Error('延期截止时间格式错误')
        if (timeMs(proposedDueDate) <= timeMs(task.dueDate))
          throw Error('延期截止时间必须晚于当前截止时间')
      }
      request.decision = {
        at: now,
        operator: operatorOf(actor),
        decision,
        reason
      }
      task.updatedAt = now
      const extra = [request.operator.id]
      if (decision === '批准') {
        const beforeDueDate = task.dueDate
        request.status = '已批准'
        task.dueDate = proposedDueDate
        task.history.push({
          id: `LS-${db.next++}`,
          at: now,
          operator: operatorOf(actor),
          action: '批准延期',
          beforeDueDate,
          afterDueDate: proposedDueDate,
          reason,
          requestId: request.id
        })
        pushNotification(db, state, {
          at: now,
          type: '任务延期',
          taskId: task.id,
          alertId: task.alertId,
          recipientIds: taskRecipients(state, task, extra),
          message: `任务「${task.title}」截止时间调整为${proposedDueDate}`
        })
      } else {
        request.status = '已拒绝'
        task.history.push({
          id: `LS-${db.next++}`,
          at: now,
          operator: operatorOf(actor),
          action: '拒绝延期',
          reason,
          requestId: request.id
        })
        pushNotification(db, state, {
          at: now,
          type: '延期拒绝',
          taskId: task.id,
          alertId: task.alertId,
          recipientIds: taskRecipients(state, task, extra),
          message: `任务「${task.title}」延期申请被拒绝：${reason}`
        })
      }
      return task
    },

    requestCancellation(
      taskId: string,
      input: RequestCancellationInput,
      now = localTime()
    ): WorkflowTask {
      const task = findTask(state, taskId)
      if (actor.role === 'unit_admin') {
        if (actor.unit !== task.unit) throw Error('仅本单位管理员可以申请撤销任务')
      } else if (actor.role === 'platform_admin') {
        throw Error('平台管理员可以直接撤销任务')
      } else {
        throw Error('仅分管单位管理员可以申请撤销任务')
      }
      if (task.state === '已办结' || task.state === '已撤销')
        throw Error('已办结或已撤销任务不能申请撤销')
      const reason = (input?.reason ?? '').trim()
      if (!reason) throw Error('请填写撤销原因')
      if (task.requests.some((item) => item.type === '撤销' && item.status === '待处理'))
        throw Error('已有待处理的撤销申请')
      const platformIds = platformAdmins(state).map((item) => item.id)
      if (platformIds.length === 0) throw Error('缺少平台管理员')
      const request: TaskChangeRequest = {
        id: `SQ-${db.next++}`,
        type: '撤销',
        at: now,
        operator: operatorOf(actor),
        reason,
        status: '待处理'
      }
      task.requests.push(request)
      task.updatedAt = now
      task.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '申请撤销',
        reason,
        requestId: request.id
      })
      pushNotification(db, state, {
        at: now,
        type: '撤销申请',
        taskId: task.id,
        alertId: task.alertId,
        recipientIds: platformIds,
        message: `任务「${task.title}」申请撤销：${reason}`
      })
      return task
    },

    cancelTask(taskId: string, input: CancelTaskInput, now = localTime()): WorkflowTask {
      requirePlatformAdmin(actor, '撤销任务')
      const task = findTask(state, taskId)
      if (task.state === '已办结' || task.state === '已撤销')
        throw Error('已办结或已撤销任务不能撤销')
      const reason = (input?.reason ?? '').trim()
      if (!reason) throw Error('请填写撤销原因')
      const recipients = involvedRecipients(state, task)
      task.state = '已撤销'
      task.updatedAt = now
      task.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '撤销任务',
        reason
      })
      pushNotification(db, state, {
        at: now,
        type: '任务撤销',
        taskId: task.id,
        alertId: task.alertId,
        recipientIds: recipients,
        message: `任务「${task.title}」已撤销：${reason}`
      })
      return task
    },

    decideCancellation(
      taskId: string,
      requestId: string,
      input: DecideRequestInput,
      now = localTime()
    ): WorkflowTask {
      requirePlatformAdmin(actor, '处理撤销申请')
      const task = findTask(state, taskId)
      const request = task.requests.find((item) => item.id === requestId && item.type === '撤销')
      if (!request) throw Error('撤销申请不存在')
      if (request.status !== '待处理') throw Error('该撤销申请已处理')
      if (task.state === '已办结' || task.state === '已撤销')
        throw Error('已办结或已撤销任务无法处理撤销申请')
      if (!requestDecisions.includes(input?.decision as '批准' | '拒绝'))
        throw Error('请选择撤销处理结论')
      const reason = (input?.reason ?? '').trim()
      if (!reason) throw Error('请填写撤销处理原因')
      const decision = input.decision
      request.decision = {
        at: now,
        operator: operatorOf(actor),
        decision,
        reason
      }
      task.updatedAt = now
      if (decision === '批准') {
        request.status = '已批准'
        const recipients = involvedRecipients(state, task, [request.operator.id])
        task.state = '已撤销'
        task.history.push({
          id: `LS-${db.next++}`,
          at: now,
          operator: operatorOf(actor),
          action: '撤销任务',
          reason,
          requestId: request.id
        })
        pushNotification(db, state, {
          at: now,
          type: '任务撤销',
          taskId: task.id,
          alertId: task.alertId,
          recipientIds: recipients,
          message: `任务「${task.title}」已撤销：${reason}`
        })
      } else {
        request.status = '已拒绝'
        task.history.push({
          id: `LS-${db.next++}`,
          at: now,
          operator: operatorOf(actor),
          action: '拒绝撤销',
          reason,
          requestId: request.id
        })
        pushNotification(db, state, {
          at: now,
          type: '撤销拒绝',
          taskId: task.id,
          alertId: task.alertId,
          recipientIds: involvedRecipients(state, task, [request.operator.id]),
          message: `任务「${task.title}」撤销申请被拒绝：${reason}`
        })
      }
      return task
    },

    addFollowUp(taskId: string, input: FollowUpInput, now = localTime()): WorkflowTask {
      const task = findTask(state, taskId)
      if (task.state !== '已办结') throw Error('仅已办结任务可以追加跟进')
      requireTaskAccess(actor, task)
      const note = (input?.note ?? '').trim()
      if (!note) throw Error('请填写追加跟进内容')
      const followUp: TaskFollowUp = {
        id: `GJ-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        note
      }
      task.followUps.push(followUp)
      task.updatedAt = now
      task.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '追加跟进',
        note
      })
      return task
    },

    createRelatedTask(
      sourceTaskId: string,
      input: RelatedTaskInput,
      now = localTime()
    ): WorkflowTask {
      requirePlatformAdmin(actor, '创建关联任务')
      const source = findTask(state, sourceTaskId)
      if (source.state !== '已办结' && source.state !== '已撤销')
        throw Error('仅已办结或已撤销任务可以创建关联任务')
      const title = (input?.title ?? '').trim()
      const requirements = (input?.requirements ?? '').trim()
      const unit = (input?.unit ?? '').trim()
      const dueDate = (input?.dueDate ?? '').trim()
      const reason = (input?.reason ?? '').trim()
      if (!reason) throw Error('请填写创建关联任务的原因')
      if (!title) throw Error('请填写任务标题')
      if (!requirements) throw Error('请填写任务办理要求')
      if (!unit) throw Error('请选择分管单位')
      if (!validTime(dueDate)) throw Error('请填写有效的任务截止时间')
      findAlert(state, source.alertId)
      const task: WorkflowTask = {
        id: `RW-${db.next++}`,
        alertId: source.alertId,
        title,
        requirements,
        unit,
        dueDate,
        state: '待分派',
        assigneeId: null,
        responses: [],
        requests: [],
        followUps: [],
        relatedTaskId: source.id,
        history: [
          {
            id: `LS-${db.next++}`,
            at: now,
            operator: operatorOf(actor),
            action: '创建任务',
            alertId: source.alertId,
            relatedTaskId: source.id,
            reason
          }
        ],
        createdAt: now,
        updatedAt: now
      }
      state.tasks.push(task)
      source.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '创建关联任务',
        relatedTaskId: task.id,
        reason
      })
      source.updatedAt = now
      return task
    },

    submitResponse(taskId: string, input: SubmitResponseInput, now = localTime()): WorkflowTask {
      const task = findTask(state, taskId)
      if (actor.role !== 'responsible') throw Error('仅责任人可以提交任务反馈')
      if (task.assigneeId !== actor.id) throw Error('仅任务责任人可以提交反馈')
      if (task.state !== '办理中') throw Error('当前任务状态不可提交反馈，仅办理中的任务可以提交')
      const explanation = (input?.explanation ?? '').trim()
      if (!explanation) throw Error('请填写任务办理说明')
      if (!responseResults.includes(input?.result as TaskResponseResult))
        throw Error('请选择任务办理结果')
      const reason = (input?.reason ?? '').trim()
      if (input.result !== '已完成' && !reason) throw Error('无法完成或不适用必须填写原因')
      const response: TaskResponse = {
        id: `FK-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        explanation,
        result: input.result,
        ...(reason ? { reason } : {})
      }
      task.responses.push(response)
      task.state = '待审核'
      task.updatedAt = now
      task.history.push({
        id: `LS-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        action: '提交反馈',
        responseId: response.id,
        note: explanation,
        ...(reason ? { reason } : {})
      })
      const resubmission = task.responses.length > 1
      pushNotification(db, state, {
        at: now,
        type: resubmission ? '重新提交反馈' : '任务待审核',
        taskId: task.id,
        alertId: task.alertId,
        recipientIds: reviewRecipients(state, task),
        message: `任务「${task.title}」已提交反馈，等待审核`
      })
      return task
    },

    reviewTask(taskId: string, input: ReviewTaskInput, now = localTime()): WorkflowTask {
      const task = findTask(state, taskId)
      if (actor.role === 'unit_admin') {
        if (actor.unit !== task.unit) throw Error('仅本单位管理员可以审核任务反馈')
      } else if (actor.role === 'platform_admin') {
        if (unitAdmins(state, task.unit).length > 0) throw Error('仅本单位管理员可以审核任务反馈')
      } else {
        throw Error('仅分管单位管理员可以审核任务反馈')
      }
      if (task.state !== '待审核') throw Error('仅待审核的任务可以审核')
      const pending = [...task.responses].reverse().find((item) => !item.review)
      if (!pending) throw Error('没有待审核的任务反馈')
      if (!reviewDecisions.includes(input?.decision as '通过' | '退回'))
        throw Error('请选择审核结论')
      const comment = (input?.comment ?? '').trim()
      if (input.decision === '退回' && !comment) throw Error('退回反馈必须填写审核意见')
      pending.review = {
        at: now,
        operator: operatorOf(actor),
        decision: input.decision,
        comment
      }
      task.updatedAt = now
      if (input.decision === '退回') {
        task.state = '办理中'
        task.history.push({
          id: `LS-${db.next++}`,
          at: now,
          operator: operatorOf(actor),
          action: '审核退回',
          responseId: pending.id,
          comment
        })
        pushNotification(db, state, {
          at: now,
          type: '任务退回',
          taskId: task.id,
          alertId: task.alertId,
          recipientIds: taskRecipients(state, task),
          message: `任务「${task.title}」反馈被退回：${comment}`
        })
      } else {
        task.state = '已办结'
        task.history.push({
          id: `LS-${db.next++}`,
          at: now,
          operator: operatorOf(actor),
          action: '审核通过',
          responseId: pending.id,
          ...(comment ? { comment } : {})
        })
        pushNotification(db, state, {
          at: now,
          type: '任务办结',
          taskId: task.id,
          alertId: task.alertId,
          recipientIds: taskRecipients(state, task),
          message: `任务「${task.title}」审核通过并办结`
        })
      }
      return task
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
        mergedAlertIds: [],
        mergedIntoAlertId: null,
        mergeHistory: [],
        needsReevaluation: false,
        sourceChanges: [],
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
      if (alert.mergedIntoAlertId) throw Error('已合并的预警请对主预警进行评估')
      if (alert.identityStatus !== '待评估') throw Error('请先核实预警关联人员后再评估')
      if (alert.evaluations.length > 0 && !alert.needsReevaluation) throw Error('该预警已完成评估')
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
        alert.needsReevaluation = false
        alert.updatedAt = now
        return { alert, tasks: [] }
      }
      const rawTasks = input.tasks ?? []
      if (rawTasks.length === 0) throw Error('形成任务必须至少创建一项任务')
      const prepared = rawTasks.map(normalizeTaskInput)
      const tasks: WorkflowTask[] = prepared.map((item) =>
        makeTask(db, alert.id, item, operatorOf(actor), now)
      )
      state.tasks.push(...tasks)
      const record: EvaluationRecord = {
        outcome: input.outcome,
        explanation,
        operator: operatorOf(actor),
        at: now,
        taskIds: tasks.map((task) => task.id)
      }
      alert.evaluations.push(record)
      alert.needsReevaluation = false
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
    },

    mergeAlerts(mainAlertId: string, input: MergeAlertsInput, now = localTime()): WorkflowAlert {
      requirePlatformAdmin(actor, '合并预警')
      const main = findAlert(state, mainAlertId)
      const rawIds = Array.isArray(input?.mergedAlertIds) ? input.mergedAlertIds : []
      const ids = rawIds.map((id) => (id ?? '').trim())
      if (ids.length === 0) throw Error('请选择需要合并的预警')
      if (new Set(ids).size !== ids.length) throw Error('合并预警不能重复')
      if (ids.includes(main.id)) throw Error('主预警不能与自身合并')
      if (main.mergedIntoAlertId || (main.mergedAlertIds?.length ?? 0) > 0)
        throw Error('该预警已参与合并，不能重复合并')
      if (alertHasTasks(state, main.id)) throw Error('有关联任务的预警不可参与合并')
      const merged = ids.map((id) => findAlert(state, id))
      for (const alert of merged) {
        if (alert.mergedIntoAlertId || (alert.mergedAlertIds?.length ?? 0) > 0)
          throw Error('该预警已参与合并，不能重复合并')
        if (alertHasTasks(state, alert.id)) throw Error('有关联任务的预警不可参与合并')
      }
      const reason = (input?.reason ?? '').trim()
      const operator = operatorOf(actor)
      main.mergedAlertIds = ids.slice()
      for (const alert of merged) alert.mergedIntoAlertId = main.id
      main.needsReevaluation = true
      main.updatedAt = now
      const relation = {
        action: '合并预警' as const,
        mainAlertId: main.id,
        mergedAlertIds: ids.slice(),
        ...(reason ? { reason } : {})
      }
      const recordFor = (): AlertMergeRecord => ({
        id: `HB-${db.next++}`,
        at: now,
        operator,
        ...relation
      })
      const mainHistory = main.mergeHistory ?? (main.mergeHistory = [])
      mainHistory.push(recordFor())
      for (const alert of merged) {
        alert.updatedAt = now
        const history = alert.mergeHistory ?? (alert.mergeHistory = [])
        history.push(recordFor())
      }
      return main
    },

    reverseMerge(
      mainAlertId: string,
      input: ReverseMergeInput = {},
      now = localTime()
    ): WorkflowAlert {
      requirePlatformAdmin(actor, '撤销合并预警')
      const main = findAlert(state, mainAlertId)
      if (main.mergedIntoAlertId) throw Error('该预警不是主预警，无法撤销合并')
      const mergedIds = main.mergedAlertIds ?? []
      if (mergedIds.length === 0) throw Error('该预警没有可撤销的合并')
      const children = mergedIds.map((id) => findAlert(state, id))
      for (const child of children) {
        if (child.mergedIntoAlertId !== main.id) throw Error('预警合并关系不一致')
      }
      const operator = operatorOf(actor)
      const mainTasks = state.tasks.filter((task) => task.alertId === main.id)
      const rawAssignments = Array.isArray(input?.taskAssignments) ? input.taskAssignments : []
      const decisions = new Map<string, TaskOwnershipDecision>()
      for (const raw of rawAssignments) {
        const taskId = (raw?.taskId ?? '').trim()
        if (!taskId) throw Error('任务归属决定缺少任务')
        if (decisions.has(taskId)) throw Error('任务归属决定重复')
        const task = findTask(state, taskId)
        if (task.alertId !== main.id) throw Error('任务归属决定必须针对主预警的关联任务')
        const targetId = (raw?.alertId ?? '').trim()
        if (!targetId) throw Error('请指定任务归属预警')
        if (targetId !== main.id && !mergedIds.includes(targetId))
          throw Error('任务只能归属主预警或恢复的原预警')
        const reason = (raw?.reason ?? '').trim()
        if (targetId === main.id && !reason) throw Error('任务留在主预警必须填写原因')
        decisions.set(taskId, {
          taskId,
          alertId: targetId,
          ...(reason ? { reason } : {})
        })
      }
      for (const task of mainTasks) {
        if (!decisions.has(task.id)) throw Error('请逐项指定任务归属')
      }
      const assignments = mainTasks.map((task) => decisions.get(task.id)!)
      const reversalReason = (input?.reason ?? '').trim()
      const relation = {
        action: '撤销合并' as const,
        mainAlertId: main.id,
        mergedAlertIds: mergedIds.slice(),
        ...(reversalReason ? { reason: reversalReason } : {}),
        ...(assignments.length > 0 ? { taskAssignments: assignments } : {})
      }
      const recordFor = (): AlertMergeRecord => ({
        id: `HB-${db.next++}`,
        at: now,
        operator,
        ...relation,
        ...(relation.taskAssignments ? { taskAssignments: relation.taskAssignments.slice() } : {})
      })
      for (const task of mainTasks) {
        const decision = decisions.get(task.id)!
        const targetId = decision.alertId
        task.alertId = targetId
        task.updatedAt = now
        task.history.push({
          id: `LS-${db.next++}`,
          at: now,
          operator,
          action: '调整预警归属',
          fromAlertId: main.id,
          toAlertId: targetId,
          ...(decision.reason ? { reason: decision.reason } : {})
        })
        if (targetId !== main.id) {
          pushNotification(db, state, {
            at: now,
            type: '任务归属调整',
            taskId: task.id,
            alertId: targetId,
            recipientIds: taskRecipients(state, task),
            message: `任务「${task.title}」随撤销合并调整至原预警`
          })
        }
      }
      main.mergedAlertIds = []
      main.needsReevaluation = false
      main.updatedAt = now
      const mainHistory = main.mergeHistory ?? (main.mergeHistory = [])
      mainHistory.push(recordFor())
      for (const child of children) {
        child.mergedIntoAlertId = null
        child.updatedAt = now
        const history = child.mergeHistory ?? (child.mergeHistory = [])
        history.push(recordFor())
      }
      return main
    },

    reassessAlert(
      alertId: string,
      input: ReassessAlertInput,
      now = localTime()
    ): { alert: WorkflowAlert; tasks: WorkflowTask[] } {
      requirePlatformAdmin(actor, '重新评估预警')
      const alert = findAlert(state, alertId)
      if (alert.mergedIntoAlertId) throw Error('已合并的预警请对主预警进行评估')
      if (alert.identityStatus !== '待评估') throw Error('请先核实预警关联人员后再评估')
      if (alert.evaluations.length === 0) throw Error('该预警尚未评估')
      if (input?.outcome !== '无需形成任务' && input?.outcome !== '形成任务')
        throw Error('请选择评估结论')
      const explanation = (input.explanation ?? '').trim()
      if (input.outcome === '无需形成任务') {
        if (!explanation) throw Error('请填写无需形成任务的说明')
        const extraTasks = 'tasks' in input && Array.isArray(input.tasks) ? input.tasks : []
        if (extraTasks.length > 0) throw Error('无需形成任务不能创建任务')
        const associatedTasks = state.tasks.filter((task) => task.alertId === alert.id)
        const rawDecisions = Array.isArray(input.taskDecisions) ? input.taskDecisions : []
        const decisions = new Map<string, TaskCancellationDecision>()
        for (const raw of rawDecisions) {
          const taskId = (raw?.taskId ?? '').trim()
          if (!taskId) throw Error('任务撤销决定缺少任务')
          if (decisions.has(taskId)) throw Error('任务撤销决定重复')
          const task = findTask(state, taskId)
          if (task.alertId !== alert.id) throw Error('任务不属于该预警')
          if (task.state === '已撤销') throw Error('任务已撤销，无需重复决定')
          if (typeof raw.cancel !== 'boolean') throw Error('请逐项决定是否撤销任务')
          const reason = (raw.reason ?? '').trim()
          if (raw.cancel) {
            if (!reason) throw Error('撤销任务必须填写原因')
            if (task.state === '已办结') throw Error('已办结任务不可撤销')
          }
          decisions.set(taskId, {
            taskId,
            cancel: raw.cancel,
            ...(reason ? { reason } : {})
          })
        }
        for (const task of associatedTasks) {
          if (task.state === '已撤销') continue
          if (!decisions.has(task.id)) throw Error('请逐项决定是否撤销已有任务')
        }
        const operator = operatorOf(actor)
        for (const task of associatedTasks) {
          const decision = decisions.get(task.id)
          if (!decision || !decision.cancel) continue
          const reason = decision.reason!
          task.state = '已撤销'
          task.updatedAt = now
          task.history.push({
            id: `LS-${db.next++}`,
            at: now,
            operator,
            action: '撤销任务',
            reason
          })
          pushNotification(db, state, {
            at: now,
            type: '任务撤销',
            taskId: task.id,
            alertId: alert.id,
            recipientIds: taskRecipients(state, task),
            message: `任务「${task.title}」已撤销：${reason}`
          })
        }
        const record: EvaluationRecord = {
          outcome: input.outcome,
          explanation,
          operator,
          at: now,
          taskIds: []
        }
        alert.evaluations.push(record)
        alert.needsReevaluation = false
        alert.updatedAt = now
        return { alert, tasks: [] }
      }
      const rawTasks = input.tasks ?? []
      if (rawTasks.length === 0) throw Error('形成任务必须至少创建一项任务')
      const prepared = rawTasks.map(normalizeTaskInput)
      const tasks: WorkflowTask[] = prepared.map((item) =>
        makeTask(db, alert.id, item, operatorOf(actor), now)
      )
      state.tasks.push(...tasks)
      const record: EvaluationRecord = {
        outcome: input.outcome,
        explanation,
        operator: operatorOf(actor),
        at: now,
        taskIds: tasks.map((task) => task.id)
      }
      alert.evaluations.push(record)
      alert.needsReevaluation = false
      alert.updatedAt = now
      return { alert, tasks }
    },

    addTask(alertId: string, input: TaskInput, reason: string, now = localTime()): WorkflowTask {
      requirePlatformAdmin(actor, '补建任务')
      const alert = findAlert(state, alertId)
      if (alert.mergedIntoAlertId) throw Error('已合并的预警请对主预警补建任务')
      if (alert.identityStatus !== '待评估') throw Error('请先核实预警关联人员后再评估')
      if (alert.evaluations.length === 0) throw Error('请先完成预警评估后再补建任务')
      if (alert.needsReevaluation) throw Error('请先重新评估预警后再补建任务')
      const note = (reason ?? '').trim()
      if (!note) throw Error('补建任务必须填写原因')
      const item = normalizeTaskInput(input)
      const task = makeTask(db, alert.id, item, operatorOf(actor), now, { reason: note })
      state.tasks.push(task)
      alert.updatedAt = now
      return task
    },

    recordSourceChange(
      alertId: string,
      input: SourceChangeInput,
      now = localTime()
    ): WorkflowAlert {
      requirePlatformAdmin(actor, '记录来源数据变更')
      const alert = findAlert(state, alertId)
      if (!sourceChangeTypes.includes(input?.type as SourceChangeType))
        throw Error('请选择来源数据变更类型')
      const description = (input?.description ?? '').trim()
      if (!description) throw Error('请填写来源数据变更说明')
      const reason = (input?.reason ?? '').trim()
      const record: SourceChangeRecord = {
        id: `LY-${db.next++}`,
        at: now,
        operator: operatorOf(actor),
        type: input.type,
        description,
        ...(reason ? { reason } : {})
      }
      const changes = alert.sourceChanges ?? (alert.sourceChanges = [])
      changes.push(record)
      alert.updatedAt = now
      const type = input.type === '更正' ? '来源记录更正' : '来源记录撤回'
      pushNotification(db, state, {
        at: now,
        type,
        alertId: alert.id,
        recipientIds: platformAdmins(state).map((item) => item.id),
        message: `来源记录 ${alert.source.department}/${alert.source.recordId} ${
          input.type === '更正' ? '已更正' : '已撤回'
        }：${description}`
      })
      return alert
    },

    decideSourceChange(
      alertId: string,
      changeId: string,
      input: DecideSourceChangeInput,
      now = localTime()
    ): WorkflowAlert {
      requirePlatformAdmin(actor, '处理来源数据变更')
      const alert = findAlert(state, alertId)
      const change = (alert.sourceChanges ?? []).find((item) => item.id === changeId)
      if (!change) throw Error('来源数据变更记录不存在')
      if (change.decision) throw Error('该来源数据变更已处理')
      if (!sourceChangeDecisions.includes(input?.decision as SourceChangeDecision))
        throw Error('请选择来源数据变更处理决定')
      const note = (input?.note ?? '').trim()
      change.decision = {
        at: now,
        operator: operatorOf(actor),
        decision: input.decision,
        ...(note ? { note } : {})
      }
      alert.updatedAt = now
      return alert
    }
  }
}

function findAlert(state: WorkflowState, id: string) {
  const alert = state.alerts.find((item) => item.id === id)
  if (!alert) throw Error('预警不存在')
  return alert
}

function findTask(state: WorkflowState, id: string) {
  const task = state.tasks.find((item) => item.id === id)
  if (!task) throw Error('任务不存在')
  return task
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function resolveActor(state: WorkflowState, actor: Actor): Actor {
  if (!actor || !nonEmpty(actor.id)) throw Error('操作人身份无效')
  const member = staffMembers(state).find((item) => item.id === actor.id)
  if (!member) throw Error('操作人身份不存在于人员目录')
  if (
    member.role !== actor.role ||
    (member.unit ?? undefined) !== (actor.unit ?? undefined) ||
    member.name !== actor.name
  )
    throw Error('操作人身份与人员目录不一致')
  return actorFromStaff(member)
}

function taskAccessible(actor: Actor, task: WorkflowTask) {
  if (actor.role === 'platform_admin') return true
  if (task.state === '已办结' && isHistoricalHandler(actor, task)) return true
  if (actor.role === 'unit_admin' && actor.unit === task.unit) return true
  if (actor.role === 'responsible' && task.assigneeId === actor.id) return true
  return false
}

function requireTaskAccess(actor: Actor, task: WorkflowTask) {
  if (!taskAccessible(actor, task)) throw Error('无权查看该任务')
}

function isOverdue(task: WorkflowTask, nowMs = Date.now()) {
  if (task.state === '已办结' || task.state === '已撤销') return false
  return timeMs(task.dueDate) < nowMs
}

function staffName(state: WorkflowState, id: string | null | undefined) {
  if (!id) return null
  return staffMembers(state).find((item) => item.id === id)?.name ?? id
}

function taskSummary(state: WorkflowState, task: WorkflowTask): TaskSummary {
  return {
    id: task.id,
    title: task.title,
    requirements: task.requirements,
    unit: task.unit,
    dueDate: task.dueDate,
    state: task.state,
    assigneeId: task.assigneeId,
    assigneeName: staffName(state, task.assigneeId),
    ...(task.relatedTaskId ? { relatedTaskId: task.relatedTaskId } : {}),
    createdAt: task.createdAt,
    updatedAt: task.updatedAt
  }
}

function taskProgress(tasks: WorkflowTask[], nowMs = Date.now()): TaskProgress {
  return {
    total: tasks.length,
    pendingAssignment: tasks.filter((task) => task.state === '待分派').length,
    inProgress: tasks.filter((task) => task.state === '办理中').length,
    pendingReview: tasks.filter((task) => task.state === '待审核').length,
    completed: tasks.filter((task) => task.state === '已办结').length,
    canceled: tasks.filter((task) => task.state === '已撤销').length,
    overdue: tasks.filter((task) => isOverdue(task, nowMs)).length
  }
}

function personRow(db: Database, id: string | null) {
  if (!id) return undefined
  const row = db.rows.find((item) => item.id === id && item.kind === 'person')
  return row?.kind === 'person' ? row : undefined
}

function buildAlertView(db: Database, state: WorkflowState, alert: WorkflowAlert): AlertView {
  const person = personRow(db, alert.personId)
  return {
    ...clone(alert),
    personName: person?.name ?? null,
    personActive: person?.active ?? false,
    verificationHistory: clone(alert.verificationHistory),
    evaluations: clone(alert.evaluations),
    corrections: clone(alert.corrections),
    sourceChanges: clone(alert.sourceChanges ?? []),
    mergeHistory: clone(alert.mergeHistory ?? []),
    latestEvaluation: alert.evaluations.length
      ? clone(alert.evaluations[alert.evaluations.length - 1])
      : null,
    tasks: state.tasks
      .filter((task) => task.alertId === alert.id)
      .map((task) => taskSummary(state, task)),
    taskProgress: taskProgress(state.tasks.filter((task) => task.alertId === alert.id)),
    mergedAlerts: (alert.mergedAlertIds ?? []).flatMap((id) => {
      const child = state.alerts.find((item) => item.id === id)
      if (!child) return []
      return [
        {
          id: child.id,
          source: { ...child.source },
          category: child.category,
          level: child.level,
          identityStatus: child.identityStatus,
          mergedIntoAlertId: child.mergedIntoAlertId ?? null,
          needsReevaluation: Boolean(child.needsReevaluation)
        }
      ]
    }),
    mergedIntoMain: alert.mergedIntoAlertId
      ? (() => {
          const main = state.alerts.find((item) => item.id === alert.mergedIntoAlertId)
          return main
            ? {
                id: main.id,
                source: { ...main.source },
                category: main.category,
                level: main.level
              }
            : null
        })()
      : null
  }
}

function taskPermissions(state: WorkflowState, actor: Actor, task: WorkflowTask): TaskPermissions {
  const noUnitAdmin = unitAdmins(state, task.unit).length === 0
  const completedOrCanceled = task.state === '已办结' || task.state === '已撤销'
  const pendingExtension = task.requests.some(
    (item) => item.type === '延期' && item.status === '待处理'
  )
  const pendingCancellation = task.requests.some(
    (item) => item.type === '撤销' && item.status === '待处理'
  )
  const isPlatform = actor.role === 'platform_admin'
  const isOwnUnitAdmin = actor.role === 'unit_admin' && actor.unit === task.unit
  const isAssignee = actor.role === 'responsible' && task.assigneeId === actor.id
  return {
    canAssign: task.state === '待分派' && (isOwnUnitAdmin || (isPlatform && noUnitAdmin)),
    canAssignOnBehalf: isPlatform && noUnitAdmin && task.state === '待分派',
    canReassign: task.state === '办理中' && (isOwnUnitAdmin || (isPlatform && noUnitAdmin)),
    canChangeUnit:
      isPlatform && task.state !== '已办结' && task.state !== '已撤销' && task.state !== '待审核',
    canSubmitResponse: isAssignee && task.state === '办理中',
    canReview: task.state === '待审核' && (isOwnUnitAdmin || (isPlatform && noUnitAdmin)),
    canRequestExtension:
      !completedOrCanceled && !pendingExtension && (isAssignee || isOwnUnitAdmin),
    canRequestCancellation: !completedOrCanceled && !pendingCancellation && isOwnUnitAdmin,
    canCancel: isPlatform && !completedOrCanceled,
    canDecideExtension:
      isPlatform &&
      !completedOrCanceled &&
      task.requests.some((item) => item.type === '延期' && item.status === '待处理'),
    canDecideCancellation:
      isPlatform &&
      !completedOrCanceled &&
      task.requests.some((item) => item.type === '撤销' && item.status === '待处理'),
    canAddFollowUp: task.state === '已办结',
    canCreateRelatedTask: isPlatform && completedOrCanceled,
    canViewAlert: isPlatform
  }
}

function buildTaskView(
  db: Database,
  state: WorkflowState,
  actor: Actor,
  task: WorkflowTask
): TaskView {
  const alert = state.alerts.find((item) => item.id === task.alertId)
  const related = task.relatedTaskId
    ? state.tasks.find((item) => item.id === task.relatedTaskId)
    : undefined
  const view: TaskView = {
    id: task.id,
    title: task.title,
    requirements: task.requirements,
    unit: task.unit,
    dueDate: task.dueDate,
    state: task.state,
    assigneeId: task.assigneeId,
    assigneeName: staffName(state, task.assigneeId),
    responses: clone(task.responses),
    requests: clone(task.requests),
    followUps: clone(task.followUps),
    ...(related && taskAccessible(actor, related) ? { relatedTaskId: related.id } : {}),
    relatedTask: related && taskAccessible(actor, related) ? taskSummary(state, related) : null,
    history: task.history.map((record) => {
      const view: TaskHistoryView = {
        ...clone(record),
        ...(record.fromAssigneeId
          ? { fromAssigneeName: staffName(state, record.fromAssigneeId) ?? undefined }
          : {}),
        ...(record.toAssigneeId
          ? { toAssigneeName: staffName(state, record.toAssigneeId) ?? undefined }
          : {})
      }
      if (actor.role !== 'platform_admin') {
        delete view.alertId
        delete view.fromAlertId
        delete view.toAlertId
        if (view.relatedTaskId) {
          const relatedRecord = state.tasks.find((item) => item.id === view.relatedTaskId)
          if (!relatedRecord || !taskAccessible(actor, relatedRecord)) {
            delete view.relatedTaskId
          }
        }
      }
      return view
    }),
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    ...(actor.role === 'platform_admin'
      ? {
          alertId: task.alertId,
          alert: alert
            ? {
                id: alert.id,
                source: { ...alert.source },
                category: alert.category,
                level: alert.level,
                time: alert.time,
                place: alert.place,
                personId: alert.personId,
                personName: personRow(db, alert.personId)?.name ?? null,
                identityStatus: alert.identityStatus,
                latestEvaluation: alert.evaluations.length
                  ? clone(alert.evaluations[alert.evaluations.length - 1])
                  : null,
                needsReevaluation: Boolean(alert.needsReevaluation),
                mergedIntoAlertId: alert.mergedIntoAlertId ?? null
              }
            : null
        }
      : { alert: null }),
    permissions: taskPermissions(state, actor, task)
  }
  return view
}

function isHistoricalHandler(actor: Actor, task: WorkflowTask) {
  if (actor.role === 'unit_admin')
    return task.history.some(
      (record) =>
        record.operator.id === actor.id ||
        record.fromUnit === actor.unit ||
        record.toUnit === actor.unit
    )
  if (actor.role === 'responsible')
    return task.history.some(
      (record) =>
        record.operator.id === actor.id ||
        record.fromAssigneeId === actor.id ||
        record.toAssigneeId === actor.id
    )
  return false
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
  const staffIds = new Set<string>()
  const staffById = new Map<string, any>()

  if (state.staff !== undefined) {
    if (!Array.isArray(state.staff)) throw Error('业务人员数据格式错误')
    for (const member of state.staff) {
      if (!isRecord(member)) throw Error('业务人员记录格式错误')
      if (!nonEmpty(member.id) || staffIds.has(member.id)) throw Error('业务人员编号格式错误')
      if (!nonEmpty(member.name)) throw Error('业务人员姓名格式错误')
      if (!roles.includes(member.role)) throw Error('业务人员角色格式错误')
      if (member.unit !== undefined && typeof member.unit !== 'string')
        throw Error('业务人员单位格式错误')
      if (member.role !== 'platform_admin' && !nonEmpty(member.unit))
        throw Error('业务人员缺少所属单位')
      staffIds.add(member.id)
      staffById.set(member.id, member)
    }
  }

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
    if ('assigneeId' in task) {
      if (task.assigneeId !== null && !nonEmpty(task.assigneeId)) throw Error('任务办理人格式错误')
      if (task.assigneeId !== null) {
        if (state.staff !== undefined) {
          const member = staffById.get(task.assigneeId)
          if (!member) throw Error('任务办理人不存在')
          if (member.role !== 'responsible' || member.unit !== task.unit)
            throw Error('任务办理人不是本单位责任人')
        }
      }
      if (task.state === '待分派' && task.assigneeId !== null)
        throw Error('待分派任务不应指定办理人')
      if (task.state !== '待分派' && task.state !== '已撤销' && !task.assigneeId)
        throw Error('进行中的任务缺少办理人')
    }
    const responseIds = new Set<string>()
    if ('responses' in task) {
      if (!Array.isArray(task.responses)) throw Error('任务反馈格式错误')
      for (const response of task.responses) {
        if (!isRecord(response)) throw Error('任务反馈格式错误')
        if (!nonEmpty(response.id) || responseIds.has(response.id))
          throw Error('任务反馈编号格式错误')
        responseIds.add(response.id)
        if (!nonEmpty(response.at) || !validTime(response.at)) throw Error('任务反馈时间格式错误')
        if (!validOperator(response.operator)) throw Error('任务反馈操作人格式错误')
        if (!nonEmpty(response.explanation)) throw Error('任务反馈缺少办理说明')
        if (!responseResults.includes(response.result)) throw Error('任务反馈结果格式错误')
        if (response.result !== '已完成' && !nonEmpty(response.reason))
          throw Error('无法完成或不适用反馈缺少原因')
        if (response.review !== undefined) {
          if (!isRecord(response.review)) throw Error('任务审核记录格式错误')
          if (!nonEmpty(response.review.at) || !validTime(response.review.at))
            throw Error('任务审核时间格式错误')
          if (!validOperator(response.review.operator)) throw Error('任务审核操作人格式错误')
          if (!reviewDecisions.includes(response.review.decision))
            throw Error('任务审核结论格式错误')
          if (response.review.decision === '退回' && !nonEmpty(response.review.comment))
            throw Error('审核退回缺少审核意见')
        }
      }
      if (task.state === '待审核') {
        const last = task.responses.at(-1)
        if (!last || last.review) throw Error('待审核任务缺少待审核反馈')
      }
      if (task.state === '已办结') {
        const last = task.responses.at(-1)
        if (!last || last.review?.decision !== '通过') throw Error('已办结任务反馈状态格式错误')
      }
      if (task.state === '办理中') {
        const last = task.responses.at(-1)
        if (last && !last.review) throw Error('办理中任务不应存在未审核反馈')
      }
    }
    if ('followUps' in task) {
      if (!Array.isArray(task.followUps)) throw Error('任务追加跟进格式错误')
      const followUpIds = new Set<string>()
      for (const followUp of task.followUps) {
        if (!isRecord(followUp)) throw Error('任务追加跟进格式错误')
        if (!nonEmpty(followUp.id) || followUpIds.has(followUp.id))
          throw Error('任务追加跟进编号格式错误')
        followUpIds.add(followUp.id)
        if (!nonEmpty(followUp.at) || !validTime(followUp.at))
          throw Error('任务追加跟进时间格式错误')
        if (!validOperator(followUp.operator)) throw Error('任务追加跟进操作人格式错误')
        if (!nonEmpty(followUp.note)) throw Error('任务追加跟进缺少内容')
      }
      if (task.followUps.length > 0 && task.state !== '已办结')
        throw Error('仅已办结任务可以存在追加跟进')
    }
    if (task.relatedTaskId !== undefined) {
      if (!nonEmpty(task.relatedTaskId) || task.relatedTaskId === task.id)
        throw Error('关联任务编号格式错误')
    }
    const requestIds = new Set<string>()
    if ('requests' in task) {
      if (!Array.isArray(task.requests)) throw Error('任务变更申请格式错误')
      const pendingTypes = new Set<string>()
      for (const request of task.requests) {
        if (!isRecord(request)) throw Error('任务变更申请格式错误')
        if (!nonEmpty(request.id) || requestIds.has(request.id))
          throw Error('任务变更申请编号格式错误')
        requestIds.add(request.id)
        if (!requestTypes.includes(request.type)) throw Error('任务变更申请类型格式错误')
        if (!nonEmpty(request.at) || !validTime(request.at)) throw Error('任务变更申请时间格式错误')
        if (!validOperator(request.operator)) throw Error('任务变更申请操作人格式错误')
        if (!nonEmpty(request.reason)) throw Error('任务变更申请缺少原因')
        if (!requestStatuses.includes(request.status)) throw Error('任务变更申请状态格式错误')
        if (request.type === '延期') {
          if (!nonEmpty(request.proposedDueDate) || !validTime(request.proposedDueDate))
            throw Error('延期申请缺少有效截止时间')
        }
        if (request.status === '待处理') {
          if (request.decision !== undefined) throw Error('待处理申请不应存在处理结论')
          if (pendingTypes.has(request.type)) throw Error('存在重复的待处理申请')
          pendingTypes.add(request.type)
        } else {
          const decision = request.decision
          if (!isRecord(decision)) throw Error('任务变更申请缺少处理结论')
          if (!nonEmpty(decision.at) || !validTime(decision.at))
            throw Error('任务变更申请处理时间格式错误')
          if (!validOperator(decision.operator)) throw Error('任务变更申请处理人格式错误')
          if (!requestDecisions.includes(decision.decision))
            throw Error('任务变更申请处理结论格式错误')
          if (!nonEmpty(decision.reason)) throw Error('任务变更申请处理缺少原因')
        }
      }
    }
    if ('history' in task) {
      if (!Array.isArray(task.history)) throw Error('任务办理记录格式错误')
      const historyIds = new Set<string>()
      for (const record of task.history) {
        if (!isRecord(record)) throw Error('任务办理记录格式错误')
        if (!nonEmpty(record.id) || historyIds.has(record.id))
          throw Error('任务办理记录编号格式错误')
        historyIds.add(record.id)
        if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('任务办理记录时间格式错误')
        if (!validOperator(record.operator)) throw Error('任务办理记录操作人格式错误')
        if (!taskHistoryActions.includes(record.action)) throw Error('任务办理动作格式错误')
        if (
          (record.action === '指派责任人' || record.action === '改派责任人') &&
          !nonEmpty(record.toAssigneeId)
        )
          throw Error('指派记录缺少责任人')
        if (record.action === '改派责任人') {
          if (!nonEmpty(record.fromAssigneeId)) throw Error('改派记录缺少原责任人')
          if (!nonEmpty(record.reason)) throw Error('改派记录缺少原因')
        }
        if (record.action === '调整归属单位') {
          if (!nonEmpty(record.fromUnit) || !nonEmpty(record.toUnit))
            throw Error('归属调整记录缺少单位')
          if (!nonEmpty(record.reason)) throw Error('归属调整记录缺少原因')
        }
        if (record.onBehalf === true && !nonEmpty(record.reason)) throw Error('代为指派缺少原因')
        if (record.action === '撤销任务' && !nonEmpty(record.reason))
          throw Error('撤销任务缺少原因')
        if (record.action === '调整预警归属') {
          if (!nonEmpty(record.fromAlertId) || !nonEmpty(record.toAlertId))
            throw Error('调整预警归属记录缺少预警')
          if (record.fromAlertId === record.toAlertId && !nonEmpty(record.reason))
            throw Error('留在主预警缺少原因')
          if (
            Array.isArray(state.alerts) &&
            !state.alerts.some((item: any) => isRecord(item) && item.id === record.fromAlertId)
          )
            throw Error('任务归属调整的原预警不存在')
          if (
            Array.isArray(state.alerts) &&
            !state.alerts.some((item: any) => isRecord(item) && item.id === record.toAlertId)
          )
            throw Error('任务归属调整的目标预警不存在')
        }
        if (
          ['提交反馈', '审核通过', '审核退回'].includes(record.action) &&
          !nonEmpty(record.responseId)
        )
          throw Error('任务办理记录缺少反馈编号')
        if (record.responseId !== undefined && !responseIds.has(record.responseId))
          throw Error('任务办理记录关联的反馈不存在')
        if (record.requestId !== undefined && !requestIds.has(record.requestId))
          throw Error('任务办理记录关联的申请不存在')
        if (['申请延期', '批准延期', '拒绝延期'].includes(record.action)) {
          if (!nonEmpty(record.reason)) throw Error('延期办理记录缺少原因')
          if (!nonEmpty(record.requestId)) throw Error('延期办理记录缺少申请编号')
          if (record.action === '批准延期') {
            if (
              !nonEmpty(record.beforeDueDate) ||
              !validTime(record.beforeDueDate) ||
              !nonEmpty(record.afterDueDate) ||
              !validTime(record.afterDueDate)
            )
              throw Error('延期办理记录缺少截止时间')
            if (timeMs(record.afterDueDate) <= timeMs(record.beforeDueDate))
              throw Error('延期办理记录截止时间未延长')
          }
        }
        if (['申请撤销', '撤销任务', '拒绝撤销'].includes(record.action)) {
          if (!nonEmpty(record.reason)) throw Error('撤销办理记录缺少原因')
          if (['申请撤销', '拒绝撤销'].includes(record.action) && !nonEmpty(record.requestId))
            throw Error('撤销办理记录缺少申请编号')
        }
        if (record.action === '追加跟进' && !nonEmpty(record.note))
          throw Error('追加跟进记录缺少内容')
        if (record.action === '创建关联任务') {
          if (!nonEmpty(record.relatedTaskId)) throw Error('关联任务记录缺少关联任务')
          if (!nonEmpty(record.reason)) throw Error('关联任务记录缺少原因')
        }
        if (record.relatedTaskId !== undefined && !nonEmpty(record.relatedTaskId))
          throw Error('任务办理记录关联任务格式错误')
      }
    }
  }

  for (const task of state.tasks) {
    if (task.relatedTaskId !== undefined && !taskMap.has(task.relatedTaskId))
      throw Error('关联任务不存在')
    if (Array.isArray(task.history)) {
      for (const record of task.history) {
        if (
          isRecord(record) &&
          record.relatedTaskId !== undefined &&
          !taskMap.has(record.relatedTaskId)
        )
          throw Error('关联任务不存在')
      }
    }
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
        if (!task) throw Error('评估关联的任务不存在')
        if (task.alertId !== alert.id) {
          const moved =
            Array.isArray(task.history) &&
            task.history.some(
              (item: any) =>
                item.action === '调整预警归属' &&
                item.fromAlertId === alert.id &&
                item.toAlertId === task.alertId
            )
          if (!moved) throw Error('评估关联的任务不存在')
        }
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
    if (alert.mergedAlertIds !== undefined) {
      if (!Array.isArray(alert.mergedAlertIds)) throw Error('预警合并关系格式错误')
      const seen = new Set<string>()
      for (const id of alert.mergedAlertIds) {
        if (!nonEmpty(id) || seen.has(id)) throw Error('预警合并关系格式错误')
        seen.add(id)
      }
    }
    if (alert.mergedIntoAlertId !== undefined) {
      if (alert.mergedIntoAlertId !== null && !nonEmpty(alert.mergedIntoAlertId))
        throw Error('预警合并关系格式错误')
    }
    if (alert.needsReevaluation !== undefined && typeof alert.needsReevaluation !== 'boolean')
      throw Error('预警重新评估标记格式错误')
    if (alert.mergeHistory !== undefined) {
      if (!Array.isArray(alert.mergeHistory)) throw Error('预警合并历史格式错误')
      const historyIds = new Set<string>()
      for (const record of alert.mergeHistory) {
        if (!isRecord(record)) throw Error('预警合并历史格式错误')
        if (!nonEmpty(record.id) || historyIds.has(record.id))
          throw Error('预警合并历史编号格式错误')
        historyIds.add(record.id)
        if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('合并时间格式错误')
        if (!validOperator(record.operator)) throw Error('合并操作人格式错误')
        if (!mergeActions.includes(record.action)) throw Error('合并动作格式错误')
        if (!nonEmpty(record.mainAlertId)) throw Error('合并关系缺少主预警')
        if (!Array.isArray(record.mergedAlertIds) || record.mergedAlertIds.length === 0)
          throw Error('合并关系缺少被合并预警')
        for (const id of record.mergedAlertIds) {
          if (!nonEmpty(id)) throw Error('合并关系格式错误')
        }
        if (record.reason !== undefined && typeof record.reason !== 'string')
          throw Error('合并原因格式错误')
        if (record.taskAssignments !== undefined) {
          if (!Array.isArray(record.taskAssignments)) throw Error('合并任务归属格式错误')
          const assignedTasks = new Set<string>()
          for (const decision of record.taskAssignments) {
            if (!isRecord(decision)) throw Error('合并任务归属格式错误')
            if (!nonEmpty(decision.taskId) || assignedTasks.has(decision.taskId))
              throw Error('合并任务归属格式错误')
            assignedTasks.add(decision.taskId)
            if (!taskMap.has(decision.taskId)) throw Error('合并历史关联的任务不存在')
            if (
              !nonEmpty(decision.alertId) ||
              (decision.alertId !== record.mainAlertId &&
                !record.mergedAlertIds.includes(decision.alertId))
            )
              throw Error('合并任务归属格式错误')
            if (decision.reason !== undefined && typeof decision.reason !== 'string')
              throw Error('合并任务归属原因格式错误')
            if (decision.alertId === record.mainAlertId && !nonEmpty(decision.reason))
              throw Error('留在主预警的任务缺少原因')
          }
        }
      }
    }
    if (alert.sourceChanges !== undefined) {
      if (!Array.isArray(alert.sourceChanges)) throw Error('来源数据变更历史格式错误')
      const changeIds = new Set<string>()
      for (const record of alert.sourceChanges) {
        if (!isRecord(record)) throw Error('来源数据变更历史格式错误')
        if (!nonEmpty(record.id) || changeIds.has(record.id))
          throw Error('来源数据变更编号格式错误')
        changeIds.add(record.id)
        if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('来源数据变更时间格式错误')
        if (!validOperator(record.operator)) throw Error('来源数据变更操作人格式错误')
        if (!sourceChangeTypes.includes(record.type)) throw Error('来源数据变更类型格式错误')
        if (!nonEmpty(record.description)) throw Error('来源数据变更缺少说明')
        if (record.reason !== undefined && typeof record.reason !== 'string')
          throw Error('来源数据变更原因格式错误')
        if (record.decision !== undefined) {
          const decision = record.decision
          if (!isRecord(decision)) throw Error('来源数据变更处理决定格式错误')
          if (!nonEmpty(decision.at) || !validTime(decision.at))
            throw Error('来源数据变更处理时间格式错误')
          if (!validOperator(decision.operator)) throw Error('来源数据变更处理人格式错误')
          if (!sourceChangeDecisions.includes(decision.decision))
            throw Error('来源数据变更处理决定格式错误')
          if (decision.note !== undefined && !nonEmpty(decision.note))
            throw Error('来源数据变更处理说明格式错误')
        }
      }
    }
    if (!nonEmpty(alert.createdAt) || !nonEmpty(alert.updatedAt)) throw Error('预警时间格式错误')
    if (alert.identityStatus === '待评估') {
      if (!nonEmpty(alert.personId)) throw Error('待评估预警缺少关联人员')
    } else {
      if (alert.personId !== null) throw Error('未核实预警不应关联人员')
      if (alert.evaluations.length > 0) throw Error('未核实预警不应存在评估记录')
    }
  }

  const alertMap = new Map<string, any>()
  for (const alert of state.alerts) alertMap.set(alert.id, alert)

  for (const alert of state.alerts) {
    const mergedIds: string[] = Array.isArray(alert.mergedAlertIds) ? alert.mergedAlertIds : []
    const parentId = alert.mergedIntoAlertId ?? null
    if (parentId && mergedIds.length > 0) throw Error('预警合并关系格式错误')
    for (const id of mergedIds) {
      if (!alertIds.has(id)) throw Error('合并的预警不存在')
      const child = alertMap.get(id)
      if (child.mergedIntoAlertId !== alert.id) throw Error('预警合并关系不一致')
    }
    if (parentId) {
      if (!alertIds.has(parentId)) throw Error('合并的主预警不存在')
      const parent = alertMap.get(parentId)
      if (!Array.isArray(parent.mergedAlertIds) || !parent.mergedAlertIds.includes(alert.id))
        throw Error('预警合并关系不一致')
    }
    if (Array.isArray(alert.mergeHistory)) {
      for (const record of alert.mergeHistory) {
        if (!alertIds.has(record.mainAlertId)) throw Error('合并历史关联的主预警不存在')
        for (const id of record.mergedAlertIds) {
          if (!alertIds.has(id)) throw Error('合并历史关联的预警不存在')
        }
        if (record.mergedAlertIds.includes(record.mainAlertId)) throw Error('合并关系格式错误')
        if (alert.id !== record.mainAlertId && !record.mergedAlertIds.includes(alert.id))
          throw Error('合并历史与预警关系不一致')
      }
    }
  }

  for (const task of state.tasks) {
    if (!alertIds.has(task.alertId)) throw Error('任务关联的预警不存在')
    if (alertMap.get(task.alertId).mergedIntoAlertId) throw Error('已合并的预警不能关联任务')
    if (Array.isArray(task.history)) {
      for (const record of task.history) {
        if (record.action !== '调整预警归属') continue
        if (!alertIds.has(record.fromAlertId)) throw Error('任务归属调整的原预警不存在')
        if (!alertIds.has(record.toAlertId)) throw Error('任务归属调整的目标预警不存在')
      }
    }
  }

  if (state.notifications !== undefined) {
    if (!Array.isArray(state.notifications)) throw Error('通知数据格式错误')
    const notificationIds = new Set<string>()
    for (const record of state.notifications) {
      if (!isRecord(record)) throw Error('通知记录格式错误')
      if (!nonEmpty(record.id) || notificationIds.has(record.id)) throw Error('通知编号格式错误')
      notificationIds.add(record.id)
      if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('通知时间格式错误')
      if (!notificationTypes.includes(record.type)) throw Error('通知类型格式错误')
      if (!Array.isArray(record.recipientIds) || record.recipientIds.length === 0)
        throw Error('通知缺少接收人')
      for (const recipientId of record.recipientIds) {
        if (!nonEmpty(recipientId)) throw Error('通知接收人格式错误')
        if (state.staff !== undefined && !staffIds.has(recipientId)) throw Error('通知接收人不存在')
      }
      if (!nonEmpty(record.message)) throw Error('通知内容格式错误')
      if (record.taskId !== undefined && !taskMap.has(record.taskId))
        throw Error('通知关联的任务不存在')
      if (record.alertId !== undefined && !alertIds.has(record.alertId))
        throw Error('通知关联的预警不存在')
      if (record.dueDate !== undefined) {
        if (!nonEmpty(record.dueDate) || !validTime(record.dueDate))
          throw Error('通知关联的截止时间格式错误')
      }
      if (record.channel !== undefined && !nonEmpty(record.channel)) throw Error('通知渠道格式错误')
    }
  }
}
