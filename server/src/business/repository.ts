import { screenFields, previewScreenRows } from '../../../shared/screen-data.ts'
import type { ScreenDataState } from '../../../shared/screen-data.ts'
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise'
import type { DbConnection, DbPool } from '../db/pool.ts'
import type { Database, Entry, Person, Activity, Visit } from '../domain/model.ts'
import { validate } from '../domain/model.ts'
import { initialStaff } from '../domain/workflow.ts'
import type {
  StaffMember,
  WorkflowAlert,
  WorkflowNotification,
  WorkflowState,
  WorkflowTask
} from '../domain/workflow.ts'
import { validateWorkflow } from '../domain/workflow-validation.ts'
import { validateQuestionnaire } from '../domain/questionnaire.ts'
import type { QuestionnaireState } from '../domain/questionnaire.ts'

export type BusinessMeta = {
  revision: number
  nextSeq: number
  initialized: boolean
}

export type LoadedBusiness = {
  db: Database
  meta: BusinessMeta
}

type MetaPacket = RowDataPacket & {
  revision: number | string
  next_seq: number | string
  initialized: number | boolean
}

type PersonPacket = RowDataPacket & {
  id: string
  name: string
  sex: string
  age: number
  place: string
  photo: string | null
  national_id: string | null
  current_address: string | null
  school: string | null
  school_class: string | null
  teacher_phone: string | null
  guardian_phone: string | null
  unit: string
  care: string
  active: number | boolean
  tags: string
  updated_at: string
  ordinal: number
}

type ActivityPacket = RowDataPacket & {
  id: string
  category: string
  name: string
  date: string
  place: string
  count: number
  unit: string
  updated_at: string
  ordinal: number
}

type VisitPacket = RowDataPacket & {
  id: string
  category: string
  person_id: string
  date: string
  visitor: string
  method: string
  outcome: string
  note: string
  updated_at: string
  ordinal: number
}

type DocPacket = RowDataPacket & { doc: string; ordinal: number }
type StaffPacket = RowDataPacket & {
  id: string
  name: string
  role: StaffMember['role']
  unit: string | null
  ordinal: number
}

function parseJson<T>(text: string, label: string): T {
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(`${label}数据损坏`)
  }
}

export async function loadMeta(
  conn: Pick<DbPool, 'query'> | DbConnection,
  forUpdate = false
): Promise<BusinessMeta> {
  const [rows] = await conn.query<MetaPacket[]>(
    `SELECT revision, next_seq, initialized FROM business_meta WHERE id = 1${forUpdate ? ' FOR UPDATE' : ''}`
  )
  const row = rows[0]
  if (!row) return { revision: 0, nextSeq: 1, initialized: false }
  return {
    revision: Number(row.revision),
    nextSeq: Number(row.next_seq),
    initialized: Boolean(row.initialized)
  }
}

