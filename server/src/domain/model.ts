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
export const careStates = ['重点关注', '跟进中', '在册管控', '已化解'] as const
export const methods = ['上门入户', '电话回访', '视频连线'] as const
export const outcomes = ['情况正常', '存在异常', '重点关注'] as const

type Base = { id: string; updatedAt: string }
export type Person = Base & {
  kind: 'person'
  tags: Category[]
  name: string
  sex: '男' | '女'
  age: number
  place: string
  photo?: string
  nationalId: string
  currentAddress?: string
  school?: string
  schoolClass?: string
  teacherPhone?: string
  guardianPhone?: string
  unit: string
  care: (typeof careStates)[number]
  active: boolean
}
export type Activity = Base & {
  category: Category
  kind: 'activity'
  name: string
  date: string
  place: string
  count: number
  unit: string
}
export type Visit = Base & {
  category: Category
  kind: 'visit'
  personId: string
  date: string
  visitor: string
  method: (typeof methods)[number]
  outcome: (typeof outcomes)[number]
  note: string
}
export type Entry = Person | Activity | Visit
export type Kind = Entry['kind']
export const labels = { person: '重点人员', activity: '宣教活动', visit: '走访记录' }
const prefixes = { person: 'RY', activity: 'HD', visit: 'ZF' }
export function localTime(ms = Date.now()) {
  const d = new Date(ms)
  return new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' ')
}
export function draft(kind: Kind, now = localTime()): Entry {
  const base: Base = { id: '', updatedAt: now }
  const date = now.slice(0, 10)
  switch (kind) {
    case 'person':
      return {
        ...base,
        kind,
        tags: ['防性侵'],
        name: '',
        sex: '女',
        age: 12,
        place: '',
        photo: '',
        nationalId: '',
        currentAddress: '',
        school: '',
        schoolClass: '',
        teacherPhone: '',
        guardianPhone: '',
        unit: '',
        care: '跟进中',
        active: true
      }
    case 'activity':
      return { ...base, kind, category: '防性侵', date, name: '', place: '', count: 1, unit: '' }
    case 'visit':
      return {
        ...base,
        kind,
        category: '防性侵',
        date,
        personId: '',
        visitor: '',
        method: '上门入户',
        outcome: '情况正常',
        note: ''
      }
  }
}
export function status(row: Entry) {
  switch (row.kind) {
    case 'person':
      return row.active ? '启用' : '停用'
    case 'visit':
      return row.outcome
    case 'activity':
      return row.unit
  }
}

export function normalizeNationalId(value: string) {
  const text = value.trim()
  return text.slice(0, -1) + text.slice(-1).toUpperCase()
}

export type Database = {
  next: number
  rows: Entry[]
  workflow?: import('./workflow.ts').WorkflowState
  questionnaire?: import('./questionnaire.ts').QuestionnaireState
  screenData?: import('../../../shared/screen-data.ts').ScreenDataState
}

export function personsByNationalId(db: Database, value: string): Person[] {
  const nationalId = normalizeNationalId(value)
  return db.rows.filter(
    (item): item is Person =>
      item.kind === 'person' && normalizeNationalId(item.nationalId ?? '') === nationalId
  )
}
export function validate(row: Entry, db: Database, previous?: Entry) {
  if (row.kind === 'person') {
    if (
      !Array.isArray(row.tags) ||
      row.tags.length === 0 ||
      row.tags.some((tag) => !categories.includes(tag))
    )
      throw Error('请至少选择一个关注标签')
  } else if (!categories.includes(row.category)) throw Error('请选择业务维度')
  if ('unit' in row && !row.unit.trim()) throw Error('请选择单位')
  if ('place' in row && !row.place.trim()) throw Error('请填写地点或户籍地')
  if ('name' in row && !row.name.trim())
    throw Error(row.kind === 'person' ? '请填写姓名' : '请填写活动名称')
  if ('date' in row && !row.date) throw Error('请选择日期')
  if ('personId' in row) {
    const person = db.rows.find((p) => p.id === row.personId)
    const retained = previous && 'personId' in previous && previous.personId === row.personId
    if (person?.kind !== 'person' || (!person.active && !retained))
      throw Error('请选择启用中的重点人员')
  }
  switch (row.kind) {
    case 'person': {
      if (!Number.isInteger(row.age) || row.age < 0 || row.age > 17)
        throw Error('年龄应为 0 至 17 的整数')
      const nationalId = normalizeNationalId(row.nationalId ?? '')
      if (!nationalId) throw Error('请填写身份证号码')
      if (!/^(\d{15}|\d{17}[\dX])$/.test(nationalId))
        throw Error('身份证号码格式不正确')
      const duplicate = personsByNationalId(db, nationalId).find(
        (item) => item.id !== previous?.id
      )
      if (duplicate) throw Error('该身份证号码已关联其他重点人员档案')
      for (const phone of [row.teacherPhone, row.guardianPhone])
        if (phone && !/^[0-9+()\-\s]{6,20}$/.test(phone)) throw Error('联系电话格式不正确')
      break
    }
    case 'activity':
      if (!Number.isInteger(row.count) || row.count < 1) throw Error('覆盖人次应为正整数')
      break
    case 'visit':
      if (!row.visitor.trim()) throw Error('请填写走访人')
      break
    default:
      throw Error('不支持的记录类型')
  }
}

export function save(db: Database, input: Entry, now = localTime()) {
  const previous = db.rows.find((r) => r.id === input.id)
  if (input.id && previous?.kind !== input.kind) throw Error('记录已变化，请刷新后再试')
  const candidate =
    input.kind === 'person'
      ? { ...input, nationalId: normalizeNationalId(input.nationalId ?? '') }
      : input
  validate(candidate, db, previous)
  const id = previous?.id || `${prefixes[input.kind]}-${db.next++}`
  const row = { ...candidate, id, updatedAt: now }
  if (row.kind === 'person') row.active = previous?.kind === 'person' ? previous.active : true
  db.rows = [row, ...db.rows.filter((r) => r.id !== id)]
  return row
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
