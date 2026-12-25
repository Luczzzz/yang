import { emptyScreenData, previewScreenRows } from '../../../shared/screen-data.ts'
import type { ScreenDataState } from '../../../shared/screen-data.ts'
import type { Config } from '../config.ts'
import type { DbPool } from '../db/pool.ts'
import { withReadSnapshot, withTransaction } from '../db/pool.ts'
import { AppError, badRequest, conflict, forbidden } from '../errors.ts'
import type { Database, Entry } from '../domain/model.ts'
import { localTime, save as saveRecordFn, toggleOrDelete as toggleOrDeleteFn } from '../domain/model.ts'
import type {
  Actor,
  AlertView,
  NotificationView,
  StaffMember,
  TaskView
} from '../domain/workflow.ts'
import { initialStaff, staffDirectory, workflow } from '../domain/workflow.ts'
import { seed } from '../domain/seed.ts'
import {
  adjustRoundRoster,
  createRound,
  emptyQuestionnaire,
  importResponses,
  previewImport,
  registerVersion,
  voidResponse
} from '../domain/questionnaire.ts'
import type { QuestionnaireImportPreview, QuestionnaireState } from '../domain/questionnaire.ts'
import { loadSnapshot, persistSnapshot } from './repository.ts'
import { writeBusinessBackup } from './backup.ts'

export type BusinessProjection = {
  actor: Actor
  data: Entry[]
  alerts: AlertView[]
  tasks: TaskView[]
  notifications: NotificationView[]
  staff: StaffMember[]
  questionnaires: QuestionnaireState
  screenData: ScreenDataState
  revision: number
}

export type CommandResponse = BusinessProjection & {
  ok: true
  command: string
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function assertActorInStaff(db: Database, actor: Actor) {
  const staff = db.workflow?.staff ?? initialStaff()
  const member = staff.find((item) => item.id === actor.id)
  if (!member) throw forbidden('账号对应的人员目录记录不存在，请联系平台管理员')
  if (
    member.name !== actor.name ||
    member.role !== actor.role ||
    (member.unit ?? undefined) !== (actor.unit ?? undefined)
  ) {
    throw forbidden('账号身份与人员目录不一致，请联系平台管理员')
  }
}

function scopedStaff(db: Database, actor: Actor): StaffMember[] {
  const all = staffDirectory(db)
  if (actor.role === 'platform_admin') return all
  return all.filter((member) => member.role === 'platform_admin' || member.unit === actor.unit)
}

export function buildProjection(db: Database, actor: Actor, revision: number): BusinessProjection {
  assertActorInStaff(db, actor)
  const flow = workflow(db, actor)
  const isPlatform = actor.role === 'platform_admin'
  return {
    actor,
    data: isPlatform ? db.rows : [],
    alerts: isPlatform ? flow.listAlertViews() : [],
    tasks: flow.listTaskViews(),
    notifications: flow.listNotifications(),
    staff: scopedStaff(db, actor),
    questionnaires: isPlatform ? (db.questionnaire ?? emptyQuestionnaire()) : emptyQuestionnaire(),
    screenData: isPlatform ? (db.screenData ?? emptyScreenData()) : emptyScreenData(),
    revision
  }
}

export async function getBootstrap(
  pool: DbPool,
  _config: Config,
  actor: Actor
): Promise<BusinessProjection> {
  return withReadSnapshot(pool, async (conn) => {
    const { db, meta } = await loadSnapshot(conn)
    assertInitialized(meta)
    try {
      return buildProjection(db, actor, meta.revision)
    } catch (error) {
      throw mapDomainError(error)
    }
  })
}

function requirePlatform(actor: Actor, action: string) {
  if (actor.role !== 'platform_admin') throw forbidden(`仅平台管理员可以${action}`)
}

function assertInitialized(meta: { initialized: boolean }) {
  if (!meta.initialized) {
    throw new AppError(503, 'not_initialized', '共享业务数据尚未初始化，请先运行 bootstrap 脚本')
  }
}

function inputOf(args: Record<string, unknown>) {
  if ('input' in args && args.input !== undefined) {
    if (!isPlainObject(args.input)) throw badRequest('input 必须是对象')
    return args.input
  }
  return args
}

function requireString(args: Record<string, unknown>, key: string) {
  const value = args[key]
  if (typeof value !== 'string' || !value.trim()) throw badRequest(`缺少参数：${key}`)
  return value
}

function requireAlertId(args: Record<string, unknown>) {
  if (typeof args.mainAlertId === 'string' && args.mainAlertId.trim()) return args.mainAlertId
  return requireString(args, 'alertId')
}

function requireEither(args: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = args[key]
    if (typeof value === 'string' && value.trim()) return value
  }
  throw badRequest(`缺少参数：${keys[0]}`)
}

