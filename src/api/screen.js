/**
 * 大屏只读接入共享 API（口径依据 .scratch/shared-backend-mysql/spec.md）
 *
 * 只接后台实体能准确支持的统计，其余指标和历史趋势在界面保持“演示数据”标注：
 *   - 人员：重点人员按关注标签去重计数（一人多标签分别计入各标签）
 *   - 宣教活动：场次数与覆盖人次（同一人参加两场记两人次）
 *   - 走访：走访记录次数
 *   - 预警：流水列表、近 7 日条数、待处置条数
 * 后台没有全量人口、旧细分口径、历史快照与地图坐标，这些继续使用静态演示数据。共享明细仅随概览发给平台管理员，且只含脱敏重点人员、活动和走访列。
 *
 * 请求约定：
 *   - 两个只读接口 GET /api/screen/overview、GET /api/screen/alerts，同源 Cookie（credentials: 'same-origin'）。
 *   - 大屏接口需要已登录的测试账号会话（同源 Cookie）；未登录返回 401，由调用方回退演示数据或引导登录。
 *   - 平台管理员的概览包含同一快照的脱敏业务明细，不含完整人员姓名、档案编号或来源记录。
 *   - 任一字段缺失、为 null 或类型不符时，只让该指标回退为演示数据，不影响其他字段。
 *
 * 规范化后的接口结构：
 *
 *   GET /api/screen/overview
 *   {
 *     "generatedAt": "2026-04-06T03:00:00.000Z",
 *     "demo": true,
 *     "people": {
 *       "total": 24,                                          // 启用中的重点人员总数（人员去重）
 *       "byTag": { "防性侵": 12, "防犯罪": 8, "防自杀": 5, "其他": 3 }
 *     },
 *     "activities": {
 *       "count": 6,                                           // 宣教活动场次
 *       "participants": 320,                                  // 覆盖人次
 *       "byCategory": { "防性侵": { "count": 4, "participants": 260 } }
 *     },
 *     "visits": {
 *       "count": 18,                                          // 走访记录次数
 *       "byCategory": { "防犯罪": 6, "防自杀": 3 }
 *     },
 *     "alerts": { "total": 19, "lastHour": 4, "last7Days": 12, "pending": 7 }
 *   }
 *
 *   GET /api/screen/alerts
 *   {
 *     "generatedAt": "2026-04-06T03:00:00.000Z",
 *     "demo": true,
 *     "total": 19, "lastHour": 4, "last7Days": 12, "pending": 7,
 *     "alerts": [
 *       {
 *         "id": "YJ-1", "no": "YJ-202609-0001",
 *         "category": "防性侵", "type": "旅馆混住登记",
 *         "level": "高风险", "status": "待评估", "pending": true,
 *         "createdAt": "2026-04-06T02:57:00.000Z", "place": "松阳县西屏街道", "unit": "县公安局"
 *       }
 *     ]
 *   }
 *
 * 上述字段名同时接受常见别名（tags/byCategory/count/participants/lastHour 等），
 * 标签既可用中文名也可用维度键 sex/crime/sui/other，以降低服务端逐步接入时的耦合。
 * 界面按维度展示的指标（各专题的关注人员、宣教活动、走访）依赖 byTag / byCategory，
 * 顶层 total 等总量字段会被规范化保留，但不会冒充单一维度的数值。
 */
import { automaticScreenKeys } from '../../shared/screen-data.ts'

export const OVERVIEW_URL = '/api/screen/overview'
export const ALERTS_URL = '/api/screen/alerts'
/** 未登录时的后台登录入口（部署默认 /admin/，如分开部署可用 VITE_ADMIN_LOGIN_URL 覆盖） */
export const ADMIN_LOGIN_URL =
  import.meta.env?.VITE_ADMIN_LOGIN_URL || '/admin/#/login?redirect=%2F'
/** 大屏轮询间隔：30 秒 */
export const POLL_MS = 30000
const TIMEOUT_MS = 10000

/* 后台关注标签（可多选）与大屏业务维度键的对应关系 */
const TAG_ALIASES = {
  防性侵: 'sex',
  性侵: 'sex',
  sex: 'sex',
  sexual: 'sex',
  preventionSexual: 'sex',
  防犯罪: 'crime',
  犯罪: 'crime',
  crime: 'crime',
  防自杀: 'sui',
  自杀: 'sui',
  sui: 'sui',
  suicide: 'sui',
  其他: 'other',
  other: 'other',
}
const DIM_ICONS = {
  sex: 'i-shield-heart',
  crime: 'i-shield-alert',
  sui: 'i-heart-pulse',
  other: 'i-dots',
}
const LEVEL_CLASS = { 高风险: 'r', 中风险: 'y', 低风险: 'b' }
/* 预警评估/任务办理状态里仍待处理的关键字，仅在没有显式 pending 字段时作为兜底推断 */
const PENDING_STATUS = /待|未结|未完成|办理中|处置中|pending|open/i

