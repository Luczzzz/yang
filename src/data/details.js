import { DM_POOL, dmPick, dmRand } from './demoPool.js'
import { metricValue, dashboardData } from './metrics.js'
export const DM_COLS = {
  person: ['姓名', '性别', '年龄', '类别', '户籍地', '管控状态', '更新时间'],
  event: ['时间', '事项', '地点', '责任单位', '状态', '更新时间'],
  activity: ['日期', '活动名称', '地点', '覆盖人数', '组织单位'],
  visit: ['日期', '走访对象', '走访人', '方式', '走访情况'],
}
const DM_MAP = {
  'basic.totalWcn': ['全量WCN人员明细', 'person'],
  'basic.local': ['生活在本地人员明细', 'person'],
  'basic.localStudent': ['生活在本地·在校学生', 'person'],
  'basic.localNonStudent': ['生活在本地·非在校人员', 'person'],
  'basic.other': ['外地生活人员明细', 'person'],
  'basic.localCrime': ['生活在本地前科人员', 'person'],
  'basic.localHousehold': ['本地户籍前科人员', 'person'],
  'basic.inflow': ['外来流入前科人员', 'person'],
  'basic.crimeStudent': ['在校学生前科人员', 'person'],
  'basic.crimeNonStudent': ['非在校前科人员', 'person'],
  'preventionSexual.total': ['性侵关注人员明细', 'person'],
  'preventionSexual.victim': ['性侵受害人名单', 'person'],
  'preventionSexual.offender': ['性侵行为人名单', 'person'],
  'preventionSexual.highRiskLove': ['高风险恋爱人员名单', 'person'],
  'preventionSexual.other': ['其他涉性侵风险人员', 'person'],
  'preventionSexual.eduTotal': ['防性侵宣教记录', 'activity'],
  'preventionSexual.eduFemale': ['女生宣教记录', 'activity'],
  'preventionSexual.eduMale': ['男生宣教记录', 'activity'],
  'preventionSexual.keyTalk': ['约谈高风险恋爱离校行为记录', 'event'],
  'preventionSexual.keyClue': ['涉未性侵风险预警核查处置记录', 'event'],
  'crime.total': ['防犯罪关注人员明细', 'person'],
  'crime.previous': ['前科人员名单', 'person'],
  'crime.theft': ['盗窃前科人员', 'person'],
  'crime.fight': ['斗殴前科人员', 'person'],
  'crime.drugs': ['吸毒前科人员', 'person'],
  'crime.prostitution': ['卖淫嫖娼前科人员', 'person'],
  'crime.idle': ['闲散人员名单', 'person'],
  'crime.dropout': ['辍学少年名单', 'person'],
  'crime.help.care': ['呵护帮教记录', 'event'],
  'crime.help.back': ['控辍保学劝返记录', 'event'],
  'crime.help.revisit': ['回访帮扶记录', 'event'],
  'crime.help.school': ['送专门学校人员', 'person'],
  'crime.visits': ['日常走访记录', 'visit'],
  'suicide.total': ['防自杀关注人员明细', 'person'],
  'suicide.education': ['教育安抚人员记录', 'person'],
  'suicide.health': ['卫健跟进行动记录', 'event'],
  'suicide.police': ['公安处置警情记录', 'event'],
  'suicide.other': ['其他高风险排除记录', 'person'],
  'suicide.activities': ['阳光心语活动记录', 'activity'],
  'suicide.participants': ['活动参与人员', 'person'],
  'suicide.support': ['高风险学生帮扶记录', 'person'],
  'suicide.jointDisp': ['排摸联动处置记录', 'event'],
  'suicide.visits': ['防自杀日常走访记录', 'visit'],
  'other.localIn': ['本地入所监测记录', 'person'],
  'other.baseIn': ['底库入所监测记录', 'person'],
}
export const DM_ST = {
  person: [
    ['重点关注', 'r'],
    ['跟进中', 'y'],
    ['在册管控', 'b'],
    ['已化解', 'g'],
  ],
  event: [
    ['已办结', 'g'],
    ['处置中', 'y'],
    ['升级关注', 'r'],
  ],
  visit: [
    ['情况正常', 'b'],
    ['存在异常', 'y'],
    ['重点关注', 'r'],
  ],
}
function dmHash(s) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h) || 7
}
function dmName(rnd) {
  return (
    dmPick(rnd, DM_POOL.surnames) +
    dmPick(rnd, DM_POOL.given) +
    (rnd() > 0.6 ? dmPick(rnd, DM_POOL.given) : '')
  )
}
function dmDate(rnd) {
  const m = rnd() > 0.45 ? 9 : 8,
    d = 1 + Math.floor(rnd() * (m === 9 ? 22 : 31))
  return '2026-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0')
}
function dmTime(rnd) {
  return (
    String(Math.floor(rnd() * 24)).padStart(2, '0') + ':' + String(Math.floor(rnd() * 60)).padStart(2, '0')
  )
}
function dmTagOf(title) {
  return title.replace(/(明细|名单|记录|人员|信息)/g, '') || '重点关注'
}
/* 本地=丽水松阳；特定指标全本地/全外地，其余按比例混合 */
const DM_ALL_LOCAL = [
  'basic.local',
  'basic.localStudent',
  'basic.localNonStudent',
  'basic.localCrime',
  'basic.localHousehold',
  'basic.crimeStudent',
  'basic.crimeNonStudent',
]
const DM_ALL_OUT = ['basic.inflow', 'basic.other']
function dmPlace(rnd, pk) {
  if (DM_ALL_LOCAL.indexOf(pk) >= 0) return dmPick(rnd, DM_POOL.places)
  if (DM_ALL_OUT.indexOf(pk) >= 0) return dmPick(rnd, DM_POOL.placesOut)
  return dmPick(rnd, rnd() > 0.42 ? DM_POOL.places : DM_POOL.placesOut)
}
function dmMakeRow(rnd, type, tag, path) {
  const nm = dmName(rnd),
    date = dmDate(rnd),
    tm = dmTime(rnd)
  const st = dmPick(rnd, DM_ST[type] || DM_ST.person)
  if (type === 'event')
    return [
      date + ' ' + tm,
      tag + '-' + (1001 + Math.floor(rnd() * 8999)),
      dmPlace(rnd, path),
      dmPick(rnd, DM_POOL.units),
      st,
      date + ' ' + tm,
    ]
  if (type === 'activity')
    return [
      date,
      dmPick(rnd, DM_POOL.acts),
      dmPlace(rnd, path),
      20 + Math.floor(rnd() * 280) + ' 人',
      dmPick(rnd, DM_POOL.orgs),
    ]
  if (type === 'visit')
    return [date, nm, dmPick(rnd, DM_POOL.visitors), dmPick(rnd, ['上门入户', '电话回访', '视频连线']), st]
  return [
    nm,
    rnd() > 0.5 ? '男' : '女',
    6 + Math.floor(rnd() * 12),
    tag,
    dmPlace(rnd, path),
    st,
    date + ' ' + tm,
  ]
}
function dmApplyQry(type, vals, { kw, st, sex }) {
  if (sex && type === 'person') {
    const sv = sex === 1 ? '男' : '女'
    if (vals[1] !== sv) return false
  }
  if (kw) {
    let hit = false
    for (const v of vals) {
      if (typeof v === 'string' && v.indexOf(kw) >= 0) {
        hit = true
        break
      }
    }
    if (!hit) return false
  }
  if (st > 0) {
    if (type === 'activity') {
      if (vals[4] !== DM_POOL.orgs[st - 1]) return false
    } else {
      const stl = (DM_ST[type] || DM_ST.person)[st - 1]
      if (!stl) return false
      if (!vals.some((v) => Array.isArray(v) && v[0] === stl[0])) return false
    }
  }
  return true
}