/**
 * 兼容前端命令参数：saveRecord 接受 { input: Entry }、{ row: Entry } 或直接 Entry。
 * 固定契约以 { input: Entry } 为准，其他形态保留兼容。
 */
function recordFromSaveArgs(args: Record<string, unknown>): Entry {
  const candidates = [args.input, args.row, args]
  for (const candidate of candidates) {
    if (!isPlainObject(candidate)) continue
    if (typeof candidate.kind === 'string' && ['person', 'activity', 'visit'].includes(candidate.kind)) {
      return candidate as unknown as Entry
    }
    if (isPlainObject(candidate.row)) return candidate.row as unknown as Entry
    if (isPlainObject(candidate.input)) return candidate.input as unknown as Entry
  }
  throw badRequest('缺少参数：input（业务记录）')
}

type CommandContext = {
  db: Database
  actor: Actor
  config: Config
}

type CommandHandler = (ctx: CommandContext, args: Record<string, unknown>) => unknown

const commands: Record<string, CommandHandler> = {
  importScreenData: (ctx, args) => {
    const input = inputOf(args)
    commands.saveScreenData(ctx, { input })
    const state = ctx.db.screenData!
    state.batches.push({
      id: `SJ-${ctx.db.next++}`, type: '基础数据',
      fileName: typeof input.fileName === 'string' ? input.fileName.slice(0, 255) : '',
      importedAt: state.updatedAt, importedBy: { id: ctx.actor.id, name: ctx.actor.name },
      totalRows: (input.rows as unknown[]).length, importedCount: (input.rows as unknown[]).length,
      skippedCount: 0, errorCount: 0
    })
    return state
  },
  saveScreenData: ({ db, actor }, args) => {
    requirePlatform(actor, '维护大屏基础数据')
    const preview = previewScreenRows(inputOf(args).rows)
    if (preview.summary.errors) throw badRequest(preview.rows.filter(row => row.status === '错误').map(row => `第${row.row}行：${row.message}`).join('；'))
    const state = db.screenData ?? emptyScreenData()
    for (const row of preview.rows) state.values[row.key] = row.value!
    state.updatedAt = localTime()
    state.updatedBy = { id: actor.id, name: actor.name }
    db.screenData = state
    return state
  },
  saveRecord: ({ db, actor }, args) => {
    requirePlatform(actor, '维护重点人员、宣教活动与走访记录')
    return saveRecordFn(db, recordFromSaveArgs(args), localTime())
  },
  toggleOrDelete: ({ db, actor }, args) => {
    requirePlatform(actor, '维护重点人员、宣教活动与走访记录')
    const id = requireString(args, 'id')
    toggleOrDeleteFn(db, id)
    return { id }
  },
  registerAlert: ({ db, actor }, args) =>
    workflow(db, actor).registerAlert(inputOf(args) as never, localTime()),
  verifyIdentity: ({ db, actor }, args) =>
    workflow(db, actor).verifyIdentity(requireString(args, 'alertId'), requireString(args, 'personId'), localTime()),
  markIdentityUnconfirmed: ({ db, actor }, args) =>
    workflow(db, actor).markIdentityUnconfirmed(
      requireString(args, 'alertId'),
      typeof args.reason === 'string' ? args.reason : '',
      localTime()
    ),
  reopenIdentityVerification: ({ db, actor }, args) =>
    workflow(db, actor).reopenIdentityVerification(requireString(args, 'alertId'), localTime()),
  evaluateAlert: ({ db, actor }, args) =>
    workflow(db, actor).evaluateAlert(requireString(args, 'alertId'), inputOf(args) as never, localTime()),
  correctAlertRisk: ({ db, actor }, args) =>
    workflow(db, actor).correctAlertRisk(requireString(args, 'alertId'), inputOf(args) as never, localTime()),
  mergeAlerts: ({ db, actor }, args) =>
    workflow(db, actor).mergeAlerts(requireAlertId(args), inputOf(args) as never, localTime()),
  reverseMerge: ({ db, actor }, args) =>
    workflow(db, actor).reverseMerge(requireAlertId(args), inputOf(args) as never, localTime()),
  reassessAlert: ({ db, actor }, args) =>
    workflow(db, actor).reassessAlert(requireString(args, 'alertId'), inputOf(args) as never, localTime()),
  addTask: ({ db, actor }, args) => {
    const input = inputOf(args)
    const reason =
      typeof args.reason === 'string'
        ? args.reason
        : typeof input.reason === 'string'
          ? input.reason
          : ''
    return workflow(db, actor).addTask(requireString(args, 'alertId'), input as never, reason, localTime())
  },
  recordSourceChange: ({ db, actor }, args) =>
    workflow(db, actor).recordSourceChange(requireString(args, 'alertId'), inputOf(args) as never, localTime()),
  decideSourceChange: ({ db, actor }, args) =>
    workflow(db, actor).decideSourceChange(
      requireString(args, 'alertId'),
      requireString(args, 'changeId'),
      inputOf(args) as never,
      localTime()
    ),
  assignTask: ({ db, actor }, args) =>
    workflow(db, actor).assignTask(requireString(args, 'taskId'), inputOf(args) as never, localTime()),
  reassignTask: ({ db, actor }, args) =>
    workflow(db, actor).reassignTask(requireString(args, 'taskId'), inputOf(args) as never, localTime()),
  changeTaskUnit: ({ db, actor }, args) =>
    workflow(db, actor).changeTaskUnit(requireString(args, 'taskId'), inputOf(args) as never, localTime()),
  requestExtension: ({ db, actor }, args) =>
    workflow(db, actor).requestExtension(requireString(args, 'taskId'), inputOf(args) as never, localTime()),
  decideExtension: ({ db, actor }, args) =>
    workflow(db, actor).decideExtension(
      requireString(args, 'taskId'),
      requireString(args, 'requestId'),
      inputOf(args) as never,
      localTime()
    ),
  requestCancellation: ({ db, actor }, args) =>
    workflow(db, actor).requestCancellation(
      requireString(args, 'taskId'),
      inputOf(args) as never,
      localTime()
    ),
  cancelTask: ({ db, actor }, args) =>
    workflow(db, actor).cancelTask(requireString(args, 'taskId'), inputOf(args) as never, localTime()),
  decideCancellation: ({ db, actor }, args) =>
    workflow(db, actor).decideCancellation(
      requireString(args, 'taskId'),
      requireString(args, 'requestId'),
      inputOf(args) as never,
      localTime()
    ),
  addFollowUp: ({ db, actor }, args) =>
    workflow(db, actor).addFollowUp(requireString(args, 'taskId'), inputOf(args) as never, localTime()),
  createRelatedTask: ({ db, actor }, args) =>
    workflow(db, actor).createRelatedTask(
      requireEither(args, ['sourceTaskId', 'taskId']),
      inputOf(args) as never,
      localTime()
    ),
  submitResponse: ({ db, actor }, args) =>
    workflow(db, actor).submitResponse(requireString(args, 'taskId'), inputOf(args) as never, localTime()),
  reviewTask: ({ db, actor }, args) =>
    workflow(db, actor).reviewTask(requireString(args, 'taskId'), inputOf(args) as never, localTime()),
  runDueReminders: ({ db, actor }, args) => {
    requirePlatform(actor, '生成任务到期提醒')
    const config = isPlainObject(args.config) ? args.config : {}
    return workflow(db, actor).runDueReminders(localTime(), config as never)
  },
  registerQuestionnaireVersion: ({ db, actor }, args) => {
    const input = inputOf(args)
    const version = registerVersion(db, actor, input, localTime())
    const state = db.screenData ??= emptyScreenData()
    state.batches.push({
      id: `MB-${db.next++}`, type: '问卷模板', versionId: version.id,
      fileName: typeof input.fileName === 'string' ? input.fileName.slice(0, 255) : '',
      importedAt: localTime(), importedBy: { id: actor.id, name: actor.name },
      totalRows: version.questions.length, importedCount: version.questions.length, skippedCount: 0, errorCount: 0
    })
    return version
  },
  createQuestionnaireRound: ({ db, actor }, args) =>
    createRound(db, actor, inputOf(args), localTime()),
  adjustQuestionnaireRoundRoster: ({ db, actor }, args) =>
    adjustRoundRoster(db, actor, requireString(args, 'roundId'), inputOf(args), localTime()),
  importQuestionnaireResponses: ({ db, actor }, args) =>
    importResponses(db, actor, inputOf(args), localTime()),
  voidQuestionnaireResponse: ({ db, actor }, args) =>
    voidResponse(db, actor, requireString(args, 'responseId'), inputOf(args), localTime()),
  resetDemoData: ({ db, config }, args) => {
    // 该命令在 executeCommand 中单独处理（需要先写备份文件）。
    void args
    void config
    void db
    throw badRequest('resetDemoData 需要专用处理')
  }
}