function pick(source, ...keys) {
  if (!source || typeof source !== 'object') return undefined
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null) return source[key]
  }
  return undefined
}
function countOf(...candidates) {
  for (const value of candidates) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return null
}
function textOf(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}
function unwrap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
  const inner = pick(raw, 'data', 'result', 'payload')
  if (inner && typeof inner === 'object' && !Array.isArray(inner)) return { ...raw, ...inner }
  return raw
}
function tagKey(raw) {
  if (typeof raw !== 'string') return null
  const name = raw.trim()
  return TAG_ALIASES[name] ?? TAG_ALIASES[name.replace(/\s+/g, '')] ?? null
}
/* 人员按标签去重计数：{ 防性侵: 12 } | { sex: 12 } | [{ tag, count }] */
function tagCounts(value) {
  const out = {}
  if (Array.isArray(value)) {
    for (const item of value) {
      const key = tagKey(pick(item, 'tag', 'name', 'category', 'key'))
      const n = countOf(pick(item, 'count', 'total', 'value', 'people'))
      if (key && n != null) out[key] = n
    }
    return out
  }
  if (!value || typeof value !== 'object') return out
  for (const [rawName, rawValue] of Object.entries(value)) {
    const key = tagKey(rawName)
    if (!key) continue
    const n =
      rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)
        ? countOf(pick(rawValue, 'count', 'total', 'value', 'people'))
        : countOf(rawValue)
    if (n != null) out[key] = n
  }
  return out
}
/* 宣教活动按业务维度的场次与人次：{ 防性侵: { count, participants } } */
function activityCounts(value) {
  const out = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [rawName, rawValue] of Object.entries(value)) {
    const key = tagKey(rawName)
    if (!key) continue
    const entry = {}
    if (rawValue && typeof rawValue === 'object') {
      const count = countOf(pick(rawValue, 'count', 'sessions', 'sessionCount', 'times', 'total'))
      const participants = countOf(
        pick(rawValue, 'participants', 'people', 'attendance', 'headcount', 'personTimes', 'covered'),
      )
      if (count != null) entry.count = count
      if (participants != null) entry.participants = participants
    } else {
      const count = countOf(rawValue)
      if (count != null) entry.count = count
    }
    if (Object.keys(entry).length) out[key] = entry
  }
  return out
}
/* 走访次数按业务维度：{ 防犯罪: 6 } | { crime: { count: 6 } } */
function visitCounts(value) {
  const out = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [rawName, rawValue] of Object.entries(value)) {
    const key = tagKey(rawName)
    if (!key) continue
    const n =
      rawValue && typeof rawValue === 'object'
        ? countOf(pick(rawValue, 'count', 'times', 'total', 'records'))
        : countOf(rawValue)
    if (n != null) out[key] = n
  }
  return out
}
const ALERT_TIME_KEYS = ['lastHour', 'recentHour', 'recent1h', 'last1h', 'hour', 'hourly', 'hourCount']
const ALERT_WEEK_KEYS = ['last7Days', 'recent7d', 'recent7Days', 'last7d', 'week', 'weekly', 'weekCount', 'sevenDay']
const ALERT_PENDING_KEYS = ['pending', 'todo', 'pendingCount', 'unhandled', 'open']

/* 人工维护大屏数据：仅保留有限数值，自动业务统计字段永远不能由人工值覆盖 */
const AUTO_KEYS = new Set(automaticScreenKeys)
function normalizeManualData(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const values = value.values
  if (!values || typeof values !== 'object' || Array.isArray(values)) return null
  const out = {}
  for (const [key, raw] of Object.entries(values)) {
    if (AUTO_KEYS.has(key)) continue
    if (typeof raw === 'number' && Number.isFinite(raw)) out[key] = raw
  }
  return { values: out, updatedAt: textOf(value.updatedAt) ?? '' }
}

export function normalizeOverview(input) {
  const raw = unwrap(input) ?? {}
  const people = pick(raw, 'people', 'persons', 'person', 'population')
  const activities = pick(raw, 'activities', 'activity', 'education')
  const visits = pick(raw, 'visits', 'visit', 'visitRecords')
  const alerts = pick(raw, 'alerts', 'alert', 'warnings')
  const peopleObj = people && typeof people === 'object' ? people : {}
  const activityObj = activities && typeof activities === 'object' ? activities : {}
  const visitObj = visits && typeof visits === 'object' ? visits : {}
  const alertObj = alerts && typeof alerts === 'object' ? alerts : {}
  return {
    generatedAt: textOf(pick(raw, 'generatedAt', 'updatedAt', 'asOf', 'time')),
    /* 服务端投影默认为合成演示数据，只有显式 demo:false 时才不标注“合成演示” */
    demo: raw.demo !== false,
    people: {
      total: countOf(pick(peopleObj, 'total', 'count', 'all')),
      active: countOf(pick(peopleObj, 'active', 'activeCount', 'enabled')),
      byTag: tagCounts(pick(peopleObj, 'byTag', 'byTags', 'tags', 'tagCounts', 'counts', 'byCategory')),
    },
    activities: {
      count: countOf(
        pick(activityObj, 'count', 'sessions', 'sessionCount', 'times', 'total'),
        activities,
      ),
      participants: countOf(
        pick(
          activityObj,
          'participants',
          'people',
          'attendance',
          'headcount',
          'personTimes',
          'covered',
          'participantCount',
        ),
      ),
      byCategory: activityCounts(pick(activityObj, 'byCategory', 'categories', 'byTag', 'byDimension')),
    },
    visits: {
      count: countOf(pick(visitObj, 'count', 'times', 'total', 'records'), visits),
      byCategory: visitCounts(pick(visitObj, 'byCategory', 'categories', 'byTag', 'byDimension')),
    },
    alerts: {
      total: countOf(pick(alertObj, 'total', 'count', 'all')),
      lastHour: countOf(pick(alertObj, ...ALERT_TIME_KEYS)),
      last7Days: countOf(pick(alertObj, ...ALERT_WEEK_KEYS)),
      pending: countOf(pick(alertObj, ...ALERT_PENDING_KEYS)),
    },
    details: raw.details ?? null,
    manualData: normalizeManualData(pick(raw, 'manualData')),
  }
}