export const MANUAL_DETAIL_MESSAGE = '当前为人工维护的汇总数据，暂无明细'

export function detailFor(path, options = {}) {
  let [title, type] = Object.hasOwn(DM_MAP, path) ? DM_MAP[path] : []
  const warning = path.match(/^(preventionSexual|crime|other)\.warn\.(\d+)\.([wd])$/)
  const name = warning
    ? dashboardData[warning[1]].warn[warning[2]]?.name
    : /^suicide\.warnVisit\.[wd]$/.test(path)
      ? '异常警报诊治预警'
      : null
  if (name) {
    title = name + (path.endsWith('.w') ? ' · 预警记录' : ' · 处置记录')
    type = 'event'
  }
  if (!title) return null
  const total = metricValue(path)
  if (options.manual) {
    return { path, title, total, manual: true, message: MANUAL_DETAIL_MESSAGE }
  }
  return { path, title, type, total, tag: dmTagOf(title) }
}

export const pageSize = 10
export function detailRows(detail, page, query) {
  const { type, tag, path, total } = detail
  const start = (page - 1) * pageSize
  // 保留原页的固定种子与独立的 60 条查询样本，以便比对演示结果。
  const filtered = Boolean(query.kw || query.st || query.sex)
  const rnd = dmRand(filtered ? dmHash(path + '~f') : dmHash(path) + page * 7919)
  // 与静态稿一致，未筛选时总是展示一整页模拟记录。
  const rows = Array.from({ length: filtered ? 60 : pageSize }, () => dmMakeRow(rnd, type, tag, path))
  if (!filtered) return { rows, total, filtered }
  const hits = rows.filter((row) => dmApplyQry(type, row, query))
  return { rows: hits.slice(start, start + pageSize), total: hits.length, filtered }
}
