<script setup lang="ts">
  import { Plus } from '@element-plus/icons-vue'
  import { useBusiness } from '@/business/store'
  import { categories, levels, localTime, units } from '@/business/model'
  import type { Category, RiskLevel } from '@/business/model'
  import type { SourceChangeDecision } from '@/business/workflow'
  import { identityType, evaluationType, taskStateType } from './helpers'

  type TaskDraft = {
    title: string
    requirements: string
    unit: string
    dueDate: string
  }

  const props = defineProps<{ alertId: string }>()
  const emit = defineEmits<{ close: []; 'open-task': [id: string]; 'open-alert': [id: string] }>()
  const store = useBusiness()
  const visible = ref(true)
  const alert = computed(() => store.alerts.find((item) => item.id === props.alertId))

  const verifyPersonId = ref('')
  const unconfirmReason = ref('')
  const evaluationOutcome = ref<'无需形成任务' | '形成任务'>('形成任务')
  const evaluationExplanation = ref('')
  const evaluationTasks = ref<TaskDraft[]>([])
  const reassessOpen = ref(false)
  const reassessOutcome = ref<'无需形成任务' | '形成任务'>('无需形成任务')
  const reassessExplanation = ref('')
  const reassessTasks = ref<TaskDraft[]>([])
  const reassessDecisions = ref<Record<string, { cancel: boolean; reason: string }>>({})
  const addTaskOpen = ref(false)
  const addTaskForm = ref({ ...blankTask(), reason: '' })
  const correctionCategory = ref<Category>('防性侵')
  const correctionLevel = ref<RiskLevel>('中风险')
  const correctionReason = ref('')
  const mergeIds = ref<string[]>([])
  const mergeReason = ref('')
  const reverseReason = ref('')
  const reverseTargets = ref<Record<string, { alertId: string; reason: string }>>({})
  const sourceType = ref<'更正' | '撤回'>('更正')
  const sourceDescription = ref('')
  const sourceReason = ref('')
  const sourceDecisions = ref<Record<string, { decision: SourceChangeDecision; note: string }>>({})

  function blankTask(): TaskDraft {
    return {
      title: '',
      requirements: '',
      unit: units[0],
      dueDate: localTime(Date.now() + 24 * 3600000)
    }
  }
  function resetForms() {
    verifyPersonId.value = ''
    unconfirmReason.value = ''
    evaluationOutcome.value = '形成任务'
    evaluationExplanation.value = ''
    evaluationTasks.value = [blankTask()]
    reassessOpen.value = false
    reassessOutcome.value = '无需形成任务'
    reassessExplanation.value = ''
    reassessTasks.value = [blankTask()]
    reassessDecisions.value = {}
    addTaskOpen.value = false
    addTaskForm.value = { ...blankTask(), reason: '' }
    correctionCategory.value = alert.value?.category ?? '防性侵'
    correctionLevel.value = alert.value?.level ?? '中风险'
    correctionReason.value = ''
    mergeIds.value = []
    mergeReason.value = ''
    reverseReason.value = ''
    reverseTargets.value = {}
    sourceType.value = '更正'
    sourceDescription.value = ''
    sourceReason.value = ''
    sourceDecisions.value = {}
    syncForms()
  }
  function syncForms() {
    const current = alert.value
    if (!current) return
    if (evaluationTasks.value.length === 0) evaluationTasks.value = [blankTask()]
    if (reassessTasks.value.length === 0) reassessTasks.value = [blankTask()]
    for (const task of current.tasks) {
      if (!reverseTargets.value[task.id]) {
        reverseTargets.value[task.id] = { alertId: current.id, reason: '' }
      }
      if (task.state !== '已撤销' && !reassessDecisions.value[task.id]) {
        reassessDecisions.value[task.id] = { cancel: false, reason: '' }
      }
    }
    for (const change of current.sourceChanges) {
      if (!sourceDecisions.value[change.id]) {
        sourceDecisions.value[change.id] = {
          decision: '维持现有预警与任务',
          note: ''
        }
      }
    }
  }
  watch(
    () => props.alertId,
    () => resetForms(),
    { immediate: true }
  )
  watch(
    () => {
      const current = alert.value
      if (!current) return ''
      return [
        current.id,
        current.category,
        current.level,
        current.identityStatus,
        current.evaluations.length,
        current.needsReevaluation,
        current.tasks.map((task) => `${task.id}:${task.state}`).join(','),
        current.sourceChanges.map((change) => change.id).join(',')
      ].join('|')
    },
    () => {
      const current = alert.value
      if (!current) return
      correctionCategory.value = current.category
      correctionLevel.value = current.level
      syncForms()
    }
  )

  const activePeople = computed(() => store.people.filter((person) => person.active))
  const evaluatedTaskIds = computed(
    () => new Set((alert.value?.evaluations ?? []).flatMap((item) => item.taskIds))
  )
  const addedTaskCount = computed(
    () => alert.value?.tasks.filter((task) => !evaluatedTaskIds.value.has(task.id)).length ?? 0
  )
  function isAddedTask(taskId: string) {
    return !evaluatedTaskIds.value.has(taskId)
  }
  const reevaluationHint = computed(() => {
    const current = alert.value
    if (!current?.needsReevaluation) return ''
    if (current.identityStatus !== '待评估')
      return '预警已标记“待重新评估”，请先完成身份核实后再重新评估。'
    if ((current.mergedAlertIds?.length ?? 0) > 0)
      return '合并后需重新评估：保留既有评估与来源记录，请记录新的评估结论。'
    if (current.sourceChanges.some((item) => item.decision?.decision === '重新评估预警'))
      return '来源数据变更处理决定要求重新评估：既有评估与任务状态不会自动改写，请重新记录评估结论。'
    return '请重新记录评估结论；既有评估与任务状态保留。'
  })
  const eligibleMergeAlerts = computed(() => {
    const current = alert.value
    if (!current) return []
    return store.alerts.filter(
      (item) =>
        item.id !== current.id &&
        !item.mergedIntoAlertId &&
        !(item.mergedAlertIds?.length ?? 0) &&
        item.tasks.length === 0
    )
  })

  function submit(action: () => boolean, message: string) {
    if (!action()) return false
    ElMessage.success(message)
    return true
  }
  function submitVerify() {
    const current = alert.value
    if (!current) return
    if (
      submit(
        () =>
          store.runWorkflow((flow) =>
            flow.verifyIdentity(current.id, verifyPersonId.value, localTime())
          ),
        '已关联人员并进入待评估'
      )
    ) {
      verifyPersonId.value = ''
    }
  }
  function submitUnconfirmed() {
    const current = alert.value
    if (!current) return
    if (
      submit(
        () =>
          store.runWorkflow((flow) =>
            flow.markIdentityUnconfirmed(current.id, unconfirmReason.value, localTime())
          ),
        '已标记身份无法确认'
      )
    ) {
      unconfirmReason.value = ''
    }
  }
  function reopenVerification() {
    const current = alert.value
    if (!current) return
    submit(
      () => store.runWorkflow((flow) => flow.reopenIdentityVerification(current.id, localTime())),
      '已重新打开核实'
    )
  }
  function submitEvaluation() {
    const current = alert.value
    if (!current) return
    const outcome = evaluationOutcome.value
    const ok =
      outcome === '无需形成任务'
        ? submit(
            () =>
              store.runWorkflow((flow) =>
                flow.evaluateAlert(
                  current.id,
                  { outcome, explanation: evaluationExplanation.value },
                  localTime()
                )
              ),
            '已记录评估结论'
          )
        : submit(
            () =>
              store.runWorkflow((flow) =>
                flow.evaluateAlert(
                  current.id,
                  {
                    outcome,
                    explanation: evaluationExplanation.value,
                    tasks: evaluationTasks.value.map((task) => ({ ...task }))
                  },
                  localTime()
                )
              ),
            '已评估并创建任务'
          )
    if (ok) {
      evaluationExplanation.value = ''
      evaluationTasks.value = [blankTask()]
    }
  }
  function openReassess() {
    const current = alert.value
    if (!current) return
    reassessOpen.value = true
    reassessOutcome.value = '无需形成任务'
    reassessExplanation.value = ''
    reassessTasks.value = [blankTask()]
    const decisions: Record<string, { cancel: boolean; reason: string }> = {}
    for (const task of current.tasks) {
      if (task.state !== '已撤销') decisions[task.id] = { cancel: false, reason: '' }
    }
    reassessDecisions.value = decisions
  }
  function submitReassess() {
    const current = alert.value
    if (!current || !reassessOpen.value) return
    const outcome = reassessOutcome.value
    let ok = false
    if (outcome === '无需形成任务') {
      const taskDecisions = Object.entries(reassessDecisions.value).map(([taskId, value]) => ({
        taskId,
        cancel: value.cancel,
        ...(value.reason.trim() ? { reason: value.reason.trim() } : {})
      }))
      ok = submit(
        () =>
          store.runWorkflow((flow) =>
            flow.reassessAlert(
              current.id,
              {
                outcome,
                explanation: reassessExplanation.value,
                taskDecisions
              },
              localTime()
            )
          ),
        '已重新评估预警'
      )
    } else {
      ok = submit(
        () =>
          store.runWorkflow((flow) =>
            flow.reassessAlert(
              current.id,
              {
                outcome,
                explanation: reassessExplanation.value,
                tasks: reassessTasks.value.map((task) => ({ ...task }))
              },
              localTime()
            )
          ),
        '已重新评估并创建任务'
      )
    }
    if (ok) reassessOpen.value = false
  }
  function submitAddTask() {
    const current = alert.value
    if (!current) return
    const form = addTaskForm.value
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.addTask(
            current.id,
            {
              title: form.title,
              requirements: form.requirements,
              unit: form.unit,
              dueDate: form.dueDate
            },
            form.reason,
            localTime()
          )
        ),
      '已补建任务'
    )
    if (ok) {
      addTaskForm.value = { ...blankTask(), reason: '' }
      addTaskOpen.value = false
    }
  }
  function submitCorrection() {
    const current = alert.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.correctAlertRisk(
            current.id,
            {
              category: correctionCategory.value,
              level: correctionLevel.value,
              reason: correctionReason.value
            },
            localTime()
          )
        ),
      '已更正风险类别或等级'
    )
    if (ok) correctionReason.value = ''
  }
  function submitMerge() {
    const current = alert.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.mergeAlerts(
            current.id,
            { mergedAlertIds: mergeIds.value, reason: mergeReason.value },
            localTime()
          )
        ),
      '已合并预警并进入待重新评估'
    )
    if (ok) {
      mergeIds.value = []
      mergeReason.value = ''
    }
  }
  function submitReverseMerge() {
    const current = alert.value
    if (!current) return
    const taskAssignments = current.tasks.map((task) => {
      const target = reverseTargets.value[task.id] ?? { alertId: current.id, reason: '' }
      return {
        taskId: task.id,
        alertId: target.alertId,
        ...(target.reason.trim() ? { reason: target.reason.trim() } : {})
      }
    })
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.reverseMerge(
            current.id,
            {
              ...(reverseReason.value.trim() ? { reason: reverseReason.value.trim() } : {}),
              ...(taskAssignments.length > 0 ? { taskAssignments } : {})
            },
            localTime()
          )
        ),
      taskAssignments.length > 0 ? '已撤销合并并分配任务归属' : '已撤销合并'
    )
    if (ok) {
      reverseReason.value = ''
      reverseTargets.value = {}
    }
  }
  function submitSourceChange() {
    const current = alert.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.recordSourceChange(
            current.id,
            {
              type: sourceType.value,
              description: sourceDescription.value,
              reason: sourceReason.value
            },
            localTime()
          )
        ),
      '已记录来源数据变更'
    )
    if (ok) {
      sourceDescription.value = ''
      sourceReason.value = ''
    }
  }
  function submitSourceDecision(changeId: string) {
    const current = alert.value
    if (!current) return
    const value = sourceDecisions.value[changeId] ?? {
      decision: '维持现有预警与任务' as SourceChangeDecision,
      note: ''
    }
    submit(
      () =>
        store.runWorkflow((flow) =>
          flow.decideSourceChange(
            current.id,
            changeId,
            { decision: value.decision, note: value.note },
            localTime()
          )
        ),
      '已记录来源变更处理决定'
    )
  }
  function personName(personId: string | null | undefined) {
    if (!personId) return '未关联'
    return store.byId.get(personId)?.name ?? personId
  }
  function taskTitle(taskId: string) {
    return store.tasks.find((task) => task.id === taskId)?.title ?? taskId
  }
  function addEvaluationTask() {
    evaluationTasks.value.push(blankTask())
  }
  function addReassessTask() {
    reassessTasks.value.push(blankTask())
  }
  function removeTaskRow(list: TaskDraft[], index: number) {
    list.splice(index, 1)
  }
