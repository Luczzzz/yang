export const alertTypes = {
  防性侵: ['旅馆混住登记', '频繁出入娱乐场所', '深夜前科同行'],
  防犯罪: ['异常聚集', '频繁出入娱乐场所', '深夜前科同行'],
  防自杀: ['异常就诊预警'],
  其他: ['流入预警', '出圈预警', '本区预警']
}
export type Category = keyof typeof alertTypes
export const categories = Object.keys(alertTypes) as Category[]
export const units = [
  '县公安局',
  '县教育局',
  '县妇联',
  '西屏街道办',
  '辖区派出所',
  '社区网格站',
  '县民政局',
  '团县委'
]
export const levels = ['高风险', '中风险', '低风险'] as const
export type RiskLevel = (typeof levels)[number]
export const stages = ['待处置', '处置中', '已办结'] as const
export const careStates = ['重点关注', '跟进中', '在册管控', '已化解'] as const
export const methods = ['上门入户', '电话回访', '视频连线'] as const
export const outcomes = ['情况正常', '存在异常', '重点关注'] as const

type Base = { id: string; updatedAt: string; category: Category }
export type Person = Base & {
  kind: 'person'
  name: string
  sex: '男' | '女'
  age: number
  place: string
  unit: string
  care: (typeof careStates)[number]
  active: boolean
}
export type Log = { at: string; stage: (typeof stages)[number]; unit: string; note: string }
export type Alert = Base & {
  kind: 'alert'
  personId: string
  type: string
  level: (typeof levels)[number]
  time: string
  place: string
  unit: string
  stage: Log['stage']
  logs: Log[]
}
export type Activity = Base & {
  kind: 'activity'
  name: string
  date: string
  place: string
  count: number
  unit: string
}
export type Visit = Base & {
  kind: 'visit'
  personId: string
  date: string
  visitor: string
  method: (typeof methods)[number]
  outcome: (typeof outcomes)[number]
  note: string
}
export type Entry = Person | Alert | Activity | Visit
export type Kind = Entry['kind']
export const labels = { person: '人员档案', alert: '预警', activity: '宣教活动', visit: '走访记录' }
const prefixes = { person: 'RY', alert: 'YJ', activity: 'HD', visit: 'ZF' }
export function localTime(ms = Date.now()) {
  const d = new Date(ms)
  return new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' ')
}
export function draft(kind: Kind, now = localTime()): Entry {
  const base: Base = { id: '', updatedAt: now, category: '防性侵' }
  const date = now.slice(0, 10)
  switch (kind) {
    case 'person':
      return {
        ...base,
        kind,
        name: '',
        sex: '女',
        age: 12,
        place: '',
        unit: '',
        care: '跟进中',
        active: true
      }
    case 'alert':
      return {
        ...base,
        kind,
        personId: '',
        type: alertTypes[base.category][0],
        level: '中风险',
        time: now,
        place: '',
        unit: '',
        stage: '待处置',
        logs: []
      }
    case 'activity':
      return { ...base, kind, date, name: '', place: '', count: 1, unit: '' }
    case 'visit':
      return {
        ...base,
        kind,
        date,
        personId: '',
        visitor: '',
        method: '上门入户',
        outcome: '情况正常',
        note: ''
      }
  }
}

export function hours(level: Alert['level']) {
  return level === '高风险' ? 2 : 24
}
export function deadline(row: Alert) {
  return new Date(row.time.replace(' ', 'T')).getTime() + hours(row.level) * 3600000
}
export function status(row: Entry) {
  switch (row.kind) {
    case 'alert':
      return row.stage
    case 'person':
      return row.active ? '启用' : '停用'
    case 'visit':
      return row.outcome
    case 'activity':
      return row.unit
  }
}

export type Database = {
  next: number
  rows: Entry[]
  workflow?: import('./workflow').WorkflowState
}
export function validate(row: Entry, db: Database, previous?: Entry) {
  if (!categories.includes(row.category)) throw Error('请选择业务维度')
  if ('unit' in row && !row.unit.trim()) throw Error('请选择单位')
  if ('place' in row && !row.place.trim()) throw Error('请填写地点或户籍地')
  if ('name' in row && !row.name.trim())
    throw Error(row.kind === 'person' ? '请填写姓名' : '请填写活动名称')
  if ('date' in row && !row.date) throw Error('请选择日期')
  if ('personId' in row) {
    const person = db.rows.find((p) => p.id === row.personId)
    const retained = previous && 'personId' in previous && previous.personId === row.personId
    if (person?.kind !== 'person' || (!person.active && !retained))
      throw Error('请选择启用中的人员档案')
  }
  switch (row.kind) {
    case 'person':
      if (!Number.isInteger(row.age) || row.age < 0 || row.age > 17)
        throw Error('年龄应为 0 至 17 的整数')
      break
    case 'alert':
      if (!alertTypes[row.category].includes(row.type)) throw Error('请选择对应的预警类型')
      if (!row.time || !Number.isFinite(deadline(row))) throw Error('请选择触发时间')
      break
    case 'activity':
      if (!Number.isInteger(row.count) || row.count < 1) throw Error('覆盖人次应为正整数')
      break
    case 'visit':
      if (!row.visitor.trim()) throw Error('请填写走访人')
  }
}

export function save(db: Database, input: Entry, now = localTime()) {
  const previous = db.rows.find((r) => r.id === input.id)
  if (input.id && previous?.kind !== input.kind) throw Error('记录已变化，请刷新后再试')
  validate(input, db, previous)
  const id = previous?.id || `${prefixes[input.kind]}-${db.next++}`
  const row = { ...input, id, updatedAt: now }
  if (row.kind === 'alert') {
    const old = previous?.kind === 'alert' ? previous : undefined
    row.stage = old?.stage ?? '待处置'
    row.logs = old?.logs.slice() ?? []
    if (!old || old.unit !== row.unit) {
      row.logs.push({
        at: now,
        stage: row.stage,
        unit: row.unit,
        note: old ? `责任单位由${old.unit}变更为${row.unit}` : '登记预警并指派责任单位'
      })
    }
  }
  if (row.kind === 'person') row.active = previous?.kind === 'person' ? previous.active : true
  db.rows = [row, ...db.rows.filter((r) => r.id !== id)]
  return row
}

export function handleAlert(
  db: Database,
  id: string,
  unit: string,
  note: string,
  advance: boolean,
  now = localTime()
) {
  const row = db.rows.find((r) => r.id === id)
  if (row?.kind !== 'alert' || row.stage === '已办结') throw Error('该预警无法继续处置')
  if (!unit.trim() || !note.trim()) throw Error('请选择责任单位并填写处置说明')
  if (advance) row.stage = row.stage === '待处置' ? '处置中' : '已办结'
  row.unit = unit
  row.updatedAt = now
  row.logs.push({ at: now, stage: row.stage, unit, note: note.trim() })
}

export function toggleOrDelete(db: Database, id: string) {
  const row = db.rows.find((r) => r.id === id)
  if (row?.kind === 'person') {
    row.active = !row.active
    row.updatedAt = localTime()
  } else if (row?.kind === 'visit' || row?.kind === 'activity') {
    db.rows = db.rows.filter((r) => r.id !== id)
  } else throw Error('只能删除活动或走访记录')
}
