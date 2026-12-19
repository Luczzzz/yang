import axios from 'axios'
import type { Entry } from '../business/model'
import { emptyScreenData } from '../business/screen-data'
import type {
  ScreenDataState,
  ScreenImportBatch
} from '../business/screen-data'
import type {
  QuestionnaireImportPreview,
  QuestionnaireImportRow,
  QuestionnaireQuestion,
  QuestionnaireState
} from '../business/questionnaire'
import { emptyQuestionnaire } from '../business/questionnaire'
import { roles } from '../business/workflow-shared'
import type {
  Actor,
  AlertView,
  AssignTaskInput,
  CancelTaskInput,
  ChangeTaskUnitInput,
  CorrectRiskInput,
  DecideRequestInput,
  DecideSourceChangeInput,
  EvaluateAlertInput,
  FollowUpInput,
  MergeAlertsInput,
  NotificationView,
  ReassignTaskInput,
  ReassessAlertInput,
  RegisterAlertInput,
  RelatedTaskInput,
  ReminderConfig,
  RequestCancellationInput,
  RequestExtensionInput,
  ReverseMergeInput,
  ReviewTaskInput,
  SourceChangeInput,
  StaffMember,
  SubmitResponseInput,
  TaskInput,
  TaskView
} from '../business/workflow'

export type Revision = number | string

export type BusinessBootstrap = {
  actor: Actor
  data: Entry[]
  alerts: AlertView[]
  tasks: TaskView[]
  notifications: NotificationView[]
  staff: StaffMember[]
  questionnaires: QuestionnaireState
  screenData: ScreenDataState
  revision: Revision
}

/**
 * 共享 API 命令参数表。
 * 所有写操作都通过具名命令 + 结构化参数发送，操作人身份、时间和权限由服务端判定。
 */
export type BusinessCommandMap = {
  registerAlert: { input: RegisterAlertInput }
  verifyIdentity: { alertId: string; personId: string }
  markIdentityUnconfirmed: { alertId: string; reason: string }
  reopenIdentityVerification: { alertId: string }
  evaluateAlert: { alertId: string; input: EvaluateAlertInput }
  reassessAlert: { alertId: string; input: ReassessAlertInput }
  addTask: { alertId: string; input: TaskInput; reason: string }
  correctAlertRisk: { alertId: string; input: CorrectRiskInput }
  mergeAlerts: { mainAlertId: string; input: MergeAlertsInput }
  reverseMerge: { mainAlertId: string; input: ReverseMergeInput }
  recordSourceChange: { alertId: string; input: SourceChangeInput }
  decideSourceChange: { alertId: string; changeId: string; input: DecideSourceChangeInput }
  assignTask: { taskId: string; input: AssignTaskInput }
  reassignTask: { taskId: string; input: ReassignTaskInput }
  changeTaskUnit: { taskId: string; input: ChangeTaskUnitInput }
  submitResponse: { taskId: string; input: SubmitResponseInput }
  reviewTask: { taskId: string; input: ReviewTaskInput }
  requestExtension: { taskId: string; input: RequestExtensionInput }
  decideExtension: { taskId: string; requestId: string; input: DecideRequestInput }
  requestCancellation: { taskId: string; input: RequestCancellationInput }
  cancelTask: { taskId: string; input: CancelTaskInput }
  decideCancellation: { taskId: string; requestId: string; input: DecideRequestInput }
  addFollowUp: { taskId: string; input: FollowUpInput }
  createRelatedTask: { sourceTaskId: string; input: RelatedTaskInput }
  runDueReminders: { config: ReminderConfig }
  saveRecord: { input: Entry }
  toggleOrDelete: { id: string }
  registerQuestionnaireVersion: {
    input: { name: string; questions: QuestionnaireQuestion[]; fileName?: string }
  }
  createQuestionnaireRound: { input: { name: string; versionId: string } }
  adjustQuestionnaireRoundRoster: {
    roundId: string
    input: { addPersonIds?: string[]; removePersonIds?: string[]; reason: string }
  }
  importQuestionnaireResponses: {
    input: { roundId: string; fileName?: string; rows: QuestionnaireImportRow[] }
  }
  voidQuestionnaireResponse: { responseId: string; input: { reason: string } }
  saveScreenData: {
    input: { rows: { key: string; value: number }[] }
  }
  importScreenData: {
    input: { rows: { key: string; value: number }[]; fileName: string }
  }
  resetDemoData: { confirm: true }
}

