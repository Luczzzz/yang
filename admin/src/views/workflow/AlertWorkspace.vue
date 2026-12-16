<script setup lang="ts">
  import { Plus, Search, RefreshLeft } from '@element-plus/icons-vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useBusiness } from '@/business/store'
  import { categories, levels, localTime } from '@/business/model'
  import type { Category, RiskLevel } from '@/business/model'
  import type { AlertView } from '@/business/workflow'
  import { identityType, evaluationType } from './helpers'
  import AlertDrawer from './AlertDrawer.vue'

  const store = useBusiness()
  const route = useRoute()
  const router = useRouter()
  const { width } = useWindowSize()
  const mobile = computed(() => width.value < 720)
  const page = ref(1)
  const size = ref(10)
  const query = ref('')
  const category = ref<Category | ''>('')
  const level = ref<RiskLevel | ''>('')
  const filter = ref('')
  const drawerId = ref<string>()
  const registerOpen = ref(false)
  const registerForm = ref({
    department: '',
    recordId: '',
    category: '防性侵' as Category,
    level: '中风险' as RiskLevel,
    time: localTime(),
    place: '',
    personId: ''
  })
  const activePeople = computed(() => store.people.filter((person) => person.active))

  function statusOf(alert: AlertView) {
    if (alert.mergedIntoAlertId) return '已合并'
    if (alert.identityStatus !== '待评估') return alert.identityStatus
    if (alert.evaluations.length === 0) return '待评估'
    if (alert.needsReevaluation) return '待重新评估'
    return alert.latestEvaluation?.outcome ?? '待评估'
  }
  const baseMatches = computed(() =>
    store.alerts.filter((alert) => {
      if (category.value && alert.category !== category.value) return false
      if (level.value && alert.level !== level.value) return false
      const needle = query.value.trim().toLowerCase()
      if (!needle) return true
      const fields = [
        alert.id,
        alert.source.department,
        alert.source.recordId,
        alert.personName ?? '',
        alert.place,
        alert.category,
        alert.level,
        alert.latestEvaluation?.outcome ?? '',
        alert.latestEvaluation?.explanation ?? ''
      ]
      return fields.join(' ').toLowerCase().includes(needle)
    })
  )
  const tabValues = [
    '',
    '待核实',
    '身份无法确认',
    '待评估',
    '待重新评估',
    '无需形成任务',
    '形成任务',
    '已合并'
  ]
  const tabs = computed(() =>
    tabValues.map((value) => ({
      value,
      count: baseMatches.value.filter((alert) => !value || statusOf(alert) === value).length
    }))
  )
  const filtered = computed(() =>
    baseMatches.value.filter((alert) => !filter.value || statusOf(alert) === filter.value)
  )
  const summary = computed(() => {
    const items = filtered.value
    return `共 ${items.length} 条预警，待核实 ${items.filter((a) => a.identityStatus === '待核实').length}，待评估 ${items.filter((a) => a.identityStatus === '待评估' && a.evaluations.length === 0).length}，需重新评估 ${items.filter((a) => a.needsReevaluation).length}，已合并 ${items.filter((a) => Boolean(a.mergedIntoAlertId)).length}`
  })
  const pageRows = computed(() =>
    filtered.value.slice((page.value - 1) * size.value, page.value * size.value)
  )
  watch([category, level, filter, query, size], () => (page.value = 1))
  watch(
    filtered,
    (items) =>
      (page.value = Math.min(page.value, Math.max(1, Math.ceil(items.length / size.value))))
  )
  watch(
    () => store.resetCount,
    () => {
      drawerId.value = undefined
      reset()
    }
  )
  watch(
    () => route.query.alert,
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
    category.value = ''
    level.value = ''
    filter.value = ''
    page.value = 1
  }
  function openRegister() {
    registerForm.value = {
      department: '',
      recordId: '',
      category: '防性侵',
      level: '中风险',
      time: localTime(),
      place: '',
      personId: ''
    }
    registerOpen.value = true
  }
  function submitRegister() {
    const form = registerForm.value
    const ok = store.runWorkflow((flow) => {
      flow.registerAlert(
        {
          source: { department: form.department, recordId: form.recordId },
          category: form.category,
          level: form.level,
          time: form.time,
          place: form.place,
          personId: form.personId || null
        },
        localTime()
      )
    })
    if (!ok) return
    ElMessage.success('已登记预警')
    registerOpen.value = false
  }
  function openTask(taskId: string) {
    drawerId.value = undefined
    router.push({ path: '/tasks', query: { task: taskId } })
  }
  function taskProgressText(alert: AlertView) {
    const progress = alert.taskProgress
    if (progress.total === 0) return '暂无关联任务'
    return `已办结 ${progress.completed}/${progress.total}，进行中 ${progress.pendingAssignment + progress.inProgress + progress.pendingReview}，已撤销 ${progress.canceled}`
  }
