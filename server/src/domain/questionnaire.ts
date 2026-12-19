import { localTime, normalizeNationalId, personsByNationalId } from './model.ts'
import type { Database, Person } from './model.ts'
import type { Actor } from './workflow.ts'

export type ActorRef = { id: string; name: string }

export type QuestionType = '单'

export type QuestionnaireQuestion = {
  number: number
  type: QuestionType
  title: string
  options: string[]
}

export type QuestionnaireVersion = {
  id: string
  name: string
  version: number
  createdAt: string
  createdBy: ActorRef
  questions: QuestionnaireQuestion[]
}

export type RoundRosterChange = {
  at: string
  by: ActorRef
  addedPersonIds: string[]
  removedPersonIds: string[]
  reason: string
}

export type QuestionnaireRound = {
  id: string
  name: string
  versionId: string
  createdAt: string
  createdBy: ActorRef
  personIds: string[]
  rosterChanges: RoundRosterChange[]
}

export type ResponseVoid = { at: string; by: ActorRef; reason: string }

export type QuestionnaireResponse = {
  id: string
  roundId: string
  versionId: string
  personId: string
  nationalId: string
  filledAt: string
  answers: Record<string, string>
  importedAt: string
  importedBy: ActorRef
  batchId: string
  voided?: ResponseVoid
}

export type ImportIssue = { row: number; nationalId: string; message: string }

export type QuestionnaireImportBatch = {
  id: string
  roundId: string
  versionId: string
  fileName: string
  importedAt: string
  importedBy: ActorRef
  totalRows: number
  importedCount: number
  skippedCount: number
  errorCount: number
  errors: ImportIssue[]
  createdResponseIds: string[]
}

export type QuestionnaireState = {
  versions: QuestionnaireVersion[]
  rounds: QuestionnaireRound[]
  responses: QuestionnaireResponse[]
  batches: QuestionnaireImportBatch[]
}

export type QuestionnaireImportRow = {
  rowNumber?: unknown
  nationalId?: unknown
  filledAt?: unknown
  answers?: unknown
}

export type ImportRowStatus = '可导入' | '跳过' | '错误'

export type QuestionnaireImportPreviewRow = {
  row: number
  nationalId: string
  filledAt: string
  personId?: string
  personName?: string
  status: ImportRowStatus
  message: string
}

export type QuestionnaireImportPreview = {
  roundId: string
  versionId: string
  rows: QuestionnaireImportPreviewRow[]
  summary: { total: number; importable: number; skipped: number; errors: number }
}

export function emptyQuestionnaire(): QuestionnaireState {
  return { versions: [], rounds: [], responses: [], batches: [] }
}