</script>
<template>
  <ElDrawer
    v-model="visible"
    :title="alert ? `预警详情 · ${alert.id}` : '预警详情'"
    size="min(100%, 760px)"
    append-to-body
    :close-on-click-modal="true"
    @closed="emit('close')"
  >
    <div v-if="alert" class="record">
      <p class="notice">
        <strong>{{ alert.source.department }} · {{ alert.source.recordId }}</strong
        ><br />
        {{ alert.id }} · {{ alert.category }} · {{ alert.level }} · 触发于 {{ alert.time }} ·
        {{ alert.place || '未填写地点' }}<br />
        涉及人员：{{ alert.personName || '待核实身份' }}
        <ElTag :type="identityType(alert.identityStatus)" effect="light" size="small">{{
          alert.identityStatus
        }}</ElTag>
        <ElTag
          v-if="alert.latestEvaluation"
          :type="evaluationType(alert.latestEvaluation.outcome)"
          effect="light"
          size="small"
          >{{ alert.latestEvaluation.outcome }}</ElTag
        >
        <ElTag v-else type="info" effect="light" size="small">尚未评估</ElTag>
        <ElTag v-if="alert.needsReevaluation" type="warning" effect="light" size="small"
          >待重新评估</ElTag
        >
      </p>

      <dl class="meta">
        <dt>来源部门</dt>
        <dd>{{ alert.source.department }}</dd>
        <dt>来源记录</dt>
        <dd>{{ alert.source.recordId }}</dd>
        <dt>业务维度 / 等级</dt>
        <dd>{{ alert.category }} · {{ alert.level }}</dd>
        <dt>触发时间 / 地点</dt>
        <dd>{{ alert.time }} · {{ alert.place || '未填写' }}</dd>
        <dt>涉及人员</dt>
        <dd>{{ alert.personName || '待核实' }}（{{ alert.personId || '未关联' }}）</dd>
        <dt>创建 / 更新</dt>
        <dd>{{ alert.createdAt }} / {{ alert.updatedAt }}</dd>
      </dl>

      <section>
        <h3>核实与人员身份</h3>
        <ElForm v-if="alert.identityStatus === '待核实'" label-position="top" @submit.prevent>
          <ElFormItem label="关联已确认人员" required>
            <div class="inline-form">
              <ElSelect
                v-model="verifyPersonId"
                filterable
                placeholder="按姓名或档案编号选择启用中的人员"
                no-data-text="暂无启用中的重点人员"
                ><ElOption
                  v-for="person in activePeople"
                  :key="person.id"
                  :value="person.id"
                  :label="`${person.name} · ${person.id} · ${person.place}`"
              /></ElSelect>
              <ElButton type="primary" :disabled="!verifyPersonId" @click="submitVerify"
                >关联人员</ElButton
              >
            </div>
          </ElFormItem>
          <ElFormItem label="身份无法确认说明">
            <div class="inline-form">
              <ElInput
                v-model.trim="unconfirmReason"
                maxlength="200"
                placeholder="填写无法确认身份的原因"
              />
              <ElButton :disabled="!unconfirmReason" @click="submitUnconfirmed"
                >标记身份无法确认</ElButton
              >
            </div>
          </ElFormItem>
        </ElForm>
        <div v-else-if="alert.identityStatus === '身份无法确认'" class="action-line">
          <span
            >该预警身份核实已结束为“身份无法确认”，未形成任务。获得新线索后可重新打开核实。</span
          >
          <ElButton type="primary" plain @click="reopenVerification">重新打开核实</ElButton>
        </div>
        <div v-else class="action-line">
          <span>已确认涉及人员：{{ alert.personName }}（{{ alert.personId }}）</span>
        </div>
        <ElTimeline class="timeline">
          <ElTimelineItem
            v-for="(item, index) in alert.verificationHistory"
            :key="`${item.at}-${index}`"
            :timestamp="item.at"
            placement="top"
            :type="index === alert.verificationHistory.length - 1 ? 'primary' : 'info'"
          >
            <strong>{{ item.action }}</strong> · {{ item.operator.name }}
            <p v-if="item.personId"
              >关联人员：{{ personName(item.personId) }}（{{ item.personId }}）</p
            >
            <p v-if="item.reason">说明：{{ item.reason }}</p>
          </ElTimelineItem>
        </ElTimeline>
      </section>

      <section>
        <h3>预警评估</h3>
        <div class="outcome">
          <template v-if="alert.latestEvaluation">
            <div class="outcome-head">
              <span>最新评估结论</span>
              <ElTag :type="evaluationType(alert.latestEvaluation.outcome)" effect="light">{{
                alert.latestEvaluation.outcome
              }}</ElTag>
              <span v-if="alert.needsReevaluation" class="warn">待重新评估</span>
            </div>
            <p>{{ alert.latestEvaluation.explanation || '未填写评估说明' }}</p>
            <small
              >{{ alert.latestEvaluation.operator.name }} · {{ alert.latestEvaluation.at }}
              <template v-if="alert.latestEvaluation.taskIds.length">
                · 关联任务：{{
                  alert.latestEvaluation.taskIds.map((id) => `${taskTitle(id)}（${id}）`).join('、')
                }}
              </template>
            </small>
          </template>
          <template v-else>
            <div class="outcome-head"><span>最新评估结论</span></div>
            <p>尚未评估。核实身份后由平台管理员记录“无需形成任务”或“形成任务”。</p>
          </template>
          <p v-if="alert.needsReevaluation" class="hint">{{ reevaluationHint }}</p>
          <p
            v-if="alert.latestEvaluation?.outcome === '无需形成任务' && addedTaskCount > 0"
            class="hint"
          >
            评估结论为“无需形成任务”，另有
            {{ addedTaskCount }} 项评估后补建任务，原评估结论继续保留。
          </p>
        </div>

        <ElForm
          v-if="
            !alert.mergedIntoAlertId &&
            alert.identityStatus === '待评估' &&
            (alert.evaluations.length === 0 || alert.needsReevaluation)
          "
          label-position="top"
          class="form-block"
          @submit.prevent="submitEvaluation"
        >
          <h4>{{
            alert.evaluations.length > 0 && alert.needsReevaluation ? '重新评估预警' : '记录评估'
          }}</h4>
          <ElFormItem label="评估结论" required>
            <ElRadioGroup v-model="evaluationOutcome">
              <ElRadio value="无需形成任务">无需形成任务</ElRadio>
              <ElRadio value="形成任务">形成任务</ElRadio>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem
            :label="
              evaluationOutcome === '无需形成任务' ? '无需形成任务的说明' : '评估说明（可选）'
            "
            :required="evaluationOutcome === '无需形成任务'"
          >
            <ElInput
              v-model.trim="evaluationExplanation"
              type="textarea"
              :rows="2"
              maxlength="300"
              show-word-limit
              placeholder="记录判断依据与责任说明"
            />
          </ElFormItem>
          <template v-if="evaluationOutcome === '形成任务'">
            <p class="hint">至少创建一项任务；每项任务独立派发、办理和审核。</p>
            <div v-for="(task, index) in evaluationTasks" :key="index" class="task-draft">
              <div class="draft-head">
                <strong>任务 {{ index + 1 }}</strong>
                <ElButton
                  v-if="evaluationTasks.length > 1"
                  link
                  type="danger"
                  @click="removeTaskRow(evaluationTasks, index)"
                  >移除</ElButton
                >
              </div>
              <ElFormItem label="任务标题" required
                ><ElInput v-model.trim="task.title" maxlength="60"
              /></ElFormItem>
              <ElFormItem label="办理要求" required
                ><ElInput
                  v-model.trim="task.requirements"
                  type="textarea"
                  :rows="2"
                  maxlength="300"
              /></ElFormItem>
              <div class="two-col">
                <ElFormItem label="分管单位" required
                  ><ElSelect v-model="task.unit"
                    ><ElOption v-for="u in units" :key="u" :value="u" /></ElSelect
                ></ElFormItem>
                <ElFormItem label="截止时间" required
                  ><ElDatePicker
                    v-model="task.dueDate"
                    type="datetime"
                    format="YYYY-MM-DD HH:mm"
                    value-format="YYYY-MM-DD HH:mm"
                /></ElFormItem>
              </div>
            </div>
            <ElButton plain :icon="Plus" @click="addEvaluationTask">添加任务</ElButton>
          </template>
          <div class="form-actions">
            <ElButton type="primary" @click="submitEvaluation">保存评估</ElButton>
          </div>
        </ElForm>

        <template v-else>
          <div
            v-if="
              alert.identityStatus === '待评估' &&
              !alert.needsReevaluation &&
              alert.evaluations.length > 0 &&
              !alert.mergedIntoAlertId
            "
            class="form-actions"
          >
            <ElButton plain @click="openReassess">{{
              reassessOpen ? '收起重新评估' : '重新评估'
            }}</ElButton>
          </div>
          <ElForm
            v-if="reassessOpen"
            label-position="top"
            class="form-block"
            @submit.prevent="submitReassess"
          >
            <h4>重新评估预警</h4>
            <p class="hint">保留全部既有评估；原评估结论与任务状态不会自动被覆盖。</p>
            <ElFormItem label="新的评估结论" required>
              <ElRadioGroup v-model="reassessOutcome">
                <ElRadio value="无需形成任务">无需形成任务</ElRadio>
                <ElRadio value="形成任务">形成任务</ElRadio>
              </ElRadioGroup>
            </ElFormItem>
            <ElFormItem
              :label="
                reassessOutcome === '无需形成任务' ? '无需形成任务的说明' : '评估说明（可选）'
              "
              :required="reassessOutcome === '无需形成任务'"
            >
              <ElInput
                v-model.trim="reassessExplanation"
                type="textarea"
                :rows="2"
                maxlength="300"
              />
            </ElFormItem>
            <template v-if="reassessOutcome === '无需形成任务'">
              <template v-if="Object.keys(reassessDecisions).length > 0">
                <p class="hint">请逐项决定是否撤销已有任务；未勾选的任务保持原状态。</p>
                <div
                  v-for="task in alert.tasks.filter((item) => item.state !== '已撤销')"
                  :key="task.id"
                  class="decision-row"
                >
                  <div>
                    <strong>{{ task.title }}</strong>
                    <ElTag :type="taskStateType(task.state)" effect="light" size="small">{{
                      task.state
                    }}</ElTag>
                  </div>
                  <ElCheckbox v-model="reassessDecisions[task.id].cancel">撤销该任务</ElCheckbox>
                  <ElInput
                    v-if="reassessDecisions[task.id].cancel"
                    v-model.trim="reassessDecisions[task.id].reason"
                    placeholder="填写撤销原因（必填）"
                  />
                </div>
              </template>
            </template>
            <template v-else>
              <div v-for="(task, index) in reassessTasks" :key="index" class="task-draft">
                <div class="draft-head">
                  <strong>新任务 {{ index + 1 }}</strong>
                  <ElButton
                    v-if="reassessTasks.length > 1"
                    link
                    type="danger"
                    @click="removeTaskRow(reassessTasks, index)"
                    >移除</ElButton
                  >
                </div>
                <ElFormItem label="任务标题" required
                  ><ElInput v-model.trim="task.title" maxlength="60"
                /></ElFormItem>
                <ElFormItem label="办理要求" required
                  ><ElInput
                    v-model.trim="task.requirements"
                    type="textarea"
                    :rows="2"
                    maxlength="300"
                /></ElFormItem>
                <div class="two-col">
                  <ElFormItem label="分管单位" required
                    ><ElSelect v-model="task.unit"
                      ><ElOption v-for="u in units" :key="u" :value="u" /></ElSelect
                  ></ElFormItem>
                  <ElFormItem label="截止时间" required
                    ><ElDatePicker
                      v-model="task.dueDate"
                      type="datetime"
                      format="YYYY-MM-DD HH:mm"
                      value-format="YYYY-MM-DD HH:mm"
                  /></ElFormItem>
                </div>
              </div>
              <ElButton plain :icon="Plus" @click="addReassessTask">添加任务</ElButton>
            </template>
            <div class="form-actions">
              <ElButton @click="reassessOpen = false">取消</ElButton>
              <ElButton type="primary" @click="submitReassess">保存重新评估</ElButton>
            </div>
          </ElForm>
          <div
            v-if="
              alert.identityStatus === '待评估' &&
              alert.evaluations.length > 0 &&
              !alert.needsReevaluation &&
              !alert.mergedIntoAlertId
            "
            class="form-actions add-task-toggle"
          >
            <ElButton link type="primary" @click="addTaskOpen = !addTaskOpen">{{
              addTaskOpen ? '收起补建任务' : '补建任务'
            }}</ElButton>
          </div>
          <ElForm
            v-if="addTaskOpen"
            label-position="top"
            class="form-block"
            @submit.prevent="submitAddTask"
          >
            <h4>补建任务</h4>
            <p class="hint">既有评估结论保持不变，需记录补建原因。</p>
            <ElFormItem label="任务标题" required
              ><ElInput v-model.trim="addTaskForm.title" maxlength="60"
            /></ElFormItem>
            <ElFormItem label="办理要求" required
              ><ElInput
                v-model.trim="addTaskForm.requirements"
                type="textarea"
                :rows="2"
                maxlength="300"
            /></ElFormItem>
            <div class="two-col">
              <ElFormItem label="分管单位" required
                ><ElSelect v-model="addTaskForm.unit"
                  ><ElOption v-for="u in units" :key="u" :value="u" /></ElSelect
              ></ElFormItem>
              <ElFormItem label="截止时间" required
                ><ElDatePicker
                  v-model="addTaskForm.dueDate"
                  type="datetime"
                  format="YYYY-MM-DD HH:mm"
                  value-format="YYYY-MM-DD HH:mm"
              /></ElFormItem>
            </div>
            <ElFormItem label="补建原因" required
              ><ElInput v-model.trim="addTaskForm.reason" maxlength="200"
            /></ElFormItem>
            <div class="form-actions">
              <ElButton type="primary" @click="submitAddTask">保存任务</ElButton>
            </div>
          </ElForm>
        </template>

        <template v-if="alert.evaluations.length > 0">
          <h4>评估历史</h4>
          <ElTimeline class="timeline">
            <ElTimelineItem
              v-for="(item, index) in alert.evaluations"
              :key="`${item.at}-${index}`"
              :timestamp="item.at"
              placement="top"
              :type="evaluationType(item.outcome)"
            >
              <strong>{{ item.outcome }}</strong> · {{ item.operator.name }}
              <p>{{ item.explanation || '未填写评估说明' }}</p>
              <p v-if="item.taskIds.length">
                关联任务：{{ item.taskIds.map((id) => `${taskTitle(id)}（${id}）`).join('、') }}
              </p>
            </ElTimelineItem>
          </ElTimeline>
        </template>
      </section>

      <section>
        <h3>关联任务与进度</h3>
        <p class="progress-line">
          共 {{ alert.taskProgress.total }} 项：待分派 {{ alert.taskProgress.pendingAssignment }} ·
          办理中 {{ alert.taskProgress.inProgress }} · 待审核
          {{ alert.taskProgress.pendingReview }} · 已办结 {{ alert.taskProgress.completed }} ·
          已撤销 {{ alert.taskProgress.canceled }}
          <span v-if="alert.taskProgress.overdue" class="warn"
            >· 逾期 {{ alert.taskProgress.overdue }}</span
          >
        </p>
        <p v-if="alert.tasks.length === 0" class="empty">
          该预警暂无关联任务。评估结论与任务状态分别记录，任务变化不会覆盖评估结论。
        </p>
        <template v-else>
          <p v-if="addedTaskCount > 0" class="hint">
            其中 {{ addedTaskCount }} 项为评估后补建任务，原评估结论继续保留。
          </p>
          <ul class="task-list">
            <li v-for="task in alert.tasks" :key="task.id">
              <div>
                <button class="link-title" @click="emit('open-task', task.id)">
                  {{ task.title }}
                </button>
                <ElTag v-if="isAddedTask(task.id)" type="info" effect="plain" size="small"
                  >补建任务</ElTag
                >
                <small
                  >{{ task.unit }} · {{ task.assigneeName || '待指派' }} · 截止 {{ task.dueDate }} ·
                  {{ task.id }}</small
                >
              </div>
              <div class="task-state">
                <ElTag :type="taskStateType(task.state)" effect="light" size="small">{{
                  task.state
                }}</ElTag>
                <ElButton link type="primary" @click="emit('open-task', task.id)"
                  >查看任务</ElButton
                >
              </div>
            </li>
          </ul>
        </template>
      </section>

      <section>
        <h3>风险类别与等级更正</h3>
        <ElForm label-position="top" class="form-block" @submit.prevent="submitCorrection">
          <div class="two-col">
            <ElFormItem label="更正后业务维度"
              ><ElSelect v-model="correctionCategory"
                ><ElOption v-for="c in categories" :key="c" :value="c" /></ElSelect
            ></ElFormItem>
            <ElFormItem label="更正后风险等级"
              ><ElSelect v-model="correctionLevel"
                ><ElOption v-for="l in levels" :key="l" :value="l" /></ElSelect
            ></ElFormItem>
          </div>
          <ElFormItem label="更正原因" required
            ><ElInput
              v-model.trim="correctionReason"
              placeholder="填写更正原因，保留原值与更正历史"
              maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" :disabled="!correctionReason" @click="submitCorrection"
              >记录更正</ElButton
            >
          </div>
        </ElForm>
        <ElTimeline v-if="alert.corrections.length" class="timeline">
          <ElTimelineItem
            v-for="(item, index) in alert.corrections"
            :key="`${item.at}-${index}`"
            :timestamp="item.at"
            placement="top"
          >
            <strong>{{ item.operator.name }}</strong> 将 {{ item.before.category }} /
            {{ item.before.level }} 更正为 {{ item.after.category }} / {{ item.after.level }}
            <p>原因：{{ item.reason }}</p>
          </ElTimelineItem>
        </ElTimeline>
        <p v-else class="empty">暂无风险更正记录。</p>
      </section>

      <section>
        <h3>合并与拆分</h3>
        <div v-if="alert.mergedIntoMain" class="action-line">
          <span
            >该预警已合并至主预警 {{ alert.mergedIntoMain.id }}（{{
              alert.mergedIntoMain.source.department
            }}
            / {{ alert.mergedIntoMain.source.recordId }}）。
          </span>
          <ElButton link type="primary" @click="emit('open-alert', alert.mergedIntoMain.id)"
            >查看主预警</ElButton
          >
        </div>
        <template v-if="alert.mergedAlerts.length > 0">
          <div class="merged-list">
            <div v-for="child in alert.mergedAlerts" :key="child.id" class="merged-item">
              <div>
                <strong>{{ child.source.department }} · {{ child.source.recordId }}</strong>
                <small
                  >{{ child.id }} · {{ child.category }} / {{ child.level }} ·
                  {{ child.identityStatus }}</small
                >
              </div>
              <ElButton link type="primary" @click="emit('open-alert', child.id)"
                >查看原预警</ElButton
              >
            </div>
          </div>
          <ElForm label-position="top" class="form-block" @submit.prevent="submitReverseMerge">
            <h4>撤销合并{{ alert.tasks.length > 0 ? '并拆分任务' : '' }}</h4>
            <p class="hint"
              >恢复原预警及各自来源记录。{{
                alert.tasks.length > 0
                  ? '请逐项指定任务归属；无法确定原来源的任务可留在主预警并填写原因。'
                  : '合并与撤销合并历史都会保留。'
              }}</p
            >
            <template v-if="alert.tasks.length > 0">
              <div v-for="task in alert.tasks" :key="task.id" class="split-row">
                <div>
                  <strong>{{ task.title }}</strong>
                  <small>{{ task.id }} · {{ task.unit }} · {{ task.state }}</small>
                </div>
                <ElSelect v-model="reverseTargets[task.id].alertId"
                  ><ElOption :value="alert.id" label="留在主预警" /><ElOption
                    v-for="child in alert.mergedAlerts"
                    :key="child.id"
                    :value="child.id"
                    :label="`${child.source.department} / ${child.source.recordId}（${child.id}）`"
                /></ElSelect>
                <ElInput
                  v-model.trim="reverseTargets[task.id].reason"
                  :placeholder="
                    reverseTargets[task.id].alertId === alert.id
                      ? '留在主预警的原因（必填）'
                      : '归属说明（可选）'
                  "
                />
              </div>
            </template>
            <ElFormItem label="撤销合并原因（可选）"
              ><ElInput v-model.trim="reverseReason" maxlength="200"
            /></ElFormItem>
            <div class="form-actions">
              <ElButton type="primary" @click="submitReverseMerge">{{
                alert.tasks.length > 0 ? '撤销合并并拆分任务' : '撤销合并'
              }}</ElButton>
            </div>
          </ElForm>
        </template>
        <ElForm
          v-else-if="!alert.mergedIntoMain && alert.tasks.length === 0"
          label-position="top"
          class="form-block"
          @submit.prevent="submitMerge"
        >
          <h4>合并预警</h4>
          <p class="hint">仅未关联任务的预警可以合并；合并后原预警与来源保留，主预警须重新评估。</p>
          <ElFormItem label="选择需要合并的预警" required>
            <ElSelect
              v-model="mergeIds"
              multiple
              filterable
              placeholder="选择同一事件的其他预警"
              no-data-text="暂无可合并的预警"
              ><ElOption
                v-for="item in eligibleMergeAlerts"
                :key="item.id"
                :value="item.id"
                :label="`${item.source.department} / ${item.source.recordId} · ${item.category} / ${item.level}（${item.id}）`"
            /></ElSelect>
          </ElFormItem>
          <ElFormItem label="合并原因（可选）"
            ><ElInput v-model.trim="mergeReason" maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" :disabled="mergeIds.length === 0" @click="submitMerge"
              >合并预警</ElButton
            >
          </div>
        </ElForm>
        <p v-else-if="alert.tasks.length > 0" class="empty">该预警已关联任务，不能参与合并。</p>
        <ElTimeline v-if="alert.mergeHistory.length" class="timeline">
          <ElTimelineItem
            v-for="(item, index) in alert.mergeHistory"
            :key="`${item.id}-${index}`"
            :timestamp="item.at"
            placement="top"
          >
            <strong>{{ item.action }}</strong> · {{ item.operator.name }}
            <p>主预警：{{ item.mainAlertId }}；原预警：{{ item.mergedAlertIds.join('、') }}</p>
            <p v-if="item.reason">原因：{{ item.reason }}</p>
            <template v-if="item.taskAssignments?.length">
              <p v-for="decision in item.taskAssignments" :key="decision.taskId">
                任务 {{ decision.taskId }} → {{ decision.alertId
                }}<template v-if="decision.reason">（{{ decision.reason }}）</template>
              </p>
            </template>
          </ElTimelineItem>
        </ElTimeline>
      </section>

      <section>
        <h3>来源数据更正与撤回</h3>
        <ElForm label-position="top" class="form-block" @submit.prevent="submitSourceChange">
          <ElFormItem label="来源数据变更类型" required>
            <ElRadioGroup v-model="sourceType">
              <ElRadio value="更正">更正</ElRadio>
              <ElRadio value="撤回">撤回</ElRadio>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem label="变更说明" required
            ><ElInput
              v-model.trim="sourceDescription"
              placeholder="描述上游来源数据的更正或撤回内容"
              maxlength="300"
          /></ElFormItem>
          <ElFormItem label="补充原因（可选）"
            ><ElInput v-model.trim="sourceReason" maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" :disabled="!sourceDescription" @click="submitSourceChange"
              >记录来源变更</ElButton
            >
          </div>
        </ElForm>
        <p class="hint">来源变更仅记录审计并提示平台管理员，不会自动改写预警结论或任务状态。</p>
        <div v-if="alert.sourceChanges.length === 0" class="empty">暂无来源数据变更记录。</div>
        <ul v-else class="source-list">
          <li v-for="change in alert.sourceChanges" :key="change.id">
            <div class="source-head">
              <ElTag
                :type="change.type === '更正' ? 'warning' : 'danger'"
                effect="light"
                size="small"
                >{{ change.type }}</ElTag
              >
              <strong>{{ change.description }}</strong>
            </div>
            <small>{{ change.operator.name }} · {{ change.at }}</small>
            <p v-if="change.reason">原因：{{ change.reason }}</p>
            <div v-if="change.decision" class="decision-done">
              <strong>处理决定：{{ change.decision.decision }}</strong>
              <small>{{ change.decision.operator.name }} · {{ change.decision.at }}</small>
              <p v-if="change.decision.note">说明：{{ change.decision.note }}</p>
              <p
                v-if="change.decision.decision === '重新评估预警' && alert.needsReevaluation"
                class="hint"
              >
                {{
                  alert.identityStatus === '待评估'
                    ? '预警已标记“待重新评估”，请在上方“预警评估”完成重新评估。'
                    : '预警已标记“待重新评估”，请先完成身份核实后再重新评估。'
                }}
              </p>
            </div>
            <div v-else class="decision-form">
              <ElSelect v-model="sourceDecisions[change.id].decision"
                ><ElOption value="维持现有预警与任务" label="维持现有预警与任务" /><ElOption
                  value="重新评估预警"
                  label="重新评估预警" /><ElOption value="调整关联任务" label="调整关联任务"
              /></ElSelect>
              <ElInput
                v-model.trim="sourceDecisions[change.id].note"
                placeholder="处理说明（可选）"
              />
              <ElButton type="primary" plain @click="submitSourceDecision(change.id)"
                >提交处理决定</ElButton
              >
            </div>
          </li>
        </ul>
      </section>
    </div>
  </ElDrawer>
