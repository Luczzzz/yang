import { DM_POOL, dmRand, dmPick } from './demoPool.js'
import { MAP_TOWNS } from './geography.js'
export const DIMS = {
  sex: { n: '防性侵', icon: 'i-shield-heart', color: '#B47CFF' },
  crime: { n: '防犯罪', icon: 'i-shield-alert', color: '#FFC53D' },
  sui: { n: '防自杀', icon: 'i-heart-pulse', color: '#FF6B8A' },
  other: { n: '其他', icon: 'i-dots', color: '#36CFC9' },
}
/* 未筛选（默认）：地图与流水按时间倒序展示全部预警；点 Tab 后只看所选类型 */
const DIM_ALL = { n: '全部', icon: 'i-dots', color: '#5CD5FF' }
/* 共享 API 流水未给出可识别业务维度时的占位，不冒充任一真实维度 */
const DIM_UNKNOWN = { n: '未分类', icon: 'i-dots', color: '#8fb6d9' }
export const dimOf = (d) => DIMS[d] ?? DIM_UNKNOWN
export const dimCfg = (d) => (d === 'all' ? DIM_ALL : DIMS[d])
const MAP_TYPES = [
  {
    id: 'hotel',
    cat: 'sex',
    name: '旅馆混住登记',
    path: 'preventionSexual.warn.0.w',
    icon: 'i-bed',
    spots: ['松州宾馆', '西屏商务酒店', '望松旅社', '古市客栈', '南城快捷酒店'],
    desc: (e) =>
      '检测到WCN <b>' + e.who + '</b> 在 <b>' + e.spot + '</b> 与他人同住且未落实实名登记，存在涉性侵风险。',
  },
  {
    id: 'ent',
    cat: 'sex',
    name: '频繁出入娱乐场所',
    path: 'preventionSexual.warn.1.w',
    icon: 'i-building',
    spots: ['星光KTV', '蓝调酒吧', '帝豪会所', '星空网吧', '夜宴娱乐城'],
    desc: (e) =>
      '检测到WCN <b>' +
      e.who +
      '</b> 近30日内 <b>' +
      e.cnt +
      '</b> 次出入 <b>' +
      e.spot +
      '</b>，已超出预警阈值。',
  },
  {
    id: 'night',
    cat: 'sex',
    name: '深夜前科同行',
    path: 'preventionSexual.warn.2.w',
    icon: 'i-moon',
    spots: ['新华路夜市段', '松阳大道南段', '文昌路酒吧街', '古市镇府前街'],
    desc: (e) =>
      '检测到WCN <b>' + e.who + '</b> 于深夜时段在 <b>' + e.spot + '</b> 与前科人员同行，存在被侵害风险。',
  },
  {
    id: 'crowd',
    cat: 'crime',
    name: '异常聚集',
    path: 'crime.warn.0.w',
    icon: 'i-users',
    spots: ['人民广场周边', '体育馆西门', '新兴镇工业园路口', '水南街道网吧街'],
    desc: (e) =>
      '检测到WCN <b>' +
      e.who +
      '</b> 等 <b>' +
      e.cnt +
      '</b> 人在 <b>' +
      e.spot +
      '</b> 异常聚集，存在结伙违法风险。',
  },
  {
    id: 'ent2',
    cat: 'crime',
    name: '频繁出入娱乐场所',
    path: 'crime.warn.1.w',
    icon: 'i-building',
    spots: ['星光KTV', '蓝调酒吧', '帝豪会所', '星空网吧'],
    desc: (e) =>
      '检测到WCN <b>' +
      e.who +
      '</b> 近30日内 <b>' +
      e.cnt +
      '</b> 次出入 <b>' +
      e.spot +
      '</b>，存在结交不良人员风险。',
  },
  {
    id: 'night2',
    cat: 'crime',
    name: '深夜前科同行',
    path: 'crime.warn.2.w',
    icon: 'i-moon',
    spots: ['新华路夜市段', '松阳大道南段', '文昌路酒吧街'],
    desc: (e) =>
      '检测到WCN <b>' + e.who + '</b> 深夜在 <b>' + e.spot + '</b> 与盗窃前科人员同行，存在共同作案风险。',
  },
  {
    id: 'visit',
    cat: 'sui',
    name: '异常就诊预警',
    path: 'suicide.warnVisit.w',
    icon: 'i-hospital',
    spots: ['松阳县人民医院', '松阳县中医院', '松阳县妇幼保健院', '古市中心卫生院'],
    desc: (e) =>
      '检测到WCN <b>' +
      e.who +
      '</b> 在 <b>' +
      e.spot +
      '</b> 因 <b>' +
      e.cnt +
      '</b> 次异常就诊记录触发预警，需重点关注。',
  },
  {
    id: 'inflow',
    cat: 'other',
    name: '流入预警',
    path: 'other.warn.0.w',
    icon: 'i-pin',
    spots: ['松阳高速出口', '松阳客运中心', '古市收费站', '象溪省道卡口'],
    desc: (e) => '监测到WCN <b>' + e.who + '</b> 经 <b>' + e.spot + '</b> 流入本县辖区，触发流入预警。',
  },
  {
    id: 'outflow',
    cat: 'other',
    name: '出圈预警',
    path: 'other.warn.1.w',
    icon: 'i-flag',
    spots: ['县域西侧边界', '县域北侧边界', '松阳大道出城口'],
    desc: (e) => '监测到WCN <b>' + e.who + '</b> 越过 <b>' + e.spot + '</b> 离开管控圈层，触发出圈预警。',
  },
  {
    id: 'localw',
    cat: 'other',
    name: '本区预警',
    path: 'other.warn.2.w',
    icon: 'i-users',
    spots: ['西屏街道重点区域', '水南街道商圈', '望松街道工业园'],
    desc: (e) => '监测到WCN <b>' + e.who + '</b> 在 <b>' + e.spot + '</b> 触发本区管控预警。',
  },
]
const MAP_LV = [
  ['高风险', 'r'],
  ['中风险', 'y'],
  ['低风险', 'b'],
]
const MAP_UNITS = ['县公安局', '县教育局', '县妇联', '西屏街道办', '辖区派出所']
const MAP_PUSH = ['系统弹窗', '声音报警', '平台消息', '短信通知']
/* 首屏种子预警：[类型下标, 乡镇下标] */
const MAP_SEED = [
  [0, 7],
  [1, 9],
  [2, 10],
  [0, 8],
  [1, 1],
  [2, 5],
  [3, 8],
  [4, 0],
  [5, 7],
  [3, 4],
  [4, 11],
  [6, 7],
  [6, 5],
  [6, 10],
  [6, 6],
  [7, 6],
  [8, 11],
  [9, 7],
  [7, 4],
]
const MAP_AGO = [3, 8, 13, 19, 27, 35, 7, 15, 22, 32, 46, 5, 11, 29, 52, 6, 17, 25, 39]
export const mapHM = (d) => {
  const p = (n) => String(n).padStart(2, '0')
  return p(d.getHours()) + ':' + p(d.getMinutes())
}
export const mapFull = (d) => {
  const p = (n) => String(n).padStart(2, '0')
  return (
    d.getFullYear() +
    '-' +
    p(d.getMonth() + 1) +
    '-' +
    p(d.getDate()) +
    ' ' +
    p(d.getHours()) +
    ':' +
    p(d.getMinutes())
  )
}
function mapMakeAlert(rnd, when, tIdx, townIdx, uid) {
  const ty = MAP_TYPES[tIdx],
    town = MAP_TOWNS[townIdx]
  return {
    uid,
    no: 'YJ-202609-' + String(1000 + uid).slice(-4),
    type: ty,
    town,
    spot: dmPick(rnd, ty.spots),
    who: dmPick(rnd, DM_POOL.surnames) + dmPick(rnd, DM_POOL.given),
    sex: rnd() > 0.45 ? '男' : '女',
    age: 6 + Math.floor(rnd() * 12),
    cnt: 3 + Math.floor(rnd() * 5),
    lv: rnd() > 0.6 ? MAP_LV[0] : rnd() > 0.35 ? MAP_LV[1] : MAP_LV[2],
    unit: dmPick(rnd, MAP_UNITS),
    push: rnd() > 0.5 ? [MAP_PUSH[0], MAP_PUSH[1], MAP_PUSH[2]] : [MAP_PUSH[0], MAP_PUSH[1]],
    status: rnd() > 0.45 ? '待处置' : rnd() > 0.45 ? '处置中' : '已办结',
    t: when,
    ll: [town.ll[0] + (rnd() - 0.5) * 0.011, town.ll[1] + (rnd() - 0.5) * 0.015],
  }
}

export function initialAlerts(now = Date.now()) {
  const rnd = dmRand(20260908)
  return MAP_SEED.map(([type, town], i) =>
    mapMakeAlert(rnd, new Date(now - MAP_AGO[i] * 60000), type, town, i + 1),
  ).sort((a, b) => b.t - a.t)
}

export function nextAlert(dim, uid, now = Date.now()) {
  const pool = MAP_TYPES.filter((t) => dim === 'all' || t.cat === dim)
  const type = pool[uid % pool.length]
  const rnd = dmRand(uid * 7919 + Math.floor(now / 1000))
  return mapMakeAlert(rnd, new Date(now), MAP_TYPES.indexOf(type), (uid * 5) % MAP_TOWNS.length, uid)
}