function ensureQuestionnaireState(db: Database): QuestionnaireState {
  if (!db.questionnaire) db.questionnaire = emptyQuestionnaire()
  return db.questionnaire
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function actorRef(actor: Actor): ActorRef {
  return { id: actor.id, name: actor.name }
}

function requirePlatform(actor: Actor, action: string) {
  if (actor.role !== 'platform_admin') throw Error(`仅平台管理员可以${action}`)
}

function textOf(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export function normalizeFilledAt(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export function isValidFilledAt(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const date = new Date(year, month - 1, day, hour, minute)
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute
  )
}

export function validateQuestions(input: unknown): QuestionnaireQuestion[] {
  if (!Array.isArray(input) || input.length === 0) throw Error('问卷至少需要一道题目')
  if (input.length > 500) throw Error('问卷题目数量不能超过 500 道')
  const questions: QuestionnaireQuestion[] = []
  const numbers = new Set<number>()
  for (const [index, item] of input.entries()) {
    if (!isPlainObject(item)) throw Error(`第 ${index + 1} 道题格式错误`)
    const number = item.number
    if (!Number.isSafeInteger(number) || (number as number) < 1)
      throw Error(`第 ${index + 1} 道题的题号应为正整数`)
    if (numbers.has(number as number)) throw Error(`题号 ${number} 重复`)
    numbers.add(number as number)
    const type = textOf(item.type)
    if (type !== '单') throw Error(`第 ${number} 题仅支持单选题（类型“单”）`)
    const title = textOf(item.title)
    if (!title) throw Error(`第 ${number} 题缺少题干`)
    if (!Array.isArray(item.options)) throw Error(`第 ${number} 题缺少选项`)
    const options = item.options.map((option) => textOf(option))
    if (options.length < 2) throw Error(`第 ${number} 题至少需要两个选项`)
    if (options.length > 12) throw Error(`第 ${number} 题选项不能超过 12 个`)
    if (options.some((option) => !option)) throw Error(`第 ${number} 题存在空选项`)
    if (new Set(options).size !== options.length) throw Error(`第 ${number} 题选项重复`)
    questions.push({ number: number as number, type: '单', title, options })
  }
  questions.sort((a, b) => a.number - b.number)
  for (const [index, question] of questions.entries()) {
    if (question.number !== index + 1) throw Error('题号应从 1 开始连续编号')
  }
  return questions
}

export function findVersion(state: QuestionnaireState, versionId: string) {
  return state.versions.find((item) => item.id === versionId)
}

export function findRound(state: QuestionnaireState, roundId: string) {
  return state.rounds.find((item) => item.id === roundId)
}

export function registerVersion(
  db: Database,
  actor: Actor,
  input: unknown,
  now = localTime()
): QuestionnaireVersion {
  requirePlatform(actor, '登记问卷版本')
  const state = ensureQuestionnaireState(db)
  const payload = isPlainObject(input) ? input : {}
  const name = textOf(payload.name)
  if (!name) throw Error('请填写问卷名称')
  if (name.length > 100) throw Error('问卷名称不能超过 100 个字符')
  const questions = validateQuestions(payload.questions)
  const latest = state.versions
    .filter((item) => item.name === name)
    .sort((a, b) => b.version - a.version)[0]
  if (latest && JSON.stringify(latest.questions) === JSON.stringify(questions))
    throw Error('问卷内容与当前版本一致，无需重复登记')
  const version =
    Math.max(
      0,
      ...state.versions.filter((item) => item.name === name).map((item) => item.version)
    ) + 1
  const record: QuestionnaireVersion = {
    id: `WB-${db.next++}`,
    name,
    version,
    createdAt: now,
    createdBy: actorRef(actor),
    questions
  }
  state.versions.push(record)
  return record
}

export function createRound(
  db: Database,
  actor: Actor,
  input: unknown,
  now = localTime()
): QuestionnaireRound {
  requirePlatform(actor, '创建问卷轮次')
  const state = ensureQuestionnaireState(db)
  const payload = isPlainObject(input) ? input : {}
  const name = textOf(payload.name)
  if (!name) throw Error('请填写轮次名称')
  if (name.length > 100) throw Error('轮次名称不能超过 100 个字符')
  const versionId = textOf(payload.versionId)
  if (!versionId) throw Error('请选择问卷版本')
  if (!findVersion(state, versionId)) throw Error('问卷版本不存在')
  const personIds = db.rows
    .filter((row): row is Person => row.kind === 'person' && row.active)
    .map((row) => row.id)
  const round: QuestionnaireRound = {
    id: `LC-${db.next++}`,
    name,
    versionId,
    createdAt: now,
    createdBy: actorRef(actor),
    personIds,
    rosterChanges: []
  }
  state.rounds.push(round)
  return round
}

function stringList(value: unknown) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw Error('人员列表格式错误')
  return [...new Set(value.map((item) => textOf(item)).filter(Boolean))]
}

export function adjustRoundRoster(
  db: Database,
  actor: Actor,
  roundId: string,
  input: unknown,
  now = localTime()
): QuestionnaireRound {
  requirePlatform(actor, '调整问卷轮次应填名单')
  const state = ensureQuestionnaireState(db)
  const round = findRound(state, roundId)
  if (!round) throw Error('问卷轮次不存在')
  const payload = isPlainObject(input) ? input : {}
  const reason = textOf(payload.reason)
  if (!reason) throw Error('请填写调整名单的原因')
  const addPersonIds = stringList(payload.addPersonIds)
  const removePersonIds = stringList(payload.removePersonIds)
  const roster = new Set(round.personIds)
  const added: string[] = []
  for (const personId of addPersonIds) {
    const person = db.rows.find((row): row is Person => row.kind === 'person' && row.id === personId)
    if (!person) throw Error('重点人员不存在')
    if (!person.active) throw Error('只能将启用中的重点人员加入应填名单')
    if (roster.has(personId)) continue
    roster.add(personId)
    added.push(personId)
  }
  const removed: string[] = []
  for (const personId of removePersonIds) {
    if (!roster.has(personId)) throw Error('该重点人员不在应填名单中')
    roster.delete(personId)
    removed.push(personId)
  }
  if (added.length === 0 && removed.length === 0) throw Error('应填名单未发生变化')
  round.personIds = round.personIds.filter((personId) => roster.has(personId)).concat(added)
  round.rosterChanges.push({
    at: now,
    by: actorRef(actor),
    addedPersonIds: added,
    removedPersonIds: removed,
    reason
  })
  return round
}

function responseKey(nationalId: string, versionId: string, filledAt: string) {
  return `${normalizeNationalId(nationalId)}\u0000${versionId}\u0000${filledAt}`
}

function answersEqual(a: Record<string, string>, b: Record<string, string>) {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => b[key] === a[key])
}