export async function loadSnapshot(
  conn: Pick<DbPool, 'query'> | DbConnection,
  options: { forUpdate?: boolean } = {}
): Promise<LoadedBusiness> {
  const meta = await loadMeta(conn, options.forUpdate)

  const [personRows] = await conn.query<PersonPacket[]>(
    `SELECT id, name, sex, age, place, photo, national_id, current_address, school, school_class,
            teacher_phone, guardian_phone, unit, care, active, tags, updated_at, ordinal
     FROM persons ORDER BY ordinal ASC`
  )
  const [activityRows] = await conn.query<ActivityPacket[]>(
    `SELECT id, category, name, date, place, count, unit, updated_at, ordinal
     FROM activities ORDER BY ordinal ASC`
  )
  const [visitRows] = await conn.query<VisitPacket[]>(
    `SELECT id, category, person_id, date, visitor, method, outcome, note, updated_at, ordinal
     FROM visits ORDER BY ordinal ASC`
  )

  const orderedRows: { ordinal: number; row: Entry }[] = []
  for (const row of personRows) {
    const person: Person = {
      id: row.id,
      kind: 'person',
      tags: parseJson<Person['tags']>(row.tags, '重点人员标签'),
      name: row.name,
      sex: row.sex as Person['sex'],
      age: Number(row.age),
      place: row.place,
      ...(row.photo !== null ? { photo: row.photo } : {}),
      nationalId: row.national_id ?? '',
      ...(row.current_address !== null ? { currentAddress: row.current_address } : {}),
      ...(row.school !== null ? { school: row.school } : {}),
      ...(row.school_class !== null ? { schoolClass: row.school_class } : {}),
      ...(row.teacher_phone !== null ? { teacherPhone: row.teacher_phone } : {}),
      ...(row.guardian_phone !== null ? { guardianPhone: row.guardian_phone } : {}),
      unit: row.unit,
      care: row.care as Person['care'],
      active: Boolean(row.active),
      updatedAt: row.updated_at
    }
    orderedRows.push({ ordinal: Number(row.ordinal), row: person })
  }
  for (const row of activityRows) {
    const activity: Activity = {
      id: row.id,
      kind: 'activity',
      category: row.category as Activity['category'],
      name: row.name,
      date: row.date,
      place: row.place,
      count: Number(row.count),
      unit: row.unit,
      updatedAt: row.updated_at
    }
    orderedRows.push({ ordinal: Number(row.ordinal), row: activity })
  }
  for (const row of visitRows) {
    const visit: Visit = {
      id: row.id,
      kind: 'visit',
      category: row.category as Visit['category'],
      personId: row.person_id,
      date: row.date,
      visitor: row.visitor,
      method: row.method as Visit['method'],
      outcome: row.outcome as Visit['outcome'],
      note: row.note,
      updatedAt: row.updated_at
    }
    orderedRows.push({ ordinal: Number(row.ordinal), row: visit })
  }
  orderedRows.sort((a, b) => a.ordinal - b.ordinal)

  const [alertRows] = await conn.query<DocPacket[]>(
    'SELECT doc, ordinal FROM workflow_alerts ORDER BY ordinal ASC'
  )
  const alerts = alertRows.map((row) => parseJson<WorkflowAlert>(row.doc, '预警'))
  const [taskRows] = await conn.query<DocPacket[]>(
    'SELECT doc, ordinal FROM workflow_tasks ORDER BY ordinal ASC'
  )
  const tasks = taskRows.map((row) => parseJson<WorkflowTask>(row.doc, '任务'))
  const [notificationRows] = await conn.query<DocPacket[]>(
    'SELECT doc, ordinal FROM workflow_notifications ORDER BY ordinal ASC'
  )
  const notifications = notificationRows.map((row) =>
    parseJson<WorkflowNotification>(row.doc, '通知')
  )
  const [staffRows] = await conn.query<StaffPacket[]>(
    'SELECT id, name, role, unit, ordinal FROM workflow_staff ORDER BY ordinal ASC'
  )
  const staff: StaffMember[] = staffRows.map((row) => ({
    id: row.id,
    name: row.name,
    role: row.role,
    ...(row.unit ? { unit: row.unit } : {})
  }))

  const workflow: WorkflowState = {
    alerts,
    tasks,
    notifications,
    staff: staff.length > 0 ? staff : initialStaff()
  }
  const [questionnaireRows] = await conn.query<DocPacket[]>(
    'SELECT doc FROM questionnaire_state WHERE id = 1'
  )
  const questionnaire = questionnaireRows[0]
    ? parseJson<QuestionnaireState>(questionnaireRows[0].doc, '问卷')
    : undefined
  const [screenRows] = await conn.query<DocPacket[]>('SELECT doc FROM screen_data_state WHERE id = 1')
  const screenData = screenRows[0] ? parseJson<ScreenDataState>(screenRows[0].doc, '大屏基础') : undefined
  const db: Database = {
    ...(screenData ? { screenData } : {}),
    next: meta.nextSeq,
    rows: orderedRows.map((item) => item.row),
    workflow,
    ...(questionnaire ? { questionnaire } : {})
  }
  return { db, meta }
}