const aliases: Record<string, string> = {
  save: 'saveRecord',
  saveEntry: 'saveRecord',
  toggleRecord: 'toggleOrDelete',
  deleteRecord: 'toggleOrDelete',
  runReminders: 'runDueReminders',
  reset: 'resetDemoData',
  resetBusiness: 'resetDemoData'
}

export function commandNames(): string[] {
  return [...new Set([...Object.keys(commands), 'resetDemoData'])].sort()
}

export function mapDomainError(error: unknown): AppError {
  if (error instanceof AppError) return error
  const message = error instanceof Error ? error.message : '服务器内部错误'
  if (message.includes('操作人身份')) return forbidden(message)
  if (message.includes('无权') || message.startsWith('仅') || message.includes('不能代为')) {
    return forbidden(message)
  }
  if (message.includes('已有管理员')) return forbidden(message)
  if (message.includes('不存在')) return new AppError(404, 'not_found', message)
  if (message.includes('已变化') || message.includes('冲突')) return conflict(message)
  if (error instanceof Error) return badRequest(message)
  return new AppError(500, 'internal_error', '服务器内部错误')
}

export function resolveCommandName(rawName: string) {
  const requestedName = rawName.trim()
  const name = aliases[requestedName] ?? requestedName
  if (!Object.hasOwn(commands, name) && name !== 'resetDemoData') {
    throw badRequest(`未知命令：${requestedName}`, 'unknown_command')
  }
  return { requestedName, name }
}