function countStatus(rows: PlannedRow[], status: ImportRowStatus) {
  return rows.filter((item) => item.status === status).length
}

type PlannedRow = {
  row: number
  nationalId: string
  filledAt: string
  answers: Record<string, string>
  person?: Person
  status: ImportRowStatus
  message: string
}

function planImport(
  db: Database,
  state: QuestionnaireState,
  round: QuestionnaireRound,
  version: QuestionnaireVersion,
  rows: unknown[]
): PlannedRow[] {
  const validExisting = state.responses.filter((item) => !item.voided)
  const planned: PlannedRow[] = []
  for (const [index, raw] of rows.entries()) {
    const payload = isPlainObject(raw) ? raw : {}
    const rowNumber =
      Number.isSafeInteger(payload.rowNumber) && (payload.rowNumber as number) > 0
        ? (payload.rowNumber as number)
        : index + 2
    const issues: string[] = []
    const nationalId = normalizeNationalId(typeof payload.nationalId === 'string' ? payload.nationalId : '')
    const filledAt = normalizeFilledAt(payload.filledAt)
    let person: Person | undefined
    let answers: Record<string, string> = {}
    if (!isPlainObject(raw)) {
      issues.push('行数据格式错误')
    } else {
      if (!nationalId) issues.push('缺少身份证号')
      else {
        const matches = personsByNationalId(db, nationalId)
        if (matches.length === 0) issues.push('未找到身份证号对应的重点人员')
        else if (matches.length > 1) issues.push('身份证号对应多份重点人员档案')
        else if (!matches[0].active) issues.push('重点人员档案已停用')
        else person = matches[0]
      }
      if (!filledAt) issues.push('缺少填写时间')
      else if (!isValidFilledAt(filledAt)) issues.push('填写时间格式应为 YYYY-MM-DD HH:mm')
      if (!isPlainObject(payload.answers)) issues.push('缺少作答内容')
      else {
        const rawAnswers = payload.answers
        const allowed = new Set(version.questions.map((question) => String(question.number)))
        for (const key of Object.keys(rawAnswers)) {
          if (!allowed.has(key)) issues.push(`存在问卷版本中不存在的题目：${key}`)
        }
        for (const question of version.questions) {
          const value = textOf(rawAnswers[String(question.number)])
          if (!value) issues.push(`第 ${question.number} 题未作答`)
          else if (!question.options.includes(value))
            issues.push(`第 ${question.number} 题答案不在选项中`)
          else answers[String(question.number)] = value
        }
      }
    }
    let status: ImportRowStatus = '可导入'
    let message = '可导入'
    if (issues.length > 0) {
      status = '错误'
      message = issues.join('；')
      answers = {}
    } else {
      const key = responseKey(nationalId, round.versionId, filledAt)
      const existing = validExisting.find(
        (item) => responseKey(item.nationalId, item.versionId, item.filledAt) === key
      )
      const earlier = planned.find(
        (item) =>
          item.status === '可导入' &&
          responseKey(item.nationalId, round.versionId, item.filledAt) === key
      )
      const counterpart = existing ?? earlier
      if (counterpart) {
        if (existing && existing.roundId !== round.id) {
          status = '错误'
          message = '该作答已归入其他轮次'
        } else if (answersEqual(counterpart.answers, answers)) {
          status = '跳过'
          message = '与已有作答完全重复，跳过'
        } else {
          status = '错误'
          message = '与已有作答冲突：填写时间相同但答案不同'
        }
      }
    }
    planned.push({
      row: rowNumber,
      nationalId,
      filledAt,
      answers,
      ...(person ? { person } : {}),
      status,
      message
    })
  }
  return planned
}

function importTarget(db: Database, roundId: string) {
  const state = ensureQuestionnaireState(db)
  const round = findRound(state, roundId)
  if (!round) throw Error('问卷轮次不存在')
  const version = findVersion(state, round.versionId)
  if (!version) throw Error('问卷版本不存在')
  return { state, round, version }
}