/* 单条共享预警 → 大屏流水行（脱敏投影：保留编号/维度/类型/等级/状态/时间/单位，不含人员身份与坐标） */
function normalizeAlert(item, index) {
  if (!item || typeof item !== 'object') return null
  const typeObj = item.type && typeof item.type === 'object' ? item.type : null
  const cat = tagKey(
    pick(item, 'category', 'dimension', 'dim', 'tag', 'cat') ??
      pick(typeObj, 'cat', 'category', 'key'),
  )
  const name =
    textOf(pick(item, 'typeName', 'name', 'title', 'type') ?? pick(typeObj, 'name')) ?? '预警'
  const status = textOf(pick(item, 'status', 'state', 'evaluationStatus', 'stage')) ?? ''
  const level = textOf(pick(item, 'level', 'riskLevel', 'lv')) ?? ''
  const pendingRaw = pick(item, 'pending', 'unhandled', 'open')
  /* 后台预警的 time 为触发时间，优先于 createdAt（登记时间） */
  const time = pick(item, 'time', 'triggeredAt', 'occurredAt', 'createdAt', 'at', 't')
  const parsed = time == null ? null : new Date(time)
  const t = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null
  const uidRaw = pick(item, 'uid')
  const idRaw = pick(item, 'id', 'alertId', 'no', 'code')
  return {
    uid: Number.isFinite(Number(uidRaw)) ? Number(uidRaw) : -(index + 1),
    live: true,
    id: idRaw == null ? '' : String(idRaw),
    no: textOf(pick(item, 'no', 'code', 'number', 'alertNo')) ?? '',
    type: { cat, name, icon: DIM_ICONS[cat] ?? 'i-dots', path: null, desc: null },
    town: { n: textOf(pick(item, 'town', 'townName', 'street', 'area')) ?? '' },
    place: textOf(pick(item, 'place', 'location')) ?? '',
    spot: '',
    lv: [level || '—', LEVEL_CLASS[level] ?? 'b'],
    unit: textOf(pick(item, 'unit', 'dept', 'department', 'sourceDept')) ?? '',
    status,
    pending: typeof pendingRaw === 'boolean' ? pendingRaw : PENDING_STATUS.test(status),
    t,
  }
}

export function normalizeAlerts(input) {
  const raw = unwrap(input)
  const meta = Array.isArray(raw) ? {} : (raw ?? {})
  const source = Array.isArray(raw)
    ? raw
    : (pick(raw, 'alerts', 'items', 'list', 'records', 'rows') ?? [])
  const alerts = (Array.isArray(source) ? source : [])
    .map((item, index) => normalizeAlert(item, index))
    .filter(Boolean)
    .sort((a, b) => (b.t?.getTime() ?? 0) - (a.t?.getTime() ?? 0))
  return {
    generatedAt: textOf(pick(meta, 'generatedAt', 'updatedAt', 'asOf', 'time')),
    demo: meta.demo !== false,
    total: countOf(pick(meta, 'total', 'count')),
    lastHour: countOf(pick(meta, ...ALERT_TIME_KEYS)),
    last7Days: countOf(pick(meta, ...ALERT_WEEK_KEYS)),
    pending: countOf(pick(meta, ...ALERT_PENDING_KEYS)),
    alerts,
  }
}

async function getJson(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      method: 'GET',
      /* 同源 Cookie；接口要求已登录会话，未登录 401 由调用方降级为演示数据 */
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) {
      const error = new Error(
        response.status === 401 ? '需要登录后台（会话未建立或已过期）' : `HTTP ${response.status}`,
      )
      error.status = response.status
      throw error
    }
    /* 静态托管时 /api/* 可能回退到 index.html，JSON 解析失败由调用方降级为演示数据 */
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchScreenOverview() {
  return normalizeOverview(await getJson(OVERVIEW_URL))
}

export async function fetchScreenAlerts() {
  return normalizeAlerts(await getJson(ALERTS_URL))
}