export type BusinessCommandName = keyof BusinessCommandMap

export class ApiError extends Error {
  readonly status: number
  readonly payload?: unknown

  constructor(message: string, status: number, payload?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

const env = import.meta.env ?? {}
const client = axios.create({
  baseURL: (env.VITE_API_URL as string | undefined) ?? '',
  // 同源 Cookie 会话
  withCredentials: true,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest'
  }
})

let csrfToken = ''

export function setCsrfToken(token: string | null) {
  csrfToken = token ?? ''
}

function cookieValue(name: string): string {
  if (typeof document === 'undefined') return ''
  for (const part of document.cookie.split(';')) {
    const index = part.indexOf('=')
    if (index <= 0) continue
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim())
      } catch {
        return part.slice(index + 1).trim()
      }
    }
  }
  return ''
}

client.interceptors.request.use((config) => {
  const method = (config.method ?? 'get').toLowerCase()
  if (['post', 'put', 'patch', 'delete'].includes(method)) {
    const token = csrfToken || cookieValue('ym_csrf')
    if (token) config.headers.set('X-CSRF-Token', token)
  }
  return config
})

function messageOf(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback
  const record = body as Record<string, unknown>
  if (record.error && typeof record.error === 'object') {
    const nested = messageOf(record.error, '')
    if (nested) return nested
  }
  for (const key of ['message', 'msg', 'error', 'detail']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return fallback
}

function extractPayload<T>(body: unknown): T {
  if (body && typeof body === 'object') {
    const record = body as Record<string, any>
    if (record.success === false) {
      throw new ApiError(messageOf(body, '请求失败'), Number(record.code) || 400, body)
    }
    if (typeof record.code === 'number' && record.code !== 200 && record.code !== 201) {
      throw new ApiError(messageOf(body, '请求失败'), record.code, body)
    }
    // 兼容 { code, msg, data } 包装；bootstrap 顶层自带 data 数组与 actor/revision
    if (
      'code' in record &&
      'data' in record &&
      !('actor' in record) &&
      !('revision' in record)
    ) {
      return record.data as T
    }
  }
  return body as T
}

function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0
    const body = error.response?.data
    const fallback =
      status === 401
        ? '账号或密码错误，或登录状态已失效'
        : status === 403
          ? '当前账号无权执行此操作'
          : status === 409
            ? '数据已被其他用户更新，请刷新后重试'
            : status === 429
              ? '操作过于频繁，请稍后再试'
              : status === 0
                ? '网络异常，请检查连接后重试'
                : '请求失败，请稍后重试'
    return new ApiError(messageOf(body, fallback), status, body)
  }
  return new ApiError(error instanceof Error ? error.message : '网络异常，请稍后重试', 0)
}

async function request<T>(config: Parameters<typeof client.request>[0]): Promise<T> {
  try {
    const response = await client.request(config)
    return extractPayload<T>(response.data)
  } catch (error) {
    throw normalizeError(error)
  }
}

function asActor(value: unknown): Actor | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, any>
  if (record.actor) return asActor(record.actor)
  if (typeof record.user === 'object' && record.user) return asActor(record.user)
  if (
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    typeof record.role === 'string' &&
    (roles as readonly string[]).includes(record.role)
  ) {
    const role = record.role as Actor['role']
    return record.unit
      ? {
          id: record.id,
          name: record.name,
          role,
          unit: String(record.unit)
        }
      : { id: record.id, name: record.name, role }
  }
  return null
}

function captureCsrf(value: unknown) {
  if (!value || typeof value !== 'object') return
  const token = (value as Record<string, unknown>).csrfToken
  if (typeof token === 'string' && token) setCsrfToken(token)
}