export function previewImport(
  db: Database,
  actor: Actor,
  roundId: string,
  rows: unknown
): QuestionnaireImportPreview {
  requirePlatform(actor, '查看问卷导入预览')
  if (!Array.isArray(rows)) throw Error('导入数据格式错误')
  if (rows.length === 0) throw Error('导入数据为空')
  if (rows.length > 5000) throw Error('单次导入行数不能超过 5000 行')
  const { state, round, version } = importTarget(db, roundId)
  const planned = planImport(db, state, round, version, rows)
  return {
    roundId: round.id,
    versionId: version.id,
    rows: planned.map((item) => ({
      row: item.row,
      nationalId: item.nationalId,
      filledAt: item.filledAt,
      ...(item.person ? { personId: item.person.id, personName: item.person.name } : {}),
      status: item.status,
      message: item.message
    })),
    summary: {
      total: planned.length,
      importable: countStatus(planned, '可导入'),
      skipped: countStatus(planned, '跳过'),
      errors: countStatus(planned, '错误')
    }
  }
}

export function importResponses(
  db: Database,
  actor: Actor,
  input: unknown,
  now = localTime()
): QuestionnaireImportBatch {
  requirePlatform(actor, '导入问卷作答')
  const payload = isPlainObject(input) ? input : {}
  const roundId = textOf(payload.roundId)
  if (!roundId) throw Error('请选择问卷轮次')
  if (!Array.isArray(payload.rows)) throw Error('导入数据格式错误')
  if (payload.rows.length === 0) throw Error('导入数据为空')
  if (payload.rows.length > 5000) throw Error('单次导入行数不能超过 5000 行')
  const { state, round, version } = importTarget(db, roundId)
  const planned = planImport(db, state, round, version, payload.rows)
  const importable = planned.filter((item) => item.status === '可导入')
  if (importable.length === 0) throw Error('没有可导入的有效记录')
  const batchId = `DR-${db.next++}`
  const operator = actorRef(actor)
  const createdResponseIds: string[] = []
  for (const item of importable) {
    if (!item.person) continue
    const response: QuestionnaireResponse = {
      id: `DY-${db.next++}`,
      roundId: round.id,
      versionId: round.versionId,
      personId: item.person.id,
      nationalId: item.nationalId,
      filledAt: item.filledAt,
      answers: { ...item.answers },
      importedAt: now,
      importedBy: operator,
      batchId
    }
    state.responses.push(response)
    createdResponseIds.push(response.id)
  }
  const errors: ImportIssue[] = planned
    .filter((item) => item.status === '错误')
    .map((item) => ({ row: item.row, nationalId: item.nationalId, message: item.message }))
  const batch: QuestionnaireImportBatch = {
    id: batchId,
    roundId: round.id,
    versionId: round.versionId,
    fileName: textOf(payload.fileName).slice(0, 255),
    importedAt: now,
    importedBy: operator,
    totalRows: planned.length,
    importedCount: createdResponseIds.length,
    skippedCount: countStatus(planned, '跳过'),
    errorCount: errors.length,
    errors,
    createdResponseIds
  }
  state.batches.push(batch)
  return batch
}

export function voidResponse(
  db: Database,
  actor: Actor,
  responseId: string,
  input: unknown,
  now = localTime()
): QuestionnaireResponse {
  requirePlatform(actor, '作废问卷作答')
  const state = ensureQuestionnaireState(db)
  const response = state.responses.find((item) => item.id === responseId)
  if (!response) throw Error('问卷作答记录不存在')
  if (response.voided) throw Error('该作答记录已作废')
  const payload = isPlainObject(input) ? input : {}
  const reason = textOf(payload.reason)
  if (!reason) throw Error('请填写作废理由')
  response.voided = { at: now, by: actorRef(actor), reason }
  return response
}

export function roundProgress(state: QuestionnaireState, round: QuestionnaireRound) {
  const roster = new Set(round.personIds)
  const completedPersonIds = new Set(
    state.responses
      .filter((item) => item.roundId === round.id && !item.voided && roster.has(item.personId))
      .map((item) => item.personId)
  )
  const pendingPersonIds = round.personIds.filter((personId) => !completedPersonIds.has(personId))
  return {
    total: round.personIds.length,
    completed: completedPersonIds.size,
    pending: pendingPersonIds.length,
    pendingPersonIds
  }
}

function byFilledAtDesc(a: QuestionnaireResponse, b: QuestionnaireResponse) {
  return b.filledAt.localeCompare(a.filledAt) || b.importedAt.localeCompare(a.importedAt)
}

export function responsesForPerson(state: QuestionnaireState, personId: string) {
  return state.responses.filter((item) => item.personId === personId).sort(byFilledAtDesc)
}

export function responsesForRound(state: QuestionnaireState, roundId: string) {
  return state.responses.filter((item) => item.roundId === roundId).sort(byFilledAtDesc)
}

