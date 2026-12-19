import {
  alertTypes,
  categories,
  careStates,
  localTime,
  methods,
  outcomes,
  save,
  units
} from './model.ts'
import type { Database, Category } from './model.ts'
import { actorFromStaff, emptyWorkflow, initialStaff, workflow } from './workflow.ts'
import type { Actor } from './workflow.ts'
import { createRound, importResponses, registerVersion, voidResponse } from './questionnaire.ts'
import { MSSMHS_QUESTIONS, MSSMHS_VERSION_NAME } from './mssmhs.ts'

export function seed(base = Date.now()): Database {
  const db: Database = { next: 1001, rows: [], workflow: emptyWorkflow() }
  const ago = (minutes: number) => localTime(base - minutes * 60000)
  const ahead = (hours: number) => localTime(base + hours * 3600000)
  const names =
    '陈小禾 王明远 李晨曦 林安 周一诺 徐嘉宁 张亦辰 赵思齐 吴雨桐 郑乐 孙子墨 蒋天晴 叶嘉树 金文清 刘晓宁 胡星宇 杨安然 许嘉言 黄可心 李知夏'.split(
      ' '
    )
  const towns = ['西屏街道', '水南街道', '望松街道', '古市镇', '玉岩镇', '象溪镇', '新兴镇']
  const types = categories.flatMap((category) =>
    alertTypes[category].map((type) => ({ category, type }))
  )
  const people = names.map((name, i) => {
    const primary = types[i % 10].category
    const secondary = types[(i + 3) % 10].category
    const tags = [...new Set<Category>([primary, ...(i % 4 === 0 ? [secondary] : [])])]
    const row = save(
      db,
      {
        kind: 'person',
        id: '',
        updatedAt: '',
        tags,
        name,
        age: 10 + (i % 8),
        sex: i % 2 ? '男' : '女',
        place: `松阳县${towns[i % 7]}`,
        photo: '',
        nationalId: `3311242014${String(100000 + i * 137).padStart(8, '0')}`,
        currentAddress: `松阳县${towns[(i + 2) % 7]}${100 + i}号`,
        school: `松阳县第${(i % 3) + 1}中学`,
        schoolClass: `${7 + (i % 6)}年级${(i % 5) + 1}班`,
        teacherPhone: `0578-8${String(1000000 + i).slice(-7)}`,
        guardianPhone: `1380000${String(1000 + i).slice(-4)}`,
        unit: units[i % 6],
        care: careStates[i % 4],
        active: true
      },
      ago(46000 + i * 60)
    )
    if (row.kind !== 'person') throw Error('初始重点人员数据格式错误')
    return row
  })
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
        category: people[i].tags[0],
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

  const directory = initialStaff()
  const staffById = new Map(directory.map((member) => [member.id, member]))
  const actorOf = (id: string): Actor => {
    const member = staffById.get(id)
    if (!member) throw Error(`演示人员不存在：${id}`)
    return actorFromStaff(member)
  }
  const admin = actorOf('admin-1')
  const flow = workflow(db, admin)
  const placeFor = (index: number) =>
    [
      '西屏商务酒店',
      '星光娱乐中心',
      '新华路夜市',
      '人民广场',
      '松阳客运中心',
      '县人民医院',
      '水南街道商圈',
      '松阳大道'
    ][index % 8]

  const unverified = flow.registerAlert(
    {
      source: { department: '县人民医院', recordId: 'YY-2027-001' },
      category: '防自杀',
      level: '高风险',
      time: ago(320),
      place: placeFor(5)
    },
    ago(300)
  )
  void unverified

  const unconfirmed = flow.registerAlert(
    {
      source: { department: '县教育局', recordId: 'JY-2027-002' },
      category: '防性侵',
      level: '中风险',
      time: ago(380),
      place: '县特殊教育学校'
    },
    ago(360)
  )
  flow.markIdentityUnconfirmed(unconfirmed.id, '来源记录未提供姓名和身份证号', ago(355))

  const reopened = flow.registerAlert(
    {
      source: { department: '县公安局', recordId: 'GA-2027-003' },
      category: '防犯罪',
      level: '中风险',
      time: ago(440),
      place: placeFor(2)
    },
    ago(420)
  )
  flow.markIdentityUnconfirmed(reopened.id, '现场监控无法确认人员身份', ago(415))
  flow.reopenIdentityVerification(reopened.id, ago(400))

  flow.registerAlert(
    {
      source: { department: '西屏街道办', recordId: 'XP-2027-004' },
      category: '其他',
      level: '低风险',
      time: ago(290),
      place: placeFor(0),
      personId: people[0].id
    },
    ago(260)
  )

  const noTask = flow.registerAlert(
    {
      source: { department: '县民政局', recordId: 'MZ-2027-005' },
      category: '防犯罪',
      level: '中风险',
      time: ago(720),
      place: placeFor(3),
      personId: people[1].id
    },
    ago(700)
  )
  flow.correctAlertRisk(noTask.id, { level: '低风险', reason: '核实后风险线索已排除' }, ago(680))
  flow.evaluateAlert(
    noTask.id,
    { outcome: '无需形成任务', explanation: '经核实为重复线索，无新增风险，无需形成任务' },
    ago(650)
  )
  const sourceChange = flow
    .recordSourceChange(
      noTask.id,
      {
        type: '更正',
        description: '来源记录中的触发时间已由原登记时间更正',
        reason: '部门补录更正'
      },
      ago(640)
    )
    .sourceChanges!.at(-1)!
  flow.decideSourceChange(
    noTask.id,
    sourceChange.id,
    { decision: '维持现有预警与任务', note: '更正不影响已作出的评估结论' },
    ago(620)
  )

  const multi = flow.registerAlert(
    {
      source: { department: '县教育局', recordId: 'JY-2027-006' },
      category: '防性侵',
      level: '高风险',
      time: ago(1020),
      place: placeFor(0),
      personId: people[2].id
    },
    ago(1000)
  )
  const multiTasks = flow.evaluateAlert(
    multi.id,
    {
      outcome: '形成任务',
      explanation: '需公安、教育、妇联和团委分别跟进',
      tasks: [
        {
          title: '核查旅馆登记及同行人员',
          requirements: '调取入住记录并核实同行人员身份，提交核查记录',
          unit: '县公安局',
          dueDate: ahead(8)
        },
        {
          title: '开展学生家访与心理疏导',
          requirements: '联系监护人并完成家访，提交家访记录',
          unit: '县教育局',
          dueDate: ahead(30)
        },
        {
          title: '提供家庭关怀与监护指导',
          requirements: '联系家庭了解监护情况并记录关怀措施',
          unit: '县妇联',
          dueDate: ahead(72)
        },
        {
          title: '组织青少年法治教育',
          requirements: '安排法治宣讲并反馈参与情况',
          unit: '团县委',
          dueDate: ahead(96)
        }
      ]
    },
    ago(950)
  ).tasks
  const [policeTask, eduTask, womenTask, youthTask] = multiTasks
  void womenTask
  void youthTask
  workflow(db, actorOf('unit-1')).assignTask(policeTask.id, { assigneeId: 'person-1' }, ago(900))
  workflow(db, actorOf('person-1')).submitResponse(
    policeTask.id,
    {
      explanation: '已调取入住记录并核实同行人员，相关记录已归档',
      result: '已完成'
    },
    ago(500)
  )
  workflow(db, actorOf('admin-edu')).assignTask(eduTask.id, { assigneeId: 'resp-edu-1' }, ago(880))
  workflow(db, actorOf('resp-edu-1')).submitResponse(
    eduTask.id,
    { explanation: '已电话联系家长了解学生情况', result: '已完成' },
    ago(600)
  )
  workflow(db, actorOf('admin-edu')).reviewTask(
    eduTask.id,
    { decision: '退回', comment: '请补充家访记录与照片说明' },
    ago(560)
  )

  const completedAlert = flow.registerAlert(
    {
      source: { department: '县公安局', recordId: 'GA-2027-007' },
      category: '防犯罪',
      level: '高风险',
      time: ago(1620),
      place: placeFor(1),
      personId: people[3].id
    },
    ago(1600)
  )
  const completedTask = flow.evaluateAlert(
    completedAlert.id,
    {
      outcome: '形成任务',
      explanation: '需及时核查娱乐场所聚集线索',
      tasks: [
        {
          title: '核查娱乐场所聚集情况',
          requirements: '现场核查聚集人员并提交处置记录',
          unit: '西屏街道办',
          dueDate: ahead(12)
        }
      ]
    },
    ago(1550)
  ).tasks[0]
  workflow(db, actorOf('admin-xiping')).assignTask(
    completedTask.id,
    { assigneeId: 'resp-xiping-1' },
    ago(1500)
  )
  const extensionRequest = workflow(db, actorOf('resp-xiping-1'))
    .requestExtension(
      completedTask.id,
      { proposedDueDate: ahead(36), reason: '需协调场所负责人到场配合复查' },
      ago(1480)
    )
    .requests.at(-1)!
  workflow(db, admin).decideExtension(
    completedTask.id,
    extensionRequest.id,
    { decision: '批准', reason: '情况属实，同意延期' },
    ago(1460)
  )
  workflow(db, actorOf('resp-xiping-1')).submitResponse(
    completedTask.id,
    { explanation: '已现场核查并劝离相关人员，场所负责人已签收整改通知', result: '已完成' },
    ago(1400)
  )
  workflow(db, actorOf('admin-xiping')).reviewTask(
    completedTask.id,
    { decision: '通过', comment: '核查到位，记录完整' },
    ago(1350)
  )
  workflow(db, admin).addFollowUp(
    completedTask.id,
    { note: '一周后回访，未再发现异常聚集。' },
    ago(700)
  )
  workflow(db, admin).createRelatedTask(
    completedTask.id,
    {
      title: '复查场所整改情况',
      requirements: '复查整改落实并提交复查记录',
      unit: '社区网格站',
      dueDate: ahead(96),
      reason: '办结后仍需持续关注整改落实'
    },
    ago(650)
  )

  const extensionAlert = flow.registerAlert(
    {
      source: { department: '辖区派出所', recordId: 'PA-2027-008' },
      category: '防性侵',
      level: '中风险',
      time: ago(1320),
      place: placeFor(4),
      personId: people[4].id
    },
    ago(1300)
  )
  const extensionTask = flow.evaluateAlert(
    extensionAlert.id,
    {
      outcome: '形成任务',
      explanation: '需核查客运站周边线索',
      tasks: [
        {
          title: '核查客运站周边线索',
          requirements: '核查周边监控并走访相关商户',
          unit: '辖区派出所',
          dueDate: ahead(18)
        }
      ]
    },
    ago(1250)
  ).tasks[0]
  workflow(db, actorOf('admin-police')).assignTask(
    extensionTask.id,
    { assigneeId: 'resp-police-1' },
    ago(1200)
  )
  workflow(db, actorOf('resp-police-1')).requestExtension(
    extensionTask.id,
    { proposedDueDate: ahead(60), reason: '需调取跨区域监控，现场走访尚未完成' },
    ago(300)
  )

  const canceledAlert = flow.registerAlert(
    {
      source: { department: '县民政局', recordId: 'MZ-2027-009' },
      category: '其他',
      level: '低风险',
      time: ago(1420),
      place: placeFor(6),
      personId: people[5].id
    },
    ago(1400)
  )
  const canceledTask = flow.evaluateAlert(
    canceledAlert.id,
    {
      outcome: '形成任务',
      explanation: '需走访核实居住情况',
      tasks: [
        {
          title: '走访核实居住情况',
          requirements: '上门核实实际居住地址并记录',
          unit: '县民政局',
          dueDate: ahead(24)
        }
      ]
    },
    ago(1350)
  ).tasks[0]
  workflow(db, actorOf('admin-civil')).assignTask(
    canceledTask.id,
    { assigneeId: 'resp-civil-1' },
    ago(1300)
  )
  workflow(db, admin).cancelTask(
    canceledTask.id,
    { reason: '对象已迁出辖区，无需继续办理' },
    ago(1100)
  )

  const mergedMain = flow.registerAlert(
    {
      source: { department: '县人民医院', recordId: 'YY-2027-010' },
      category: '防自杀',
      level: '高风险',
      time: ago(2020),
      place: placeFor(5),
      personId: people[6].id
    },
    ago(2000)
  )
  const mergedDuplicate = flow.registerAlert(
    {
      source: { department: '县人民医院', recordId: 'YY-2027-011' },
      category: '防自杀',
      level: '高风险',
      time: ago(2020),
      place: placeFor(5),
      personId: people[6].id
    },
    ago(1980)
  )
  flow.evaluateAlert(
    mergedMain.id,
    { outcome: '无需形成任务', explanation: '初评认为医院已跟进' },
    ago(1950)
  )
  flow.evaluateAlert(
    mergedDuplicate.id,
    { outcome: '无需形成任务', explanation: '重复来源记录' },
    ago(1940)
  )
  flow.mergeAlerts(
    mergedMain.id,
    { mergedAlertIds: [mergedDuplicate.id], reason: '同一事件重复来源' },
    ago(1900)
  )
  flow.reassessAlert(
    mergedMain.id,
    { outcome: '无需形成任务', explanation: '合并复核后确认无需形成任务' },
    ago(1850)
  )

  const reversedMain = flow.registerAlert(
    {
      source: { department: '县公安局', recordId: 'GA-2027-012' },
      category: '防犯罪',
      level: '低风险',
      time: ago(2320),
      place: placeFor(3),
      personId: people[7].id
    },
    ago(2300)
  )
  const reversedDuplicate = flow.registerAlert(
    {
      source: { department: '县公安局', recordId: 'GA-2027-013' },
      category: '防犯罪',
      level: '低风险',
      time: ago(2340),
      place: placeFor(3),
      personId: people[7].id
    },
    ago(2290)
  )
  flow.evaluateAlert(
    reversedMain.id,
    { outcome: '无需形成任务', explanation: '初评线索不足' },
    ago(2260)
  )
  flow.evaluateAlert(
    reversedDuplicate.id,
    { outcome: '无需形成任务', explanation: '初评线索不足' },
    ago(2250)
  )
  flow.mergeAlerts(
    reversedMain.id,
    { mergedAlertIds: [reversedDuplicate.id], reason: '疑似同一事件' },
    ago(2200)
  )
  flow.reverseMerge(reversedMain.id, { reason: '核实为两起独立事件' }, ago(2150))

  const platformAdmin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
  const version = registerVersion(
    db,
    platformAdmin,
    { name: MSSMHS_VERSION_NAME, questions: MSSMHS_QUESTIONS },
    ago(60 * 24 * 30)
  )
  const round = createRound(
    db,
    platformAdmin,
    { name: '2026年秋季重点人员心理测评', versionId: version.id },
    ago(60 * 24 * 20)
  )
  const answersFor = (index: number) =>
    Object.fromEntries(
      version.questions.map((question) => [
        String(question.number),
        question.options[(index * 7 + question.number * 3) % question.options.length]
      ])
    )
  const filledAtFor = (index: number) => ago(60 * 24 * 9 + index * 47)
  const firstBatchRows = people.slice(0, 10).map((person, index) => ({
    rowNumber: index + 2,
    nationalId: person.nationalId,
    filledAt: filledAtFor(index),
    answers: answersFor(index)
  }))
  importResponses(
    db,
    platformAdmin,
    {
      roundId: round.id,
      fileName: '2026年秋季心理测评第一批.xlsx',
      rows: firstBatchRows
    },
    ago(60 * 24 * 8)
  )
  const secondBatchRows = [
    ...people.slice(10, 16).map((person, offset) => {
      const index = offset + 10
      return {
        rowNumber: offset + 2,
        nationalId: person.nationalId,
        filledAt: filledAtFor(index),
        answers: answersFor(index)
      }
    }),
    { ...firstBatchRows[0], rowNumber: 8 },
    {
      rowNumber: 9,
      nationalId: people[2].nationalId,
      filledAt: filledAtFor(30),
      answers: answersFor(30)
    }
  ]
  const secondBatch = importResponses(
    db,
    platformAdmin,
    {
      roundId: round.id,
      fileName: '2026年秋季心理测评第二批.xlsx',
      rows: secondBatchRows
    },
    ago(60 * 24 * 7)
  )
  const voidedId = secondBatch.createdResponseIds[secondBatch.createdResponseIds.length - 1]
  voidResponse(
    db,
    platformAdmin,
    voidedId,
    { reason: '演示数据更正：重复填写' },
    ago(60 * 24 * 6)
  )

  return db
}
