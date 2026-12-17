<script setup lang="ts">
  import { Search, RefreshLeft, Bell, Timer } from '@element-plus/icons-vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useBusiness } from '@/business/store'
  import { taskStateType, isOverdueTask } from './helpers'
  import TaskDrawer from './TaskDrawer.vue'
  import type { NotificationView, TaskView } from '@/business/workflow'

  const store = useBusiness()
  const route = useRoute()
  const router = useRouter()
  const { width } = useWindowSize()
  const mobile = computed(() => width.value < 720)
  const now = useNow({ interval: 30000 })
  const page = ref(1)
  const size = ref(10)
  const query = ref('')
  const unitFilter = ref('')
  const filter = ref('')
  const drawerId = ref<string>()
  const notifyOpen = ref(false)
  const reminderOpen = ref(false)
  const reminderForm = ref({ leadHours: 24, repeatHours: 24, channel: '站内' })

  const baseMatches = computed(() =>
    store.tasks.filter((task) => {
      if (unitFilter.value && task.unit !== unitFilter.value) return false
      const needle = query.value.trim().toLowerCase()
      if (!needle) return true
      const fields = [
        task.id,
        task.title,
        task.requirements,
        task.unit,
        task.assigneeName ?? '',
        task.state,
        ...(store.isPlatform ? [task.alert?.id ?? '', task.alert?.source.department ?? ''] : [])
      ]
      return fields.join(' ').toLowerCase().includes(needle)
    })
  )
  const unitOptions = computed(() => [...new Set(store.tasks.map((task) => task.unit))])
  const tabValues = ['', '待分派', '办理中', '待审核', '已办结', '已撤销', '逾期']
  const statusOf = (task: TaskView, value: string) => {
    if (value === '逾期') return isOverdueTask(task, now.value.getTime())
    return task.state === value
  }
  const tabs = computed(() =>
    tabValues.map((value) => ({
      value,
      count: baseMatches.value.filter((task) => !value || statusOf(task, value)).length
    }))
  )
  const filtered = computed(() =>
    baseMatches.value.filter((task) => !filter.value || statusOf(task, filter.value))
  )
  const summary = computed(() => {
    const items = filtered.value
    return `共 ${items.length} 项任务，待分派 ${items.filter((t) => t.state === '待分派').length}，办理中 ${items.filter((t) => t.state === '办理中').length}，待审核 ${items.filter((t) => t.state === '待审核').length}，逾期 ${items.filter((t) => isOverdueTask(t, now.value.getTime())).length}`
  })
  const pageRows = computed(() =>
    filtered.value.slice((page.value - 1) * size.value, page.value * size.value)
  )
  const notifications = computed(() => [...store.notifications].reverse())

  watch([filter, query, size, unitFilter], () => (page.value = 1))
  watch(
    filtered,
    (items) =>
      (page.value = Math.min(page.value, Math.max(1, Math.ceil(items.length / size.value))))
  )
  watch(
    () => store.resetCount,
    () => {
      drawerId.value = undefined
      notifyOpen.value = false
      reset()
    }
  )
  watch(
    () => route.query.task,
    (value) => {
      if (typeof value === 'string' && value) drawerId.value = value
    },
    { immediate: true }
  )
  watch(
    () => route.query.filter,
    (value) => {
      if (typeof value === 'string' && tabValues.includes(value)) filter.value = value
    },
    { immediate: true }
  )
  function reset() {
    query.value = ''
    unitFilter.value = ''
    filter.value = ''
    page.value = 1
  }
  function closeDrawer() {
    drawerId.value = undefined
    if (route.query.task)
      router.replace({
        path: '/tasks',
        query: filter.value ? { filter: filter.value } : {}
      })
  }
  function openTask(taskId: string) {
    drawerId.value = taskId
  }
  function openNotificationTask(notification: NotificationView) {
    if (notification.taskId) openTask(notification.taskId)
    notifyOpen.value = false
  }
  function openNotificationAlert(notification: NotificationView) {
    if (!notification.alertId) return
    notifyOpen.value = false
    router.push({ path: '/alerts', query: { alert: notification.alertId } })
  }
  function openAlertFromDrawer(alertId: string) {
    drawerId.value = undefined
    router.push({ path: '/alerts', query: { alert: alertId } })
  }
  async function submitReminder() {
    const before = new Set(store.notifications.map((item) => item.id))
    const ok = await store.runCommand('runDueReminders', {
      config: {
        leadHours: reminderForm.value.leadHours,
        repeatHours: reminderForm.value.repeatHours,
        channel: reminderForm.value.channel
      }
    })
    if (!ok) return
    const created = store.notifications.filter((item) => !before.has(item.id)).length
    ElMessage.success(created > 0 ? `已生成 ${created} 条到期提醒` : '当前没有需要提醒的任务')
    reminderOpen.value = false
  }
  function notificationTypeTag(type: string) {
    if (type.includes('撤销') || type.includes('拒绝')) return 'danger'
    if (type.includes('办结')) return 'success'
    if (type.includes('退回') || type.includes('逾期') || type.includes('临期')) return 'warning'
    if (type.includes('来源')) return 'warning'
    return 'primary'
  }
