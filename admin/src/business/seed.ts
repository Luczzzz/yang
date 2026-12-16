import {
  alertTypes,
  categories,
  careStates,
  handleAlert,
  levels,
  localTime,
  methods,
  outcomes,
  save,
  units
} from './model'
import type { Database, Category } from './model'
import { emptyWorkflow } from './workflow'

export function seed(base = Date.now()): Database {
  const db: Database = { next: 1001, rows: [], workflow: emptyWorkflow() }
  const ago = (minutes: number) => localTime(base - minutes * 60000)
  const names =
    '陈小禾 王明远 李晨曦 林安 周一诺 徐嘉宁 张亦辰 赵思齐 吴雨桐 郑乐 孙子墨 蒋天晴 叶嘉树 金文清 刘晓宁 胡星宇 杨安然 许嘉言 黄可心 李知夏'.split(
      ' '
    )
  const towns = ['西屏街道', '水南街道', '望松街道', '古市镇', '玉岩镇', '象溪镇', '新兴镇']
  const types = categories.flatMap((category) =>
    alertTypes[category].map((type) => ({ category, type }))
  )
  const people = names.map((name, i) =>
    save(
      db,
      {
        kind: 'person',
        id: '',
        updatedAt: '',
        category: types[i % 10].category,
        name,
        age: 10 + (i % 8),
        sex: i % 2 ? '男' : '女',
        place: `松阳县${towns[i % 7]}`,
        unit: units[i % 6],
        care: careStates[i % 4],
        active: true
      },
      ago(46000 + i * 60)
    )
  )
  const activities: [Category, string][] = [
    ['防性侵', '自护教育进校园'],
    ['防犯罪', '少年法治课堂'],
    ['防自杀', '阳光心语课堂'],
    ['其他', '暑期安全教育'],
    ['防性侵', '识侵防侵家长课堂'],
    ['防自杀', '心理团辅活动']
  ]
  for (let i = 11; i >= 0; i--) {
    const time = ago(1440 * i + 120)
    const [category, name] = activities[i % activities.length]
    save(
      db,
      {
        kind: 'activity',
        id: '',
        updatedAt: '',
        category,
        name,
        date: time.slice(0, 10),
        place: `${towns[i % 7]}文化中心`,
        unit: units[1 + (i % 3)],
        count: 25 + ((13 * i) % 98)
      },
      time
    )
    save(
      db,
      {
        kind: 'visit',
        id: '',
        updatedAt: '',
        category: people[i].category,
        date: time.slice(0, 10),
        personId: people[i].id,
        visitor: ['社区民警', '网格员', '社工', '学校教师'][i % 4],
        method: methods[i % 3],
        outcome: outcomes[i % 3],
        note: ['已完成日常回访。', '已约定再次走访。', '已联系责任单位跟进。'][i % 3]
      },
      time
    )
  }
  const places = [
    '西屏商务酒店',
    '星光娱乐中心',
    '新华路夜市',
    '人民广场',
    '星空网吧',
    '松阳大道',
    '县人民医院',
    '松阳客运中心',
    '县域西侧边界',
    '水南街道商圈'
  ]
  for (let i = 18; i >= 0; i--) {
    const idx = (i * 3) % 10
    const elapsed = 10 + i * 17
    const unit = units[i % 5]
    const alert = save(
      db,
      {
        kind: 'alert',
        id: '',
        updatedAt: '',
        ...types[idx],
        personId: people[idx + (i >= 10 ? 10 : 0)].id,
        stage: '待处置',
        logs: [],
        time: ago(elapsed),
        unit,
        place: places[idx],
        level: levels[i % 3]
      },
      ago(elapsed)
    )
    if (i % 4 === 1 || i % 4 === 2)
      handleAlert(db, alert.id, unit, '已签收，正在核实情况。', true, ago(elapsed - 8))
    if (i % 4 === 2)
      handleAlert(db, alert.id, unit, '已完成核查并登记反馈。', true, ago(elapsed - 23))
  }
  return db
}