</template>
<style scoped>
  .record {
    font-size: 14px;
    line-height: 1.75;
    overflow-wrap: anywhere;
    color: var(--el-text-color-primary);
  }
  .notice {
    background: var(--el-fill-color-light);
    padding: 12px 16px;
    border-radius: 6px;
    margin-bottom: 18px;
  }
  .meta {
    display: grid;
    grid-template-columns: 120px 1fr;
    gap: 8px 12px;
  }
  dt {
    color: var(--el-text-color-regular);
  }
  dd {
    white-space: pre-line;
  }
  section {
    margin-top: 26px;
    padding-top: 6px;
    border-top: 1px solid var(--el-border-color-lighter);
  }
  h3 {
    font-weight: 600;
    font-size: 16px;
    margin: 12px 0;
  }
  h4 {
    font-weight: 600;
    font-size: 14px;
    margin: 14px 0 8px;
  }
  .timeline {
    padding-left: 4px;
    margin-top: 12px;
  }
  .timeline p {
    white-space: pre-line;
    color: var(--el-text-color-regular);
  }
  .outcome {
    background: var(--el-fill-color-light);
    border-radius: 6px;
    padding: 12px 16px;
    margin-bottom: 14px;
  }
  .outcome-head {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 600;
    margin-bottom: 4px;
  }
  .outcome p {
    margin: 4px 0;
  }
  .outcome small,
  .merged-item small,
  .task-list small,
  .split-row small,
  .source-list small {
    display: block;
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 19px;
  }
  .form-block {
    background: var(--el-fill-color-lighter);
    border-radius: 6px;
    padding: 12px 16px;
    margin: 12px 0;
  }
  .form-actions {
    display: flex;
    gap: 10px;
    margin-top: 4px;
  }
  .form-block :deep(.el-date-editor) {
    width: 100%;
  }
  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .inline-form {
    display: flex;
    gap: 10px;
    width: 100%;
  }
  .inline-form .el-select,
  .inline-form .el-input {
    flex: 1;
  }
  .action-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .hint {
    background: var(--el-fill-color-light);
    padding: 8px 12px;
    border-radius: 6px;
    font-size: 13px;
    color: var(--el-text-color-regular);
    margin: 6px 0 10px;
  }
  .empty {
    color: var(--el-text-color-regular);
    font-size: 13px;
    padding: 8px 0;
  }
  .task-draft,
  .split-row,
  .decision-row {
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    padding: 10px 12px;
    margin-bottom: 10px;
  }
  .draft-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .task-list,
  .source-list {
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
  }
  .task-list li,
  .merged-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .task-state {
    display: flex;
    align-items: center;
    gap: 10px;
    white-space: nowrap;
  }
  .link-title {
    cursor: pointer;
    color: var(--el-text-color-primary);
    font-weight: 500;
    text-align: left;
    background: none;
    border: none;
    padding: 0;
    font-size: 14px;
  }
  .link-title:hover {
    color: var(--el-color-primary);
  }
  .merged-list {
    margin-bottom: 12px;
  }
  .split-row {
    display: grid;
    gap: 8px;
  }
  .source-list li {
    padding: 10px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .source-head {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .decision-form {
    display: grid;
    grid-template-columns: 180px 1fr auto;
    gap: 8px;
    margin-top: 8px;
  }
  .decision-done {
    background: var(--el-fill-color-light);
    border-radius: 6px;
    padding: 8px 10px;
    margin-top: 8px;
  }
  .decision-row {
    display: grid;
    gap: 6px;
  }
  .decision-row > div {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .progress-line {
    margin: 0 0 8px;
  }
  .warn {
    color: var(--el-color-warning);
    font-size: 12px;
  }
  button:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
  @media (max-width: 640px) {
    .two-col,
    .decision-form {
      grid-template-columns: 1fr;
    }
    .inline-form {
      flex-direction: column;
    }
    .meta {
      grid-template-columns: 100px 1fr;
    }
  }
</style>
