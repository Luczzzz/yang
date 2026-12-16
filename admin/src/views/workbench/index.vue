<script setup lang="ts">
  import { Tickets, Warning } from '@element-plus/icons-vue'
  import { useRouter } from 'vue-router'
  import type { RouteLocationRaw } from 'vue-router'
  import { useBusiness } from '@/business/store'
  import { roleLabels, isOverdueTask } from '@/business/workflow'
  import type { AlertView, TaskState, TaskView } from '@/business/workflow'
  import { timeMs } from '@/business/workflow-shared'
  import { taskStateType } from '@/views/workflow/helpers'

  type StatCard = {
    key: string
    label: string
    value: number
    hint: string
    to: RouteLocationRaw
    tone?: 'warn' | 'danger'
  }

  type TodoTask = {
    id: string
    title: string
    action: string
    state: TaskState
    unit: string
    assigneeName: string | null
    dueDate: string
    overdue: boolean
    soon: boolean
  }

  const store = useBusiness()
  const router = useRouter()
  const { width } = useWindowSize()
  const mobile = computed(() => width.value < 720)
  const now = useNow({ interval: 30000 })
  const nowMs = computed(() => now.value.getTime())

  const greeting = computed(() => {
    const hour = now.value.getHours()
    if (hour < 6) return '夜深了'
    if (hour < 9) return '早上好'
    if (hour < 12) return '上午好'
    if (hour < 14) return '中午好'
    if (hour < 18) return '下午好'
    return '晚上好'
  })
  const dateLabel = computed(() => {
    const date = now.value
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 星期${'日一二三四五六'[date.getDay()]}`
  })
  const actorLabel = computed(() => {
    const role = roleLabels[store.actor.role]
    const actor = store.actor
    const name = actor.name === role ? role : `${role} · ${actor.name}`
    return actor.unit ? `${name} · ${actor.unit}` : name
  })
  const dutyText = computed(() => {
    switch (store.actor.role) {
      case 'platform_admin':
        return '核实预警与来源记录、作出评估并跟踪各单位任务办理，同时维护重点人员、宣教活动与走访记录。'
      case 'unit_admin':
        return '接收本单位任务、指派或改派责任人、审核任务反馈，并提出任务变更申请。'
      default:
        return '办理并反馈指派给本人的任务；办结后可查看历史并追加跟进。'
    }
  })

  function alertStatus(alert: AlertView) {
    if (alert.mergedIntoAlertId) return '已合并'
    if (alert.identityStatus !== '待评估') return alert.identityStatus
    if (alert.evaluations.length === 0) return '待评估'
    if (alert.needsReevaluation) return '待重新评估'
    return alert.latestEvaluation?.outcome ?? '待评估'
  }
  function alertStatusType(status: string) {
    return status === '待核实' || status === '待重新评估' ? 'warning' : 'primary'
  }

  const pendingAlerts = computed<AlertView[]>(() => {
    if (!store.isPlatform) return []
    return store.alerts
      .filter((alert) => ['待核实', '待评估', '待重新评估'].includes(alertStatus(alert)))
      .sort((a, b) => timeMs(b.time) - timeMs(a.time))
  })
  const visibleAlerts = computed(() => pendingAlerts.value.slice(0, 5))

  const cards = computed<StatCard[]>(() => {
    const tasks = store.tasks
    const overdue = tasks.filter((task) => isOverdueTask(task, nowMs.value)).length
    if (store.isPlatform) {
      const alerts = store.alerts
      return [
        {
          key: 'alerts',
          label: '待处理预警',
          value: pendingAlerts.value.length,
          hint: `待核实 ${alerts.filter((a) => alertStatus(a) === '待核实').length} · 待评估 ${alerts.filter((a) => alertStatus(a) === '待评估').length} · 待重新评估 ${alerts.filter((a) => alertStatus(a) === '待重新评估').length}`,
          to: { path: '/alerts' },
          tone: pendingAlerts.value ? 'warn' : undefined
        },
        {
          key: 'assign',
          label: '待分派任务',
          value: tasks.filter((task) => task.state === '待分派').length,
          hint: '等待指派责任人',
          to: { path: '/tasks', query: { filter: '待分派' } }
        },
        {
          key: 'progress',
          label: '办理中任务',
          value: tasks.filter((task) => task.state === '办理中').length,
          hint: '各单位正在办理',
          to: { path: '/tasks', query: { filter: '办理中' } }
        },
        {
          key: 'review',
          label: '待审核任务',
          value: tasks.filter((task) => task.state === '待审核').length,
          hint: '等待审核办理反馈',
          to: { path: '/tasks', query: { filter: '待审核' } }
        },
        {
          key: 'overdue',
          label: '逾期任务',
          value: overdue,
          hint: '已超过截止时间',
          to: { path: '/tasks', query: { filter: '逾期' } },
          tone: overdue ? 'danger' : undefined
        },
        {
          key: 'requests',
          label: '待决定申请',
          value: tasks.filter(
            (task) => task.permissions.canDecideExtension || task.permissions.canDecideCancellation
          ).length,
          hint: '延期或撤销申请',
          to: { path: '/tasks' }
        }
      ]
    }
    if (store.actor.role === 'unit_admin') {
      return [
        {
          key: 'assign',
          label: '待指派任务',
          value: tasks.filter((task) => task.permissions.canAssign).length,
          hint: '等待指派责任人',
          to: { path: '/tasks', query: { filter: '待分派' } }
        },
        {
          key: 'progress',
          label: '办理中任务',
          value: tasks.filter((task) => task.state === '办理中').length,
          hint: '本单位任务办理中',
          to: { path: '/tasks', query: { filter: '办理中' } }
        },
        {
          key: 'review',
          label: '待审核任务',
          value: tasks.filter((task) => task.permissions.canReview).length,
          hint: '等待审核办理反馈',
          to: { path: '/tasks', query: { filter: '待审核' } }
        },
        {
          key: 'overdue',
          label: '逾期任务',
          value: overdue,
          hint: '已超过截止时间',
          to: { path: '/tasks', query: { filter: '逾期' } },
          tone: overdue ? 'danger' : undefined
        }
      ]
    }
    const pendingMine = tasks.filter((task) => task.permissions.canSubmitResponse).length
    const pendingReview = tasks.filter((task) => task.state === '待审核').length
    return [
      {
        key: 'mine',
        label: '待我办理',
        value: pendingMine,
        hint: '等待提交办理反馈',
        to: { path: '/tasks', query: { filter: '办理中' } },
        tone: pendingMine ? 'warn' : undefined
      },
      {
        key: 'review',
        label: '待审核任务',
        value: pendingReview,
        hint: '已提交等待审核',
        to: { path: '/tasks', query: { filter: '待审核' } }
      },
      {
        key: 'overdue',
        label: '逾期任务',
        value: overdue,
        hint: '已超过截止时间',
        to: { path: '/tasks', query: { filter: '逾期' } },
        tone: overdue ? 'danger' : undefined
      },
      {
        key: 'done',
        label: '已办结任务',
        value: tasks.filter((task) => task.state === '已办结').length,
        hint: '可查看或追加跟进',
        to: { path: '/tasks', query: { filter: '已办结' } }
      }
    ]
  })

  function todoAction(task: TaskView) {
    const permissions = task.permissions
    if (permissions.canAssign) return '待指派责任人'
    if (permissions.canSubmitResponse) return '待提交反馈'
    if (permissions.canReview) return '待审核反馈'
    if (permissions.canDecideExtension) return '待决定延期申请'
    if (permissions.canDecideCancellation) return '待决定撤销申请'
    return ''
  }

  const todoTasks = computed<TodoTask[]>(() => {
    const list: TodoTask[] = []
    for (const task of store.tasks) {
      const action = todoAction(task)
      if (!action) continue
      const overdue = isOverdueTask(task, nowMs.value)
      list.push({
        id: task.id,
        title: task.title,
        action,
        state: task.state,
        unit: task.unit,
        assigneeName: task.assigneeName,
        dueDate: task.dueDate,
        overdue,
        soon: !overdue && timeMs(task.dueDate) - nowMs.value <= 24 * 3600000
      })
    }
    return list.sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
      return timeMs(a.dueDate) - timeMs(b.dueDate)
    })
  })
  const visibleTodos = computed(() => todoTasks.value.slice(0, 6))

  const recentNotifications = computed(() => [...store.notifications].reverse().slice(0, 5))

  function notificationTypeTag(type: string) {
    if (type.includes('撤销') || type.includes('拒绝')) return 'danger'
    if (type.includes('办结')) return 'success'
    if (type.includes('退回') || type.includes('逾期') || type.includes('临期')) return 'warning'
    if (type.includes('来源')) return 'warning'
    return 'primary'
  }

  const overview = computed(() => {
    const rows = store.data
    const active = rows.filter((row) => row.kind === 'person' && row.active)
    const focus = active.filter((row) => row.kind === 'person' && row.care === '重点关注')
    const activities = rows.filter((row) => row.kind === 'activity')
    const activityPeople = activities.reduce(
      (total, row) => total + (row.kind === 'activity' ? row.count : 0),
      0
    )
    const visits = rows.filter((row) => row.kind === 'visit')
    const visitedPeople = new Set(visits.map((row) => (row.kind === 'visit' ? row.personId : '')))
    return {
      peopleActive: active.length,
      peopleFocus: focus.length,
      activityCount: activities.length,
      activityPeople,
      visitCount: visits.length,
      visitPeople: visitedPeople.size
    }
  })

  function openTask(id: string) {
    router.push({ path: '/tasks', query: { task: id } })
  }
  function openAlert(id: string) {
    router.push({ path: '/alerts', query: { alert: id } })
  }
</script>

<template>
  <section class="workspace">
    <div class="heading">
      <div>
        <h1>工作台</h1>
        <p class="sub">{{ greeting }}，{{ actorLabel }} · {{ dateLabel }}</p>
        <p class="duty">{{ dutyText }}</p>
      </div>
      <div class="heading-actions">
        <ElButton
          v-if="store.isPlatform"
          :icon="Warning"
          :disabled="store.failure"
          @click="router.push('/alerts')"
          >预警评估</ElButton
        >
        <ElButton type="primary" :icon="Tickets" :disabled="store.failure" @click="router.push('/tasks')"
          >任务办理</ElButton
        >
      </div>
    </div>

    <ElAlert
      v-if="store.failure"
      title="无法读取本地演示数据。请检查浏览器存储权限，或从身份菜单恢复初始演示数据。"
      type="error"
      :closable="false"
    />

    <template v-else>
      <div class="cards">
        <button
          v-for="card in cards"
          :key="card.key"
          class="card"
          :class="card.tone"
          @click="router.push(card.to)"
        >
          <span class="card-label">{{ card.label }}</span>
          <strong class="card-value">{{ card.value }}</strong>
          <small>{{ card.hint }}</small>
        </button>
      </div>

      <div class="columns" :class="{ single: mobile }">
        <div class="page-content panel">
          <div class="panel-head">
            <h2>待办事项</h2>
            <small v-if="todoTasks.length"
              >按逾期与截止时间排序，共 {{ todoTasks.length }} 项</small
            >
            <ElButton link type="primary" @click="router.push('/tasks')">查看全部任务</ElButton>
          </div>
          <p v-if="todoTasks.length === 0" class="empty">当前没有需要您处理的任务。</p>
          <ul v-else class="rows">
            <li v-for="task in visibleTodos" :key="task.id">
              <div class="row-main">
                <ElTag :type="taskStateType(task.state)" effect="light" size="small">{{
                  task.action
                }}</ElTag>
                <button class="row-title" @click="openTask(task.id)">{{ task.title }}</button>
              </div>
              <small
                >{{ task.id }} · {{ task.unit }} · {{ task.assigneeName || '待指派' }} · 截止
                {{ task.dueDate }}
                <span v-if="task.overdue" class="late">已逾期</span>
                <span v-else-if="task.soon" class="soon">即将到期</span></small
              >
              <div class="row-actions">
                <ElButton link type="primary" @click="openTask(task.id)">去处理</ElButton>
              </div>
            </li>
          </ul>
          <p v-if="todoTasks.length > visibleTodos.length" class="more">
            仅显示前 {{ visibleTodos.length }} 项，其余请前往任务办理查看。
          </p>
        </div>

        <div class="page-content panel">
          <div class="panel-head">
            <h2>近期通知</h2>
            <ElButton link type="primary" @click="router.push('/tasks')">查看全部</ElButton>
          </div>
          <p v-if="recentNotifications.length === 0" class="empty">
            暂无与当前身份相关的通知。任务分派、改派、退回、办结、撤销、延期和到期提醒会按接收人显示在任务办理页。
          </p>
          <ul v-else class="rows">
            <li v-for="item in recentNotifications" :key="item.id">
              <div class="row-main">
                <ElTag :type="notificationTypeTag(item.type)" effect="light" size="small">{{
                  item.type
                }}</ElTag>
                <span class="row-text">{{ item.message }}</span>
              </div>
              <small
                >{{ item.at }}<template v-if="item.taskTitle"> · {{ item.taskTitle }}</template></small
              >
              <div v-if="item.taskId || (store.isPlatform && item.alertId)" class="row-actions">
                <ElButton
                  v-if="item.taskId && store.tasks.some((task) => task.id === item.taskId)"
                  link
                  type="primary"
                  @click="openTask(item.taskId)"
                  >查看任务</ElButton
                >
                <ElButton
                  v-if="store.isPlatform && item.alertId"
                  link
                  type="primary"
                  @click="openAlert(item.alertId)"
                  >查看预警</ElButton
                >
              </div>
            </li>
          </ul>
        </div>
      </div>

      <div v-if="store.isPlatform" class="columns" :class="{ single: mobile }">
        <div class="page-content panel">
          <div class="panel-head">
            <h2>待处理预警</h2>
            <small v-if="pendingAlerts.length">共 {{ pendingAlerts.length }} 条</small>
            <ElButton link type="primary" @click="router.push('/alerts')">查看全部预警</ElButton>
          </div>
          <p v-if="pendingAlerts.length === 0" class="empty">当前没有待核实或待评估的预警。</p>
          <ul v-else class="rows">
            <li v-for="alert in visibleAlerts" :key="alert.id">
              <div class="row-main">
                <ElTag :type="alertStatusType(alertStatus(alert))" effect="light" size="small">{{
                  alertStatus(alert)
                }}</ElTag>
                <button class="row-title" @click="openAlert(alert.id)">
                  {{ alert.source.department }} · {{ alert.category }} · {{ alert.level }}
                </button>
              </div>
              <small
                >{{ alert.id }} · 来源记录 {{ alert.source.recordId }} ·
                {{ alert.personName || '未关联人员' }} · {{ alert.time }}</small
              >
              <div class="row-actions">
                <ElButton link type="primary" @click="openAlert(alert.id)">去核实</ElButton>
              </div>
            </li>
          </ul>
          <p v-if="pendingAlerts.length > visibleAlerts.length" class="more">
            仅显示最近 {{ visibleAlerts.length }} 条，其余请前往预警评估查看。
          </p>
        </div>

        <div class="page-content panel">
          <div class="panel-head">
            <h2>业务概览</h2>
            <small>重点人员、宣教活动与走访记录</small>
          </div>
          <div class="tiles">
            <button class="tile" @click="router.push('/person')">
              <span>重点人员</span>
              <strong>{{ overview.peopleActive }}</strong>
              <small>启用中 · 重点关注 {{ overview.peopleFocus }} 人</small>
            </button>
            <button class="tile" @click="router.push('/activity')">
              <span>宣教活动</span>
              <strong>{{ overview.activityCount }}</strong>
              <small>场 · 覆盖 {{ overview.activityPeople.toLocaleString() }} 人次</small>
            </button>
            <button class="tile" @click="router.push('/visit')">
              <span>走访记录</span>
              <strong>{{ overview.visitCount }}</strong>
              <small>次 · 走访 {{ overview.visitPeople }} 人</small>
            </button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
  .workspace {
    font-variant-numeric: tabular-nums;
    padding: 22px 0 28px;
    color: var(--el-text-color-primary);
    --el-text-color-placeholder: var(--el-text-color-secondary);
  }
  .heading,
  .heading-actions,
  .panel-head,
  .row-main,
  .row-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .heading,
  .panel-head {
    justify-content: space-between;
  }
  .heading {
    margin-bottom: 18px;
    align-items: flex-start;
  }
  h1 {
    font-weight: 600;
    font-size: 23px;
  }
  .sub {
    margin-top: 4px;
    color: var(--el-text-color-regular);
    font-size: 13px;
  }
  .duty {
    margin-top: 4px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.7;
  }
  .heading-actions {
    gap: 10px;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 14px 16px;
    text-align: left;
    cursor: pointer;
    background: var(--default-box-color);
    border: 1px solid var(--default-border);
    border-radius: 6px;
    color: var(--el-text-color-primary);
    transition:
      border-color 0.2s,
      box-shadow 0.2s;
  }
  .card:hover {
    border-color: var(--el-color-primary);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  }
  .card-label {
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  .card-value {
    font-size: 28px;
    font-weight: 600;
    line-height: 1.2;
  }
  .card small,
  .rows small,
  .tile small,
  .panel-head small,
  .more,
  .empty {
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 19px;
  }
  .card.warn .card-value {
    color: var(--el-color-warning);
  }
  .card.danger .card-value {
    color: var(--el-color-danger);
  }
  .columns {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
    gap: 16px;
    margin-bottom: 16px;
  }
  .columns.single {
    grid-template-columns: minmax(0, 1fr);
  }
  .panel {
    min-width: 0;
    padding: 16px 18px;
  }
  .panel-head {
    margin-bottom: 8px;
  }
  .panel-head h2 {
    font-weight: 600;
    font-size: 15px;
  }
  .panel-head .el-button {
    margin-left: auto;
  }
  .rows {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .rows li {
    padding: 10px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .rows li:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }
  .row-main {
    gap: 8px;
  }
  .row-title,
  .row-text {
    font-size: 14px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }
  .row-title {
    cursor: pointer;
    text-align: left;
  }
  .row-title:hover {
    color: var(--el-color-primary);
  }
  .row-actions {
    margin-top: 2px;
  }
  .rows small {
    display: block;
    margin-top: 3px;
  }
  .late {
    color: var(--el-color-danger);
  }
  .soon {
    color: var(--el-color-warning);
  }
  .more {
    margin-top: 8px;
  }
  .empty {
    margin: 6px 0 2px;
    line-height: 1.8;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 10px;
    margin-top: 8px;
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px;
    text-align: left;
    cursor: pointer;
    background: var(--el-fill-color-light);
    border: 1px solid transparent;
    border-radius: 6px;
    color: var(--el-text-color-primary);
  }
  .tile:hover {
    border-color: var(--el-color-primary);
  }
  .tile span {
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  .tile strong {
    font-size: 22px;
    font-weight: 600;
    line-height: 1.3;
  }
  button:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
  @media (max-width: 720px) {
    .workspace {
      padding-top: 15px;
    }
    h1 {
      font-size: 20px;
    }
    .heading {
      flex-direction: column;
    }
    .cards {
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 8px;
    }
    .card-value {
      font-size: 24px;
    }
    .panel {
      padding: 12px;
    }
  }
</style>