/** 纯内存命令执行（不含 MySQL 持久化），供命令分发测试与 executeCommand 复用。 */
export function applyCommand(
  db: Database,
  actor: Actor,
  config: Config,
  rawName: string,
  args: Record<string, unknown>
): unknown {
  const { name } = resolveCommandName(rawName)
  if (name === 'resetDemoData') {
    requirePlatform(actor, '重置共享演示数据')
    if (args.confirm !== true) throw badRequest('重置共享演示数据需要显式确认（confirm: true）')
    throw badRequest('resetDemoData 需要持久化事务处理')
  }
  try {
    assertActorInStaff(db, actor)
    return commands[name]({ db, actor, config }, args)
  } catch (error) {
    throw mapDomainError(error)
  }
}

export async function previewQuestionnaireImport(
  pool: DbPool,
  actor: Actor,
  body: unknown
): Promise<QuestionnaireImportPreview> {
  if (actor.role !== 'platform_admin') throw forbidden('仅平台管理员可以查看问卷导入预览')
  if (!isPlainObject(body)) throw badRequest('请求体必须是 JSON 对象')
  const roundId = typeof body.roundId === 'string' ? body.roundId.trim() : ''
  if (!roundId) throw badRequest('缺少参数：roundId')
  try {
    return await withReadSnapshot(pool, async (conn) => {
      const { db, meta } = await loadSnapshot(conn)
      assertInitialized(meta)
      return previewImport(db, actor, roundId, body.rows)
    })
  } catch (error) {
    throw mapDomainError(error)
  }
}

