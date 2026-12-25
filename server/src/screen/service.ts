import type { DbPool } from '../db/pool.ts'
import { withReadSnapshot } from '../db/pool.ts'
import { AppError } from '../errors.ts'
import { categories, careStates, levels, methods, outcomes } from '../domain/model.ts'
import type { Database, Entry, Person } from '../domain/model.ts'
import type { Actor, TaskState, WorkflowAlert, WorkflowTask } from '../domain/workflow.ts'
import { isOverdueTask } from '../domain/workflow.ts'
import { loadSnapshot } from '../business/repository.ts'

const demoScreenMetrics = [
  'basic.student',
  'basic.dropout',
  'basic.returned',
  'basic.nonStudent',
  'basic.localCrime',
  'basic.serious',
  'basic.care',
  'basic.careTotal',
  'basic.specialSchool',
  'basic.specialSchoolTotal',
  'preventionSexual.eduFemale',
  'preventionSexual.eduMale',
  'preventionSexual.keyTalk',
  'preventionSexual.keyClue',
  'preventionSexual.suspectTalk',
  'preventionSexual.joint',
  'crime.dropout',
  'crime.idle',
  'crime.previous',
  'crime.help',
  'crime.link',
  'suicide.education',
  'suicide.health',
  'suicide.police',
  'suicide.other',
  'suicide.support',
  'suicide.jointDisp',
  'suicide.joint',
  'other.localIn',
  'other.baseIn',
  'trend',
  'map.coordinates'
]

const demoNotice = {
  required: true as const,
  reason:
    '人员底库、专题字段、地图坐标及历史快照未进入共享业务模型；无共享数据来源的大屏指标、历史趋势与地图点位继续使用明确标识的合成演示数据。服务端共享投影本身也仅含合成演示数据。',
  metrics: demoScreenMetrics,
  categories: ['basic', 'preventionSexual', 'crime', 'suicide', 'other', 'trend', 'mapCoordinates']
}

const activeTaskStates = new Set<TaskState>(['待分派', '办理中', '待审核'])
const taskStates: TaskState[] = ['待分派', '办理中', '待审核', '已办结', '已撤销']

function countBy<T>(items: T[], keys: readonly string[], keyOf: (item: T) => string | string[]) {
  const result: Record<string, number> = Object.fromEntries(keys.map((key) => [key, 0]))
  for (const item of items) {
    const value = keyOf(item)
    for (const key of Array.isArray(value) ? value : [value]) {
      result[key] = (result[key] ?? 0) + 1
    }
  }
  return result
}