export function validateDatabase(db: Database) {
  if (!Number.isSafeInteger(db.next) || !Array.isArray(db.rows)) throw new Error('数据格式错误')
  const ids = new Set<string>()
  for (const row of db.rows as Entry[]) {
    if (ids.has(row.id)) throw new Error(`记录编号重复：${row.id}`)
    ids.add(row.id)
    if (row.kind !== 'person' && row.kind !== 'activity' && row.kind !== 'visit') {
      throw new Error('仅支持重点人员、宣教活动和走访记录')
    }
    validate(row, db, row)
  }
  validateWorkflow(db)
  validateQuestionnaire(db)
  if (db.screenData) {
    const state = db.screenData
    if (!state.values || typeof state.values !== 'object' || Array.isArray(state.values) || !Array.isArray(state.batches) || typeof state.updatedAt !== 'string') throw new Error('基础数据格式错误')
    const rows = Object.entries(state.values).map(([key, value]) => ({ key, value }))
    // Ignore retired manual keys after a metric acquires an automatic source.
    const editableKeys = new Set(screenFields.map(field => field.key))
    const editableRows = rows.filter(row => editableKeys.has(row.key))
    if (editableRows.length && previewScreenRows(editableRows).summary.errors) throw new Error('基础数据数值无效')
  }
}

type MetaWriteOptions = {
  revision: number
  initialized?: boolean
}