export async function loginApi(username: string, password: string): Promise<Actor | null> {
  const result = await request<unknown>({
    url: '/api/auth/login',
    method: 'POST',
    data: { username, password }
  })
  captureCsrf(result)
  return asActor(result)
}

function isCsrfError(error: unknown): error is ApiError {
  if (!(error instanceof ApiError) || error.status !== 403) return false
  const payload = error.payload as Record<string, unknown> | undefined
  return payload?.error === 'csrf_failed' || error.message.includes('CSRF')
}

async function refreshCsrfToken() {
  try {
    await fetchMeApi()
  } catch {
    // 会话可能已失效，交给后续请求与登录流程处理
  }
}

async function requestWithCsrfRetry<T>(
  config: Parameters<typeof client.request>[0]
): Promise<T> {
  try {
    return await request<T>(config)
  } catch (error) {
    if (!isCsrfError(error)) throw error
    await refreshCsrfToken()
    return request<T>(config)
  }
}

export async function logoutApi(): Promise<void> {
  try {
    await requestWithCsrfRetry<unknown>({
      url: '/api/auth/logout',
      method: 'POST'
    })
  } finally {
    setCsrfToken(null)
  }
}

export async function fetchMeApi(): Promise<Actor | null> {
  const result = await request<unknown>({
    url: '/api/auth/me',
    method: 'GET'
  })
  captureCsrf(result)
  return asActor(result)
}

export function normalizeBootstrap(raw: unknown): BusinessBootstrap {
  if (!raw || typeof raw !== 'object') {
    throw new ApiError('服务端返回的业务数据格式不正确', 500)
  }
  const record = raw as Record<string, any>
  const actor = asActor(record.actor)
  if (!actor) throw new ApiError('服务端返回的当前身份无效', 500)
  captureCsrf(record)
  const revision = record.revision ?? 0
  return {
    actor,
    data: Array.isArray(record.data) ? (record.data as Entry[]) : [],
    alerts: Array.isArray(record.alerts) ? (record.alerts as AlertView[]) : [],
    tasks: Array.isArray(record.tasks) ? (record.tasks as TaskView[]) : [],
    notifications: Array.isArray(record.notifications)
      ? (record.notifications as NotificationView[])
      : [],
    staff: Array.isArray(record.staff) ? (record.staff as StaffMember[]) : [],
    questionnaires: normalizeQuestionnaireState(record.questionnaires),
    screenData:
      actor.role === 'platform_admin'
        ? normalizeScreenDataState(record.screenData)
        : emptyScreenData(),
    revision: typeof revision === 'number' || typeof revision === 'string' ? revision : 0
  }
}

function normalizeActorRef(value: unknown): { id: string; name: string } | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.name !== 'string') return null
  if (!record.id.trim() || !record.name.trim()) return null
  return { id: record.id, name: record.name }
}

function normalizeScreenBatch(value: unknown): ScreenImportBatch | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string' || !record.id.trim()) return null
  if (record.type !== '基础数据' && record.type !== '问卷模板') return null
  if (typeof record.fileName !== 'string') return null
  if (typeof record.importedAt !== 'string') return null
  const importedBy = normalizeActorRef(record.importedBy)
  if (!importedBy) return null
  const numeric = ['totalRows', 'importedCount', 'skippedCount', 'errorCount'] as const
  for (const key of numeric) {
    if (typeof record[key] !== 'number' || !Number.isFinite(record[key] as number)) return null
  }
  const batch: ScreenImportBatch = {
    id: record.id,
    type: record.type,
    fileName: record.fileName,
    importedAt: record.importedAt,
    importedBy,
    totalRows: record.totalRows as number,
    importedCount: record.importedCount as number,
    skippedCount: record.skippedCount as number,
    errorCount: record.errorCount as number
  }
  if (typeof record.versionId === 'string' && record.versionId.trim()) {
    batch.versionId = record.versionId
  }
  return batch
}