</script>
<template>
  <section class="workspace">
    <div class="heading">
      <div>
        <h1>预警评估</h1>
        <p class="sub">核实来源记录与人员身份，评估后决定是否形成任务，并跟踪各项任务进度。</p>
      </div>
      <ElButton type="primary" :icon="Plus" :disabled="store.failure" @click="openRegister"
        >登记预警</ElButton
      >
    </div>
    <ElAlert
      v-if="store.failure"
      title="无法读取本地演示数据。请检查浏览器存储权限，或从身份菜单恢复初始演示数据。"
      type="error"
      :closable="false"
    />
    <div v-else class="page-content ledger">
      <div class="filters">
        <ElInput
          v-model="query"
          placeholder="搜索预警编号、来源部门、来源记录、人员或地点"
          aria-label="搜索预警"
          clearable
          :prefix-icon="Search"
        />
        <ElSelect v-model="category" placeholder="全部业务维度" aria-label="业务维度" clearable
          ><ElOption v-for="c in categories" :key="c" :value="c"
        /></ElSelect>
        <ElSelect v-model="level" placeholder="全部风险等级" aria-label="风险等级" clearable
          ><ElOption v-for="l in levels" :key="l" :value="l"
        /></ElSelect>
        <ElButton :icon="RefreshLeft" @click="reset">重置</ElButton>
      </div>
      <div class="overview">
        <div class="states"
          ><button
            v-for="tab in tabs"
            :key="tab.value"
            :aria-pressed="filter === tab.value"
            @click="filter = tab.value"
            >{{ tab.value || '全部' }} <b>{{ tab.count }}</b></button
          ></div
        >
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
        empty-text="暂无符合条件的预警"
        :pagination="{ current: page, size, total: filtered.length }"
        :pagination-options="{
          layout: mobile ? 'prev, pager, next' : 'total, sizes, prev, pager, next',
          pageSizes: [10, 20, 50],
          align: mobile ? 'center' : 'right'
        }"
        @pagination:current-change="page = $event"
        @pagination:size-change="size = $event"
      >
        <ElTableColumn label="来源部门 / 记录" min-width="166" show-overflow-tooltip
          ><template #default="{ row }"
            ><button class="item-title" @click="drawerId = row.id">{{
              row.source.department
            }}</button
            ><small>{{ row.source.recordId }} · {{ row.id }}</small></template
          ></ElTableColumn
        >
        <ElTableColumn label="业务维度 / 等级" min-width="128"
          ><template #default="{ row }"
            >{{ row.category
            }}<small
              ><span class="risk" :class="'level' + levels.indexOf(row.level)">{{
                row.level
              }}</span></small
            ></template
          ></ElTableColumn
        >
        <ElTableColumn label="涉及人员 / 核实" min-width="136" show-overflow-tooltip
          ><template #default="{ row }"
            ><button class="item-title" @click="drawerId = row.id">{{
              row.personName || '身份待核实'
            }}</button
            ><small
              ><ElTag :type="identityType(row.identityStatus)" effect="light" size="small">{{
                row.identityStatus
              }}</ElTag>
              <span v-if="row.mergedIntoAlertId">已合并至 {{ row.mergedIntoAlertId }}</span
              ><span v-else-if="row.mergedAlerts.length"
                >合并 {{ row.mergedAlerts.length }} 条</span
              ></small
            ></template
          ></ElTableColumn
        >
        <ElTableColumn label="触发时间 / 地点" min-width="160" show-overflow-tooltip
          ><template #default="{ row }"
            >{{ row.time }}<small>{{ row.place || '未填写地点' }}</small></template
          ></ElTableColumn
        >
        <ElTableColumn label="最新评估" min-width="150"
          ><template #default="{ row }"
            ><ElTag
              v-if="row.latestEvaluation"
              :type="evaluationType(row.latestEvaluation.outcome)"
              effect="light"
              size="small"
              >{{ row.latestEvaluation.outcome }}</ElTag
            >
            <ElTag v-else type="info" effect="light" size="small">尚未评估</ElTag>
            <small v-if="row.needsReevaluation" class="late">待重新评估</small>
            <small v-else-if="row.latestEvaluation">{{ row.latestEvaluation.at }}</small></template
          ></ElTableColumn
        >
        <ElTableColumn label="关联任务进度" min-width="190" show-overflow-tooltip
          ><template #default="{ row }"
            ><span>{{ taskProgressText(row) }}</span
            ><small v-if="row.taskProgress.overdue" class="late"
              >逾期 {{ row.taskProgress.overdue }} 项</small
            ></template
          ></ElTableColumn
        >
        <ElTableColumn label="操作" :fixed="mobile ? false : 'right'" width="86" align="right"
          ><template #default="{ row }"
            ><ElButton link type="primary" @click="drawerId = row.id">详情</ElButton></template
          ></ElTableColumn
        >
      </ArtTable>
    </div>

    <AlertDrawer
      v-if="drawerId"
      :alert-id="drawerId"
      @close="drawerId = undefined"
      @open-task="openTask"
      @open-alert="drawerId = $event"
    />

    <ElDrawer
      v-model="registerOpen"
      title="登记预警"
      size="min(100%, 520px)"
      append-to-body
      :close-on-click-modal="false"
    >
      <ElForm label-position="top" class="drawer-form" @submit.prevent="submitRegister">
        <p class="notice">每条来源记录单独形成预警；仅限本地演示，请勿填写真实个人信息。</p>
        <ElFormItem label="来源部门" required
          ><ElInput
            v-model.trim="registerForm.department"
            maxlength="40"
            placeholder="例如：县人民医院"
        /></ElFormItem>
        <ElFormItem label="来源记录编号" required
          ><ElInput
            v-model.trim="registerForm.recordId"
            maxlength="40"
            placeholder="例如：YY-2027-001"
        /></ElFormItem>
        <ElFormItem label="业务维度" required
          ><ElSelect v-model="registerForm.category"
            ><ElOption v-for="c in categories" :key="c" :value="c" /></ElSelect
        ></ElFormItem>
        <ElFormItem label="风险等级" required
          ><ElRadioGroup v-model="registerForm.level"
            ><ElRadio v-for="l in levels" :key="l" :value="l">{{ l }}</ElRadio></ElRadioGroup
          ></ElFormItem
        >
        <ElFormItem label="触发时间" required
          ><ElDatePicker
            v-model="registerForm.time"
            type="datetime"
            format="YYYY-MM-DD HH:mm"
            value-format="YYYY-MM-DD HH:mm"
        /></ElFormItem>
        <ElFormItem label="触发地点"
          ><ElInput v-model.trim="registerForm.place" maxlength="60" placeholder="填写触发地点"
        /></ElFormItem>
        <ElFormItem label="涉及人员（可选）"
          ><ElSelect
            v-model="registerForm.personId"
            filterable
            clearable
            placeholder="未确认身份可留空，进入身份核实"
            ><ElOption
              v-for="person in activePeople"
              :key="person.id"
              :value="person.id"
              :label="`${person.name} · ${person.id}`"
          /></ElSelect>
        </ElFormItem>
        <p class="hint"
          >登记后不会直接指派责任单位；预警须经平台管理员核实与评估，再决定是否形成任务。</p
        >
      </ElForm>
      <template #footer>
        <ElButton @click="registerOpen = false">取消</ElButton>
        <ElButton type="primary" @click="submitRegister">保存预警</ElButton>
      </template>
    </ElDrawer>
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
  .ledger {
    border: 1px solid var(--default-border);
  }
  .filters .el-input {
    width: min(360px, 100%);
  }
  .filters .el-select {
    width: 156px;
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
  .risk {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .risk:before {
    content: '';
    width: 7px;
    height: 7px;
    background: var(--dot);
    border-radius: 50%;
  }
  .level0 {
    --dot: #db4545;
  }
  .level1 {
    --dot: #e29b20;
  }
  .level2 {
    --dot: #4786db;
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
  .notice,
  .hint {
    background: var(--el-fill-color-light);
    padding: 12px 16px;
    border-radius: 6px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  .notice {
    margin-bottom: 18px;
    color: var(--el-text-color-primary);
  }
  .drawer-form :deep(.el-date-editor) {
    width: 100%;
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
  }
</style>