export function versionLabel(state: QuestionnaireState, versionId: string) {
  const version = findVersion(state, versionId)
  return version ? `${version.name} · 第 ${version.version} 版` : '版本缺失'
}

export function roundName(state: QuestionnaireState, roundId: string) {
  return findRound(state, roundId)?.name ?? '轮次缺失'
}

export function validateQuestionnaire(db: Database) {
  if (!db.questionnaire) return
  const state = db.questionnaire
  if (
    !Array.isArray(state.versions) ||
    !Array.isArray(state.rounds) ||
    !Array.isArray(state.responses) ||
    !Array.isArray(state.batches)
  ) {
    throw Error('问卷数据格式错误')
  }
  const unique = (items: { id: string }[], label: string) => {
    const ids = new Set<string>()
    for (const item of items) {
      if (typeof item.id !== 'string' || !item.id) throw Error(`${label}编号缺失`)
      if (ids.has(item.id)) throw Error(`${label}编号重复：${item.id}`)
      ids.add(item.id)
    }
  }
  unique(state.versions, '问卷版本')
  unique(state.rounds, '问卷轮次')
  unique(state.responses, '问卷作答')
  unique(state.batches, '导入批次')
  for (const version of state.versions) {
    if (!textOf(version.name)) throw Error('问卷版本缺少名称')
    validateQuestions(version.questions)
  }
  const versionIds = new Set(state.versions.map((item) => item.id))
  const personIds = new Set(
    db.rows.filter((row) => row.kind === 'person').map((row) => row.id)
  )
  for (const round of state.rounds) {
    if (!textOf(round.name)) throw Error('问卷轮次缺少名称')
    if (!versionIds.has(round.versionId)) throw Error(`问卷轮次 ${round.id} 引用的版本不存在`)
    if (new Set(round.personIds).size !== round.personIds.length)
      throw Error(`问卷轮次 ${round.id} 的应填名单存在重复人员`)
    for (const personId of round.personIds)
      if (!personIds.has(personId)) throw Error(`问卷轮次 ${round.id} 引用了不存在的重点人员`)
  }
  const roundById = new Map(state.rounds.map((item) => [item.id, item]))
  const batchIds = new Set(state.batches.map((item) => item.id))
  const versionById = new Map(state.versions.map((item) => [item.id, item]))
  const validKeys = new Set<string>()
  for (const response of state.responses) {
    const round = roundById.get(response.roundId)
    if (!round) throw Error(`问卷作答 ${response.id} 引用的轮次不存在`)
    if (round.versionId !== response.versionId)
      throw Error(`问卷作答 ${response.id} 的问卷版本与轮次不一致`)
    const version = versionById.get(response.versionId)
    if (!version) throw Error(`问卷作答 ${response.id} 引用的版本不存在`)
    if (!personIds.has(response.personId))
      throw Error(`问卷作答 ${response.id} 引用的重点人员不存在`)
    if (response.nationalId !== normalizeNationalId(response.nationalId) || !response.nationalId)
      throw Error(`问卷作答 ${response.id} 的身份证号格式错误`)
    if (!isValidFilledAt(response.filledAt))
      throw Error(`问卷作答 ${response.id} 的填写时间格式错误`)
    if (!batchIds.has(response.batchId)) throw Error(`问卷作答 ${response.id} 引用的导入批次不存在`)
    if (Object.keys(response.answers).length !== version.questions.length)
      throw Error(`问卷作答 ${response.id} 的答案数量与问卷版本不一致`)
    for (const question of version.questions) {
      const answer = response.answers[String(question.number)]
      if (!answer || !question.options.includes(answer))
        throw Error(`问卷作答 ${response.id} 第 ${question.number} 题答案无效`)
    }
    if (response.voided) {
      if (!textOf(response.voided.reason)) throw Error(`问卷作答 ${response.id} 的作废理由缺失`)
    } else {
      const key = responseKey(response.nationalId, response.versionId, response.filledAt)
      if (validKeys.has(key)) throw Error(`存在重复的有效问卷作答：${response.id}`)
      validKeys.add(key)
    }
  }
  for (const batch of state.batches) {
    const round = roundById.get(batch.roundId)
    if (!round) throw Error(`导入批次 ${batch.id} 引用的轮次不存在`)
    if (batch.versionId !== round.versionId)
      throw Error(`导入批次 ${batch.id} 的问卷版本与轮次不一致`)
    for (const responseId of batch.createdResponseIds)
      if (!state.responses.some((item) => item.id === responseId))
        throw Error(`导入批次 ${batch.id} 引用了不存在的作答记录`)
  }
}