</script>
<template>
  <section class="workspace">
    <div class="heading">
      <div>
        <h1>任务办理</h1>
        <p class="sub">
          {{
            store.isPlatform
              ? '平台管理员可查看全部任务、处理平台级变更并跟踪各单位办理进度。'
              : `${store.actor.name} · ${store.actor.unit ?? '平台'}，仅显示职责范围内的任务与历史办结任务。`
          }}
        </p>
      </div>
      <div class="heading-actions">
        <ElButton :icon="Bell" @click="notifyOpen = true"
          >我的通知
          <span v-if="store.notifications.length" class="count-badge">{{
            store.notifications.length
          }}</span></ElButton
        >
        <ElButton
          v-if="store.isPlatform"
          :icon="Timer"
          :disabled="store.failure"
          @click="reminderOpen = true"
          >生成到期提醒</ElButton
        >
      </div>
    </div>
    <ElAlert
      v-if="store.failure"
      title="无法读取共享业务数据。请检查网络连接，稍后会自动重试或可重新登录。"
      type="error"
      :closable="false"
    />
    <div v-else class="page-content ledger">
      <div class="filters">
        <ElInput
          v-model="query"
          placeholder="搜索任务标题、编号、分管单位、责任人"
          aria-label="搜索任务"
          clearable
          :prefix-icon="Search"
        />
        <ElSelect v-model="unitFilter" placeholder="全部分管单位" aria-label="分管单位" clearable>
          <ElOption v-for="unit in unitOptions" :key="unit" :value="unit" :label="unit" />
        </ElSelect>
        <ElButton :icon="RefreshLeft" @click="reset">重置</ElButton>
      </div>
      <div class="overview">
        <div class="states">
          <button
            v-for="tab in tabs"
            :key="tab.value"
            :aria-pressed="filter === tab.value"
            @click="filter = tab.value"
            >{{ tab.value || '全部' }} <b>{{ tab.count }}</b></button
          >
        </div>
        <span aria-live="polite">{{ summary }}</span>
      </div>
      <ArtTable
        :data="pageRows"
        row-key="id"
        height="auto"
        empty-height="300px"
        :border="false"
        :stripe="false"
        :show-table-header="false"
        empty-text="暂无符合条件的任务"
        :pagination="{ current: page, size, total: filtered.length }"
        :pagination-options="{
          layout: mobile ? 'prev, pager, next' : 'total, sizes, prev, pager, next',
          pageSizes: [10, 20, 50],
          align: mobile ? 'center' : 'right'
        }"
        @pagination:current-change="page = $event"
        @pagination:size-change="size = $event"
      >
        <ElTableColumn label="任务标题 / 编号" min-width="200" show-overflow-tooltip
          ><template #default="{ row }"
            ><button class="item-title" @click="openTask(row.id)">{{ row.title }}</button
            ><small>{{ row.id }} · {{ row.requirements }}</small></template
          ></ElTableColumn
        >
        <ElTableColumn label="分管单位" min-width="128" show-overflow-tooltip
          ><template #default="{ row }"
            >{{ row.unit
            }}<small v-if="store.isPlatform && row.alert"
              >预警 {{ row.alert.id }} · {{ row.alert.source.department }}</small
            ></template
          ></ElTableColumn
        >
        <ElTableColumn label="责任人" min-width="104"
          ><template #default="{ row }">{{ row.assigneeName || '待指派' }}</template></ElTableColumn
        >
        <ElTableColumn label="截止时间" min-width="150"
          ><template #default="{ row }"
            >{{ row.dueDate
            }}<small v-if="isOverdueTask(row, now.getTime())" class="late">已逾期</small>
            <small v-else-if="row.state === '已办结'" class="done">已办结</small></template
          ></ElTableColumn
        >
        <ElTableColumn label="任务状态" min-width="100"
          ><template #default="{ row }"
            ><ElTag :type="taskStateType(row.state)" effect="light" size="small">{{
              row.state
            }}</ElTag>
            <small v-if="row.relatedTaskId">关联任务 {{ row.relatedTaskId }}</small></template
          ></ElTableColumn
        >
        <ElTableColumn label="操作" :fixed="mobile ? false : 'right'" width="86" align="right"
          ><template #default="{ row }"
            ><ElButton link type="primary" @click="openTask(row.id)">详情</ElButton></template
          ></ElTableColumn
        >
      </ArtTable>
    </div>

    <TaskDrawer
      v-if="drawerId"
      :task-id="drawerId"
      @close="closeDrawer"
      @open-task="openTask"
      @open-alert="openAlertFromDrawer"
    />

    <ElDrawer v-model="notifyOpen" title="我的通知" size="min(100%, 460px)" append-to-body>
      <div v-if="notifications.length === 0" class="empty-notice">
        暂无与当前身份相关的通知。任务分派、改派、退回、办结、撤销、延期和到期提醒会按接收人显示在这里。
      </div>
      <ul v-else class="notice-list">
        <li v-for="item in notifications" :key="item.id">
          <div class="notice-head">
            <ElTag :type="notificationTypeTag(item.type)" effect="light" size="small">{{
              item.type
            }}</ElTag>
            <small>{{ item.at }}</small>
          </div>
          <p>{{ item.message }}</p>
          <small v-if="item.dueDate">关联截止时间：{{ item.dueDate }}</small>
          <small v-if="item.channel">渠道：{{ item.channel }}</small>
          <div v-if="item.taskId || item.alertId" class="notice-actions">
            <ElButton
              v-if="item.taskId && store.tasks.some((task) => task.id === item.taskId)"
              link
              type="primary"
              @click="openNotificationTask(item)"
              >查看任务{{ item.taskTitle ? `「${item.taskTitle}」` : '' }}</ElButton
            >
            <ElButton
              v-if="store.isPlatform && item.alertId"
              link
              type="primary"
              @click="openNotificationAlert(item)"
              >查看预警</ElButton
            >
          </div>
        </li>
      </ul>
    </ElDrawer>

    <ElDialog v-model="reminderOpen" title="生成到期提醒" width="min(92vw, 420px)">
      <ElForm label-position="top">
        <p class="hint">
          对办理中和待审核任务生成临期与逾期提醒：通知责任人和分管单位管理员；逾期同时升级通知平台管理员。
        </p>
        <ElFormItem label="提前提醒时点（小时）" required
          ><ElInputNumber v-model="reminderForm.leadHours" :min="1" :max="240" :precision="0"
        /></ElFormItem>
        <ElFormItem label="重复提醒间隔（小时）" required
          ><ElInputNumber v-model="reminderForm.repeatHours" :min="1" :max="240" :precision="0"
        /></ElFormItem>
        <ElFormItem label="提醒渠道" required
          ><ElSelect v-model="reminderForm.channel"
            ><ElOption value="站内" label="站内" /><ElOption value="短信" label="短信"
          /></ElSelect>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="reminderOpen = false">取消</ElButton>
        <ElButton type="primary" @click="submitReminder">生成提醒</ElButton>
      </template>
    </ElDialog>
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
  .filters,
  .overview,
  .states {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .heading,
  .overview {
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
  .heading-actions {
    gap: 10px;
  }
  .count-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    margin-left: 4px;
    padding: 0 5px;
    font-size: 11px;
    color: #fff;
    background: var(--el-color-primary);
    border-radius: 9px;
  }
  .ledger {
    border: 1px solid var(--default-border);
  }
  .filters .el-input {
    width: min(360px, 100%);
  }
  .filters .el-select {
    width: 170px;
  }
  .overview {
    margin: 18px 0 12px;
    min-height: 34px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  .states {
    gap: 20px;
  }
  .states button,
  .item-title {
    cursor: pointer;
    font-size: 14px;
    color: var(--el-text-color-primary);
    font-weight: 500;
    text-align: left;
  }
  .states button {
    padding: 8px 0;
    border-bottom: 2px solid transparent;
  }
  .states button[aria-pressed='true'] {
    border-color: currentColor;
  }
  .states button[aria-pressed='true'],
  .states button:hover,
  .item-title:hover {
    color: var(--el-color-primary);
  }
  .states b {
    font-weight: 600;
    margin-left: 3px;
  }
  small {
    display: block;
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 19px;
  }
  .late {
    color: var(--el-color-danger);
  }
  .done {
    color: var(--el-color-success);
  }
  .ledger :deep(.art-table) {
    height: auto !important;
  }
  .ledger :deep(.el-table td.el-table__cell) {
    padding-block: 11px;
  }
  .ledger :deep(.el-table th.el-table__cell) {
    color: var(--el-text-color-regular);
    font-weight: 500;
  }
  .empty-notice {
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.8;
  }
  .notice-list {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .notice-list li {
    padding: 12px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
    font-size: 14px;
  }
  .notice-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .notice-head small {
    color: var(--el-text-color-regular);
  }
  .notice-list p {
    margin: 6px 0;
  }
  .notice-actions {
    margin-top: 4px;
  }
  .hint {
    background: var(--el-fill-color-light);
    padding: 10px 12px;
    border-radius: 6px;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.7;
  }
  button:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
  @media (max-width: 720px) {
    .workspace {
      padding-top: 15px;
    }
    .filters {
      gap: 8px;
    }
    .filters .el-input {
      width: 100%;
    }
    .filters .el-select {
      width: calc(50% - 4px);
    }
    .states {
      gap: 12px;
    }
    .states button {
      font-size: 13px;
    }
    .states b {
      margin: 0;
    }
    .overview {
      margin-top: 10px;
    }
    .ledger.page-content {
      padding: 12px !important;
    }
    h1 {
      font-size: 20px;
    }
    .heading {
      flex-direction: column;
    }
  }
</style>