export async function persistSnapshot(
  conn: DbConnection,
  db: Database,
  options: MetaWriteOptions
) {
  validateDatabase(db)

  await conn.query('DELETE FROM persons')
  await conn.query('DELETE FROM activities')
  await conn.query('DELETE FROM visits')
  await conn.query('DELETE FROM workflow_alerts')
  await conn.query('DELETE FROM workflow_tasks')
  await conn.query('DELETE FROM workflow_notifications')
  await conn.query('DELETE FROM workflow_staff')
  await conn.query('DELETE FROM questionnaire_state')
  await conn.query('DELETE FROM screen_data_state')

  const personValues: unknown[][] = []
  const activityValues: unknown[][] = []
  const visitValues: unknown[][] = []
  db.rows.forEach((row, ordinal) => {
    switch (row.kind) {
      case 'person':
        personValues.push([
          row.id,
          row.name,
          row.sex,
          row.age,
          row.place,
          row.photo ?? null,
          row.nationalId,
          row.currentAddress ?? null,
          row.school ?? null,
          row.schoolClass ?? null,
          row.teacherPhone ?? null,
          row.guardianPhone ?? null,
          row.unit,
          row.care,
          row.active ? 1 : 0,
          JSON.stringify(row.tags),
          row.updatedAt,
          ordinal
        ])
        break
      case 'activity':
        activityValues.push([
          row.id,
          row.category,
          row.name,
          row.date,
          row.place,
          row.count,
          row.unit,
          row.updatedAt,
          ordinal
        ])
        break
      case 'visit':
        visitValues.push([
          row.id,
          row.category,
          row.personId,
          row.date,
          row.visitor,
          row.method,
          row.outcome,
          row.note ?? '',
          row.updatedAt,
          ordinal
        ])
        break
    }
  })
  if (personValues.length > 0) {
    await conn.query(
      `INSERT INTO persons
        (id, name, sex, age, place, photo, national_id, current_address, school, school_class,
         teacher_phone, guardian_phone, unit, care, active, tags, updated_at, ordinal)
       VALUES ?`,
      [personValues]
    )
  }
  if (activityValues.length > 0) {
    await conn.query(
      `INSERT INTO activities (id, category, name, date, place, count, unit, updated_at, ordinal)
       VALUES ?`,
      [activityValues]
    )
  }
  if (visitValues.length > 0) {
    await conn.query(
      `INSERT INTO visits (id, category, person_id, date, visitor, method, outcome, note, updated_at, ordinal)
       VALUES ?`,
      [visitValues]
    )
  }

  const state = db.workflow ?? {
    alerts: [],
    tasks: [],
    notifications: [],
    staff: initialStaff()
  }
  const alertValues = state.alerts.map((alert, ordinal) => [
    alert.id,
    alert.source.department,
    alert.source.recordId,
    alert.category,
    alert.level,
    alert.time,
    alert.place ?? '',
    alert.personId,
    alert.identityStatus,
    alert.createdAt,
    alert.updatedAt,
    JSON.stringify(alert),
    ordinal
  ])
  if (alertValues.length > 0) {
    await conn.query(
      `INSERT INTO workflow_alerts
        (id, source_department, source_record_id, category, level, time, place, person_id,
         identity_status, created_at, updated_at, doc, ordinal)
       VALUES ?`,
      [alertValues]
    )
  }
  const taskValues = state.tasks.map((task, ordinal) => [
    task.id,
    task.alertId,
    task.state,
    task.unit,
    task.assigneeId,
    task.dueDate,
    JSON.stringify(task),
    ordinal
  ])
  if (taskValues.length > 0) {
    await conn.query(
      `INSERT INTO workflow_tasks
        (id, alert_id, state, unit, assignee_id, due_date, doc, ordinal)
       VALUES ?`,
      [taskValues]
    )
  }
  const notificationValues = (state.notifications ?? []).map((item, ordinal) => [
    item.id,
    JSON.stringify(item),
    ordinal
  ])
  if (notificationValues.length > 0) {
    await conn.query(
      'INSERT INTO workflow_notifications (id, doc, ordinal) VALUES ?',
      [notificationValues]
    )
  }
  const staff = state.staff ?? initialStaff()
  const staffValues = staff.map((member, ordinal) => [
    member.id,
    member.name,
    member.role,
    member.unit ?? null,
    ordinal
  ])
  if (staffValues.length > 0) {
    await conn.query(
      'INSERT INTO workflow_staff (id, name, role, unit, ordinal) VALUES ?',
      [staffValues]
    )
  }

  if (db.questionnaire) {
    await conn.query(
      'INSERT INTO questionnaire_state (id, doc, updated_at) VALUES (1, ?, ?)',
      [JSON.stringify(db.questionnaire), new Date()]
    )
  }

  if (db.screenData) {
    await conn.query('INSERT INTO screen_data_state (id, doc, updated_at) VALUES (1, ?, ?)', [JSON.stringify(db.screenData), new Date()])
  }

  const initialized = options.initialized === false ? 0 : 1
  const now = new Date()
  await conn.query(
    `INSERT INTO business_meta (id, revision, next_seq, initialized, updated_at)
     VALUES (1, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       revision = ?, next_seq = ?, initialized = ?, updated_at = ?`,
    [options.revision, db.next, initialized, now, options.revision, db.next, initialized, now]
  )
}

export async function bumpRevisionOnly(conn: DbConnection, revision: number) {
  const now = new Date()
  await conn.query(
    `INSERT INTO business_meta (id, revision, next_seq, initialized, updated_at)
     VALUES (1, ?, 1, 1, ?)
     ON DUPLICATE KEY UPDATE revision = ?, updated_at = ?`,
    [revision, now, revision, now]
  )
}

export async function countBusinessRows(conn: Pick<DbPool, 'query'> | DbConnection) {
  const [rows] = await conn.query<
    (RowDataPacket & { persons: number; activities: number; visits: number; alerts: number })[]
  >(
    `SELECT
       (SELECT COUNT(*) FROM persons) AS persons,
       (SELECT COUNT(*) FROM activities) AS activities,
       (SELECT COUNT(*) FROM visits) AS visits,
       (SELECT COUNT(*) FROM workflow_alerts) AS alerts`
  )
  return rows[0]
}

export type { ResultSetHeader }