function parseLocalTime(value: string) {
  return new Date(value.replace(' ', 'T')).getTime()
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

function countAlertsSince(alerts: WorkflowAlert[], fromMs: number, toMs: number) {
  return alerts.filter((alert) => {
    const time = parseLocalTime(alert.time)
    return Number.isFinite(time) && time >= fromMs && time <= toMs + 5 * 60 * 1000
  }).length
}

function isPerson(row: Entry): row is Person {
  return row.kind === 'person'
}

function isActivity(row: Entry): row is Extract<Entry, { kind: 'activity' }> {
  return row.kind === 'activity'
}

function isVisit(row: Entry): row is Extract<Entry, { kind: 'visit' }> {
  return row.kind === 'visit'
}

export function alertScreenState(alert: WorkflowAlert, linkedTasks: WorkflowTask[]) {
  if (alert.mergedIntoAlertId) return { status: '已合并', pending: false }
  if (alert.needsReevaluation) return { status: '待重新评估', pending: true }
  const latest = alert.evaluations.at(-1)
  if (!latest) return { status: alert.identityStatus, pending: true }
  if (latest.outcome === '无需形成任务') return { status: '无需形成任务', pending: false }
  if (linkedTasks.length === 0) return { status: '处置中', pending: true }
  if (linkedTasks.some((task) => activeTaskStates.has(task.state))) {
    return { status: '处置中', pending: true }
  }
  if (linkedTasks.every((task) => task.state === '已办结')) {
    return { status: '已办结', pending: false }
  }
  if (linkedTasks.every((task) => task.state === '已撤销')) {
    return { status: '已撤销', pending: false }
  }
  return { status: '已办结', pending: false }
}

function alertFacts(db: Database) {
  const alerts = db.workflow?.alerts ?? []
  const tasks = db.workflow?.tasks ?? []
  const tasksByAlert = new Map<string, WorkflowTask[]>()
  for (const task of tasks) {
    const list = tasksByAlert.get(task.alertId) ?? []
    list.push(task)
    tasksByAlert.set(task.alertId, list)
  }
  return alerts.map((alert) => {
    const linked = tasksByAlert.get(alert.id) ?? []
    return { alert, linked, ...alertScreenState(alert, linked) }
  })
}

function maskedName(name: string) {
  const chars = Array.from(name.trim())
  return chars.length > 1 ? `${chars[0]}**` : '**'
}

export function buildScreenOverview(db: Database, nowMs = Date.now(), actor?: Actor) {
  const persons = db.rows.filter(isPerson)
  const activePersons = persons.filter((person) => person.active)
  const activities = db.rows.filter(isActivity)
  const visits = db.rows.filter(isVisit)
  const alerts = db.workflow?.alerts ?? []
  const tasks = db.workflow?.tasks ?? []
  const facts = alertFacts(db)

  // 与汇总使用同一快照。只为有档案查看权的账号提供脱敏列，不传播完整业务对象。
  function businessDetails() {
    if (actor?.role !== 'platform_admin') return null
    const member = (db.workflow?.staff ?? []).find(item => item.id === actor.id)
    if (!member || member.name !== actor.name || member.role !== actor.role || member.role !== 'platform_admin') {
      throw new AppError(403, 'forbidden', '账号身份与人员目录不一致')
    }
    const names = new Map(persons.map(person => [person.id, maskedName(person.name)]))
    return {
      people: activePersons.map(({ name, sex, age, unit, care, tags }) => ({
        maskedName: maskedName(name), sex, age, unit, care, tags
      })),
      activities: activities.filter(a => a.category === '防性侵' || a.category === '防自杀')
        .map(({ category, name, date, unit, count }) => ({ category, name, date, unit, count })),
      visits: visits.filter(v => v.category === '防自杀')
        .map(({ personId, category, date, method, outcome }) => ({
          maskedName: names.get(personId) ?? '—', category, date, method, outcome
        }))
    }
  }

  const byCare: Record<string, number> = Object.fromEntries(careStates.map((state) => [state, 0]))
  const byUnit: Record<string, number> = {}
  for (const person of activePersons) {
    byCare[person.care] = (byCare[person.care] ?? 0) + 1
    byUnit[person.unit] = (byUnit[person.unit] ?? 0) + 1
  }

  const activityByCategory: Record<string, { count: number; participants: number }> = {}
  for (const category of categories) activityByCategory[category] = { count: 0, participants: 0 }
  for (const activity of activities) {
    const bucket = (activityByCategory[activity.category] ??= { count: 0, participants: 0 })
    bucket.count += 1
    bucket.participants += activity.count
  }

  const visitByCategory: Record<string, number> = Object.fromEntries(categories.map((c) => [c, 0]))
  const visitByMethod: Record<string, number> = Object.fromEntries(methods.map((m) => [m, 0]))
  const visitByOutcome: Record<string, number> = Object.fromEntries(outcomes.map((o) => [o, 0]))
  const visitedPersons = new Set<string>()
  for (const visit of visits) {
    visitedPersons.add(visit.personId)
    visitByCategory[visit.category] = (visitByCategory[visit.category] ?? 0) + 1
    visitByMethod[visit.method] = (visitByMethod[visit.method] ?? 0) + 1
    visitByOutcome[visit.outcome] = (visitByOutcome[visit.outcome] ?? 0) + 1
  }

  const hourAgo = nowMs - 60 * 60 * 1000
  const weekAgo = nowMs - WEEK_MS
  const lastHour = countAlertsSince(alerts, hourAgo, nowMs)
  const last7Days = countAlertsSince(alerts, weekAgo, nowMs)
  const pending = facts.filter((fact) => fact.pending).length
  const evaluatedNoTask = alerts.filter(
    (alert) => alert.evaluations.at(-1)?.outcome === '无需形成任务'
  ).length
  const evaluatedWithTask = alerts.filter(
    (alert) => alert.evaluations.at(-1)?.outcome === '形成任务'
  ).length
  const taskByState: Record<string, number> = Object.fromEntries(taskStates.map((state) => [state, 0]))
  for (const task of tasks) taskByState[task.state] = (taskByState[task.state] ?? 0) + 1

  return {
    generatedAt: new Date(nowMs).toISOString(),
    source: 'shared-business-data' as const,
    // 大屏通用投影：字段名与 src/api/screen.js 规范化后的结构一致
    demo: true,
    demoNotice,
    details: businessDetails(),
    manualData: db.screenData
      ? { values: db.screenData.values, updatedAt: db.screenData.updatedAt }
      : null,
    people: {
      total: activePersons.length,
      active: activePersons.length,
      all: persons.length,
      inactive: persons.length - activePersons.length,
      byTag: countBy(activePersons, categories, (person) => [...new Set(person.tags)]),
      byCare,
      byUnit
    },
    activities: {
      count: activities.length,
      participants: activities.reduce((total, activity) => total + activity.count, 0),
      byCategory: activityByCategory
    },
    visits: {
      count: visits.length,
      distinctPersons: visitedPersons.size,
      byCategory: visitByCategory,
      byMethod: visitByMethod,
      byOutcome: visitByOutcome
    },
    alerts: {
      total: alerts.length,
      lastHour,
      last7Days,
      pending,
      byCategory: countBy(alerts, categories, (alert) => alert.category),
      byLevel: countBy(alerts, levels, (alert) => alert.level),
      byIdentityStatus: countBy(alerts, ['待核实', '待评估', '身份无法确认'], (a) => a.identityStatus),
      evaluatedNoTask,
      evaluatedWithTask,
      needsReevaluation: alerts.filter((alert) => Boolean(alert.needsReevaluation)).length,
      mergedMain: alerts.filter((alert) => (alert.mergedAlertIds?.length ?? 0) > 0).length,
      mergedIntoOther: alerts.filter((alert) => Boolean(alert.mergedIntoAlertId)).length
    },
    tasks: {
      total: tasks.length,
      byState: taskByState,
      overdue: tasks.filter((task) => isOverdueTask(task, nowMs)).length
    },
    demoMetrics: demoScreenMetrics
  }
}

export function buildScreenAlerts(db: Database, nowMs = Date.now()) {
  const facts = alertFacts(db)
  const hourAgo = nowMs - 60 * 60 * 1000
  const items = facts
    .map(({ alert, linked, status, pending }) => {
      const latest = alert.evaluations.at(-1)
      const byState: Record<string, number> = Object.fromEntries(taskStates.map((s) => [s, 0]))
      for (const task of linked) byState[task.state] = (byState[task.state] ?? 0) + 1
      const units = [...new Set(linked.map((task) => task.unit).filter(Boolean))]
      return {
        id: alert.id,
        no: alert.id,
        time: alert.time,
        category: alert.category,
        level: alert.level,
        place: alert.place,
        status,
        pending,
        identityStatus: alert.identityStatus,
        evaluationOutcome: latest?.outcome ?? null,
        needsReevaluation: Boolean(alert.needsReevaluation),
        merged: Boolean(alert.mergedIntoAlertId),
        mergedChildren: alert.mergedAlertIds?.length ?? 0,
        taskCount: linked.length,
        taskStates: byState,
        unit: units.join('、')
      }
    })
    .sort((a, b) => {
      const diff = parseLocalTime(b.time) - parseLocalTime(a.time)
      return diff !== 0 ? diff : b.id.localeCompare(a.id)
    })
  const weekAgo = nowMs - WEEK_MS
  const alertList = facts.map((fact) => fact.alert)
  const lastHour = countAlertsSince(alertList, hourAgo, nowMs)
  const last7Days = countAlertsSince(alertList, weekAgo, nowMs)
  const pending = facts.filter((fact) => fact.pending).length
  return {
    generatedAt: new Date(nowMs).toISOString(),
    source: 'shared-business-data' as const,
    demo: true,
    demoNotice,
    total: items.length,
    lastHour,
    last7Days,
    pending,
    alerts: items
  }
}

async function loadShared(pool: DbPool) {
  return withReadSnapshot(pool, async (conn) => {
    const { db, meta } = await loadSnapshot(conn)
    if (!meta.initialized) {
      throw new AppError(503, 'not_initialized', '共享业务数据尚未初始化')
    }
    return { db, meta }
  })
}

export async function getScreenOverview(pool: DbPool, nowMs = Date.now(), actor?: Actor) {
  const { db, meta } = await loadShared(pool)
  return { ...buildScreenOverview(db, nowMs, actor), revision: meta.revision }
}

export async function getScreenAlerts(pool: DbPool, nowMs = Date.now()) {
  const { db, meta } = await loadShared(pool)
  return { ...buildScreenAlerts(db, nowMs), revision: meta.revision }
}