export function normalizeScreenDataState(raw: unknown): ScreenDataState {
  const empty = emptyScreenData()
  if (!raw || typeof raw !== 'object') return empty
  const record = raw as Record<string, unknown>
  const values: Record<string, number> = {}
  if (record.values && typeof record.values === 'object' && !Array.isArray(record.values)) {
    for (const [key, value] of Object.entries(record.values as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value)) values[key] = value
    }
  }
  const updatedAt = typeof record.updatedAt === 'string' ? record.updatedAt : ''
  const updatedBy = normalizeActorRef(record.updatedBy)
  const batches = Array.isArray(record.batches)
    ? record.batches
        .map((batch) => normalizeScreenBatch(batch))
        .filter((batch): batch is ScreenImportBatch => batch !== null)
    : []
  return { values, updatedAt, updatedBy, batches }
}

function normalizeQuestionnaireState(raw: unknown): QuestionnaireState {
  if (!raw || typeof raw !== 'object') return emptyQuestionnaire()
  const state = raw as Record<string, unknown>
  return {
    versions: Array.isArray(state.versions) ? (state.versions as QuestionnaireState['versions']) : [],
    rounds: Array.isArray(state.rounds) ? (state.rounds as QuestionnaireState['rounds']) : [],
    responses: Array.isArray(state.responses)
      ? (state.responses as QuestionnaireState['responses'])
      : [],
    batches: Array.isArray(state.batches) ? (state.batches as QuestionnaireState['batches']) : []
  }
}

export async function fetchBootstrapApi(): Promise<BusinessBootstrap> {
  const result = await request<unknown>({
    url: '/api/business/bootstrap',
    method: 'GET'
  })
  return normalizeBootstrap(result)
}

export async function sendCommandApi<K extends BusinessCommandName>(
  name: K,
  args: BusinessCommandMap[K],
  expectedRevision: Revision
): Promise<unknown> {
  return requestWithCsrfRetry<unknown>({
    url: '/api/business/commands',
    method: 'POST',
    data: { name, args, expectedRevision }
  })
}

export async function previewQuestionnaireImportApi(
  roundId: string,
  rows: QuestionnaireImportRow[]
): Promise<QuestionnaireImportPreview> {
  return requestWithCsrfRetry<QuestionnaireImportPreview>({
    url: '/api/business/questionnaire-import/preview',
    method: 'POST',
    data: { roundId, rows }
  })
}


export type AdminAccount = {
  id: number
  username: string
  displayName: string
  role: Actor['role']
  unit?: string
  staffId: string
  active: boolean
  createdAt: string
  updatedAt: string
  lastLoginAt: string | null
  passwordChangedAt: string | null
}

export type CreateAccountInput = {
  staffId: string
  username: string
  password: string
}

export async function fetchAccountsApi(): Promise<AdminAccount[]> {
  const result = await request<{ accounts?: AdminAccount[] }>({
    url: '/api/admin/accounts',
    method: 'GET'
  })
  return Array.isArray(result?.accounts) ? result.accounts : []
}

export async function createAccountApi(input: CreateAccountInput): Promise<AdminAccount> {
  const result = await requestWithCsrfRetry<{ account?: AdminAccount }>({
    url: '/api/admin/accounts',
    method: 'POST',
    data: input
  })
  if (!result?.account) throw new ApiError('服务端未返回新账号信息', 500)
  return result.account
}

export async function updateAccountActiveApi(
  id: number,
  active: boolean
): Promise<AdminAccount> {
  const result = await requestWithCsrfRetry<{ account?: AdminAccount }>({
    url: `/api/admin/accounts/${encodeURIComponent(String(id))}`,
    method: 'PATCH',
    data: { active }
  })
  if (!result?.account) throw new ApiError('服务端未返回账号信息', 500)
  return result.account
}

export async function resetAccountPasswordApi(id: number, password: string): Promise<void> {
  await requestWithCsrfRetry<unknown>({
    url: `/api/admin/accounts/${encodeURIComponent(String(id))}/reset-password`,
    method: 'POST',
    data: { password }
  })
}