export async function resetBusinessSnapshot(db: Database, config: Config, revision: number) {
  const backupPath = await writeBusinessBackup(config, db, revision, 'reset')
  const fresh = seed(Date.now())
  db.next = fresh.next
  db.rows = fresh.rows
  db.workflow = fresh.workflow
  db.questionnaire = fresh.questionnaire
  db.screenData = fresh.screenData
  return backupPath
}

export async function executeCommand(
  pool: DbPool,
  config: Config,
  actor: Actor,
  body: unknown
): Promise<CommandResponse> {
  if (!isPlainObject(body)) throw badRequest('请求体必须是 JSON 对象')
  if (typeof body.name !== 'string' || !body.name.trim()) throw badRequest('缺少命令名称 name')
  const { requestedName, name } = resolveCommandName(body.name)
  const expectedRevision = body.expectedRevision
  if (!Number.isSafeInteger(expectedRevision) || (expectedRevision as number) < 0) {
    throw badRequest('expectedRevision 必须是非负整数')
  }
  if (body.args !== undefined && !isPlainObject(body.args)) throw badRequest('args 必须是对象')
  const args = (body.args ?? {}) as Record<string, unknown>

  try {
    return await withTransaction(pool, async (conn) => {
      const { db, meta } = await loadSnapshot(conn, { forUpdate: true })
      assertInitialized(meta)
      if (meta.revision !== expectedRevision) {
        throw conflict('数据已被其他用户修改，请刷新后重试', 'revision_conflict', meta.revision)
      }

      if (name === 'resetDemoData') {
        requirePlatform(actor, '重置共享演示数据')
        if (args.confirm !== true) throw badRequest('重置共享演示数据需要显式确认（confirm: true）')
        const backupPath = await resetBusinessSnapshot(db, config, meta.revision)
        const revision = meta.revision + 1
        await persistSnapshot(conn, db, { revision })
        process.stdout.write(`共享演示数据已重置，重置前备份：${backupPath}\n`)
        let projection: BusinessProjection
        try {
          projection = buildProjection(db, actor, revision)
        } catch (error) {
          throw mapDomainError(error)
        }
        return {
          ok: true as const,
          command: requestedName,
          backupCreated: true,
          ...projection
        } as CommandResponse & { backupCreated: boolean }
      }

      try {
        assertActorInStaff(db, actor)
        commands[name]({ db, actor, config }, args)
      } catch (error) {
        throw mapDomainError(error)
      }
      const revision = meta.revision + 1
      await persistSnapshot(conn, db, { revision })
      let projection: BusinessProjection
      try {
        projection = buildProjection(db, actor, revision)
      } catch (error) {
        throw mapDomainError(error)
      }
      return {
        ok: true as const,
        command: requestedName,
        ...projection
      }
    })
  } catch (error) {
    if (error instanceof AppError) throw error
    process.stderr.write(
      `命令 ${requestedName} 执行失败：${error instanceof Error ? error.message : String(error)}\n`
    )
    throw new AppError(500, 'internal_error', '服务器内部错误')
  }
}

export async function seedBusinessData(pool: DbPool, options: { force?: boolean } = {}) {
  return withTransaction(pool, async (conn) => {
    const { meta } = await loadSnapshot(conn, { forUpdate: true })
    if (meta.initialized && !options.force) return { seeded: false, revision: meta.revision }
    const fresh = seed(Date.now())
    const revision = meta.initialized ? meta.revision + 1 : 1
    await persistSnapshot(conn, fresh, { revision, initialized: true })
    return { seeded: true, revision }
  })
}
