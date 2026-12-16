<script setup lang="ts">
  import { useBusiness } from '@/business/store'
  import { localTime, units } from '@/business/model'
  import type { TaskResponseResult } from '@/business/workflow'
  import { taskStateType, isOverdueTask, historyDetail, evaluationType } from './helpers'

  const props = defineProps<{ taskId: string }>()
  const emit = defineEmits<{ close: []; 'open-task': [id: string]; 'open-alert': [id: string] }>()
  const store = useBusiness()
  const visible = ref(true)
  const now = useNow({ interval: 30000 })
  const task = computed(() => store.tasks.find((item) => item.id === props.taskId))

  const assignAssigneeId = ref('')
  const assignReason = ref('')
  const reassignAssigneeId = ref('')
  const reassignReason = ref('')
  const changeUnit = ref('')
  const changeReason = ref('')
  const responseExplanation = ref('')
  const responseResult = ref<TaskResponseResult>('已完成')
  const responseReason = ref('')
  const reviewDecision = ref<'通过' | '退回'>('通过')
  const reviewComment = ref('')
  const extensionDueDate = ref('')
  const extensionReason = ref('')
  const cancellationReason = ref('')
  const cancelReason = ref('')
  const followUpNote = ref('')
  const relatedForm = ref({
    title: '',
    requirements: '',
    unit: units[0],
    dueDate: localTime(Date.now() + 48 * 3600000),
    reason: ''
  })
  const requestDecisions = ref<Record<string, { decision: '批准' | '拒绝'; reason: string }>>({})

  function resetForms() {
    assignAssigneeId.value = ''
    assignReason.value = ''
    reassignAssigneeId.value = ''
    reassignReason.value = ''
    changeUnit.value = ''
    changeReason.value = ''
    responseExplanation.value = ''
    responseResult.value = '已完成'
    responseReason.value = ''
    reviewDecision.value = '通过'
    reviewComment.value = ''
    extensionDueDate.value = ''
    extensionReason.value = ''
    cancellationReason.value = ''
    cancelReason.value = ''
    followUpNote.value = ''
    relatedForm.value = {
      title: '',
      requirements: '',
      unit: task.value?.unit ?? units[0],
      dueDate: localTime(Date.now() + 48 * 3600000),
      reason: ''
    }
    requestDecisions.value = {}
    syncForms()
  }
  function syncForms() {
    const current = task.value
    if (!current) return
    for (const request of current.requests) {
      if (request.status !== '待处理') continue
      if (!requestDecisions.value[request.id]) {
        requestDecisions.value[request.id] = { decision: '批准', reason: '' }
      }
    }
  }
  watch(
    () => props.taskId,
    () => resetForms(),
    { immediate: true }
  )
  watch(
    () => {
      const current = task.value
      if (!current) return ''
      return [
        current.id,
        current.state,
        current.assigneeId ?? '',
        current.unit,
        current.requests.map((request) => `${request.id}:${request.status}`).join(','),
        current.responses.length,
        current.followUps.length
      ].join('|')
    },
    () => syncForms()
  )

  const responsibleOptions = computed(() =>
    store.staff.filter(
      (member) => member.role === 'responsible' && member.unit === task.value?.unit
    )
  )
  const reassignOptions = computed(() =>
    responsibleOptions.value.filter((member) => member.id !== task.value?.assigneeId)
  )
  const otherUnits = computed(() => units.filter((unit) => unit !== task.value?.unit))
  const pendingReviewResponse = computed(() =>
    task.value ? [...task.value.responses].reverse().find((item) => !item.review) : undefined
  )
  const hasActions = computed(() => {
    const permissions = task.value?.permissions
    if (!permissions) return false
    return (
      permissions.canAssign ||
      permissions.canReassign ||
      permissions.canChangeUnit ||
      permissions.canSubmitResponse ||
      permissions.canReview ||
      permissions.canRequestExtension ||
      permissions.canRequestCancellation ||
      permissions.canCancel ||
      permissions.canCreateRelatedTask ||
      permissions.canDecideExtension ||
      permissions.canDecideCancellation
    )
  })

  function submit(action: () => boolean, message: string) {
    if (!action()) return false
    ElMessage.success(message)
    return true
  }
  function submitAssign() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.assignTask(
            current.id,
            {
              assigneeId: assignAssigneeId.value,
              ...(assignReason.value.trim() ? { reason: assignReason.value.trim() } : {})
            },
            localTime()
          )
        ),
      '已指派责任人，任务进入办理中'
    )
    if (ok) {
      assignAssigneeId.value = ''
      assignReason.value = ''
    }
  }
  function submitReassign() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.reassignTask(
            current.id,
            { assigneeId: reassignAssigneeId.value, reason: reassignReason.value },
            localTime()
          )
        ),
      '已改派责任人'
    )
    if (ok) {
      reassignAssigneeId.value = ''
      reassignReason.value = ''
    }
  }
  function submitChangeUnit() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.changeTaskUnit(
            current.id,
            { unit: changeUnit.value, reason: changeReason.value },
            localTime()
          )
        ),
      '已调整任务归属单位'
    )
    if (ok) {
      changeUnit.value = ''
      changeReason.value = ''
    }
  }
  function submitResponse() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.submitResponse(
            current.id,
            {
              explanation: responseExplanation.value,
              result: responseResult.value,
              ...(responseReason.value.trim() ? { reason: responseReason.value.trim() } : {})
            },
            localTime()
          )
        ),
      '已提交任务反馈，等待审核'
    )
    if (ok) {
      responseExplanation.value = ''
      responseResult.value = '已完成'
      responseReason.value = ''
    }
  }
  function submitReview() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.reviewTask(
            current.id,
            {
              decision: reviewDecision.value,
              ...(reviewComment.value.trim() ? { comment: reviewComment.value.trim() } : {})
            },
            localTime()
          )
        ),
      reviewDecision.value === '通过' ? '已审核通过并办结任务' : '已退回反馈，任务回到办理中'
    )
    if (ok) {
      reviewDecision.value = '通过'
      reviewComment.value = ''
    }
  }
  function submitExtension() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.requestExtension(
            current.id,
            { proposedDueDate: extensionDueDate.value, reason: extensionReason.value },
            localTime()
          )
        ),
      '已提交延期申请'
    )
    if (ok) {
      extensionDueDate.value = ''
      extensionReason.value = ''
    }
  }
  function submitCancellationRequest() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.requestCancellation(current.id, { reason: cancellationReason.value }, localTime())
        ),
      '已提交撤销申请'
    )
    if (ok) cancellationReason.value = ''
  }
  function submitCancel() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.cancelTask(current.id, { reason: cancelReason.value }, localTime())
        ),
      '已撤销任务'
    )
    if (ok) cancelReason.value = ''
  }
  function submitDecision(requestId: string, type: '延期' | '撤销') {
    const current = task.value
    if (!current) return
    const value = requestDecisions.value[requestId]
    if (!value) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          type === '延期'
            ? flow.decideExtension(
                current.id,
                requestId,
                { decision: value.decision, reason: value.reason },
                localTime()
              )
            : flow.decideCancellation(
                current.id,
                requestId,
                { decision: value.decision, reason: value.reason },
                localTime()
              )
        ),
      value.decision === '批准'
        ? type === '延期'
          ? '已批准延期'
          : '已批准撤销任务'
        : type === '延期'
          ? '已拒绝延期申请'
          : '已拒绝撤销申请'
    )
    if (ok && requestDecisions.value[requestId]) {
      requestDecisions.value[requestId] = { decision: '批准', reason: '' }
    }
  }
  function submitFollowUp() {
    const current = task.value
    if (!current) return
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.addFollowUp(current.id, { note: followUpNote.value }, localTime())
        ),
      '已追加跟进，任务保持已办结'
    )
    if (ok) followUpNote.value = ''
  }
  function submitRelatedTask() {
    const current = task.value
    if (!current) return
    const form = relatedForm.value
    const ok = submit(
      () =>
        store.runWorkflow((flow) =>
          flow.createRelatedTask(
            current.id,
            {
              title: form.title,
              requirements: form.requirements,
              unit: form.unit,
              dueDate: form.dueDate,
              reason: form.reason
            },
            localTime()
          )
        ),
      '已创建关联任务'
    )
    if (ok) {
      relatedForm.value = {
        title: '',
        requirements: '',
        unit: current.unit,
        dueDate: localTime(Date.now() + 48 * 3600000),
        reason: ''
      }
    }
  }
  function requestTypeLabel(type: string) {
    return type === '延期' ? '延期申请' : '撤销申请'
  }
</script>
<template>
  <ElDrawer
    v-model="visible"
    :title="task ? `任务详情 · ${task.id}` : '任务详情'"
    size="min(100%, 720px)"
    append-to-body
    :close-on-click-modal="true"
    @closed="emit('close')"
  >
    <div v-if="task" class="record">
      <p class="notice">
        <strong>{{ task.title }}</strong
        ><br />
        {{ task.id }} · {{ task.unit }} · 责任人 {{ task.assigneeName || '待指派' }} · 截止
        {{ task.dueDate }}
        <ElTag :type="taskStateType(task.state)" effect="light" size="small">{{
          task.state
        }}</ElTag>
        <ElTag v-if="isOverdueTask(task, now.getTime())" type="danger" effect="light" size="small"
          >已逾期</ElTag
        >
      </p>

      <dl class="meta">
        <dt>任务标题</dt>
        <dd>{{ task.title }}</dd>
        <dt>办理要求</dt>
        <dd>{{ task.requirements }}</dd>
        <dt>分管单位</dt>
        <dd>{{ task.unit }}</dd>
        <dt>责任人</dt>
        <dd>{{ task.assigneeName || '待分派' }}</dd>
        <dt>截止时间</dt>
        <dd>
          {{ task.dueDate }}
          <span v-if="isOverdueTask(task, now.getTime())" class="warn">已逾期</span>
        </dd>
        <dt>任务状态</dt>
        <dd>{{ task.state }}</dd>
        <dt>创建 / 更新</dt>
        <dd>{{ task.createdAt }} / {{ task.updatedAt }}</dd>
      </dl>

      <div v-if="task.alert" class="alert-link">
        <h4>关联预警</h4>
        <p>
          {{ task.alert.id }} · {{ task.alert.source.department }} /
          {{ task.alert.source.recordId }} · {{ task.alert.category }} / {{ task.alert.level }} ·
          {{ task.alert.place || '未填写地点' }}
        </p>
        <p>
          涉及人员：{{ task.alert.personName || '待核实' }} · 核实状态：{{
            task.alert.identityStatus
          }}
          <template v-if="task.alert.latestEvaluation">
            · 最新评估：
            <ElTag
              :type="evaluationType(task.alert.latestEvaluation.outcome)"
              effect="light"
              size="small"
              >{{ task.alert.latestEvaluation.outcome }}</ElTag
            >
          </template>
          <span v-else> · 尚未评估</span>
        </p>
        <ElButton link type="primary" @click="emit('open-alert', task.alert.id)"
          >查看预警与评估</ElButton
        >
      </div>

      <div v-if="task.relatedTask" class="alert-link">
        <h4>关联任务</h4>
        <button class="link-title" @click="emit('open-task', task.relatedTask.id)">
          {{ task.relatedTask.title }}
        </button>
        <small
          >{{ task.relatedTask.id }} · {{ task.relatedTask.unit }} · 截止
          {{ task.relatedTask.dueDate }} · {{ task.relatedTask.state }}</small
        >
      </div>

      <section v-if="hasActions">
        <h3>当前可办理操作</h3>

        <ElForm
          v-if="task.permissions.canAssign"
          label-position="top"
          class="form-block"
          @submit.prevent="submitAssign"
        >
          <h4>{{ task.permissions.canAssignOnBehalf ? '代为指派责任人' : '指派责任人' }}</h4>
          <p v-if="task.permissions.canAssignOnBehalf" class="hint">
            该分管单位暂未配置单位管理员，平台管理员可代为指派并须填写原因。
          </p>
          <ElFormItem label="责任人" required>
            <ElSelect v-model="assignAssigneeId" filterable placeholder="选择本单位责任人"
              ><ElOption
                v-for="member in responsibleOptions"
                :key="member.id"
                :value="member.id"
                :label="`${member.name}（${member.unit}）`"
            /></ElSelect>
          </ElFormItem>
          <ElFormItem
            :label="task.permissions.canAssignOnBehalf ? '代为指派原因' : '指派说明（可选）'"
            :required="task.permissions.canAssignOnBehalf"
            ><ElInput v-model.trim="assignReason" maxlength="200" placeholder="记录指派依据或原因"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" :disabled="!assignAssigneeId" @click="submitAssign"
              >确认指派</ElButton
            >
          </div>
        </ElForm>

        <ElForm
          v-if="task.permissions.canReassign"
          label-position="top"
          class="form-block"
          @submit.prevent="submitReassign"
        >
          <h4>改派责任人</h4>
          <p class="hint">改派保持任务办理中状态、截止时间与已有反馈审核历史。</p>
          <ElFormItem label="新责任人" required>
            <ElSelect v-model="reassignAssigneeId" filterable placeholder="选择其他本单位责任人"
              ><ElOption
                v-for="member in reassignOptions"
                :key="member.id"
                :value="member.id"
                :label="`${member.name}（${member.unit}）`"
            /></ElSelect>
          </ElFormItem>
          <ElFormItem label="改派原因" required
            ><ElInput v-model.trim="reassignReason" maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" :disabled="!reassignAssigneeId" @click="submitReassign"
              >确认改派</ElButton
            >
          </div>
        </ElForm>

        <ElForm
          v-if="task.permissions.canChangeUnit"
          label-position="top"
          class="form-block"
          @submit.prevent="submitChangeUnit"
        >
          <h4>跨单位调整归属</h4>
          <p class="hint">调整后任务重新进入待分派，由新分管单位管理员指派责任人；历史记录保留。</p>
          <ElFormItem label="新分管单位" required>
            <ElSelect v-model="changeUnit" placeholder="选择分管单位"
              ><ElOption v-for="unit in otherUnits" :key="unit" :value="unit" :label="unit"
            /></ElSelect>
          </ElFormItem>
          <ElFormItem label="调整原因" required
            ><ElInput v-model.trim="changeReason" maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" :disabled="!changeUnit" @click="submitChangeUnit"
              >确认调整</ElButton
            >
          </div>
        </ElForm>

        <ElForm
          v-if="task.permissions.canSubmitResponse"
          label-position="top"
          class="form-block"
          @submit.prevent="submitResponse"
        >
          <h4>提交任务反馈</h4>
          <ElFormItem label="办理说明" required
            ><ElInput
              v-model.trim="responseExplanation"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="说明已完成的工作或无法完成的情况"
          /></ElFormItem>
          <ElFormItem label="办理结果" required>
            <ElRadioGroup v-model="responseResult">
              <ElRadio value="已完成">已完成</ElRadio>
              <ElRadio value="无法完成">无法完成</ElRadio>
              <ElRadio value="不适用">不适用</ElRadio>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem v-if="responseResult !== '已完成'" label="原因" required
            ><ElInput
              v-model.trim="responseReason"
              maxlength="300"
              placeholder="无法完成或不适用必须填写原因，仍需审核"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" @click="submitResponse">提交反馈</ElButton>
          </div>
        </ElForm>

        <ElForm
          v-if="task.permissions.canReview"
          label-position="top"
          class="form-block"
          @submit.prevent="submitReview"
        >
          <h4>审核任务反馈</h4>
          <div v-if="pendingReviewResponse" class="pending-response">
            <strong
              >待审核反馈 · {{ pendingReviewResponse.operator.name }} ·
              {{ pendingReviewResponse.at }}</strong
            >
            <p>{{ pendingReviewResponse.explanation }}</p>
            <p>结果：{{ pendingReviewResponse.result }}</p>
            <p v-if="pendingReviewResponse.reason">原因：{{ pendingReviewResponse.reason }}</p>
          </div>
          <ElFormItem label="审核结论" required>
            <ElRadioGroup v-model="reviewDecision">
              <ElRadio value="通过">通过并办结</ElRadio>
              <ElRadio value="退回">退回继续办理</ElRadio>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem
            :label="reviewDecision === '退回' ? '审核意见（必填）' : '审核意见（可选）'"
            :required="reviewDecision === '退回'"
            ><ElInput
              v-model.trim="reviewComment"
              type="textarea"
              :rows="2"
              maxlength="300"
              placeholder="退回时请说明需要补充的内容"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" @click="submitReview">提交审核</ElButton>
          </div>
        </ElForm>

        <ElForm
          v-if="task.permissions.canRequestExtension"
          label-position="top"
          class="form-block"
          @submit.prevent="submitExtension"
        >
          <h4>申请延期</h4>
          <ElFormItem label="拟延期至" required
            ><ElDatePicker
              v-model="extensionDueDate"
              type="datetime"
              format="YYYY-MM-DD HH:mm"
              value-format="YYYY-MM-DD HH:mm"
          /></ElFormItem>
          <ElFormItem label="延期原因" required
            ><ElInput v-model.trim="extensionReason" maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" :disabled="!extensionDueDate" @click="submitExtension"
              >提交延期申请</ElButton
            >
          </div>
        </ElForm>

        <ElForm
          v-if="task.permissions.canRequestCancellation"
          label-position="top"
          class="form-block"
          @submit.prevent="submitCancellationRequest"
        >
          <h4>申请撤销任务</h4>
          <p class="hint">平台管理员决定是否撤销；提交申请不会直接终止任务。</p>
          <ElFormItem label="撤销原因" required
            ><ElInput v-model.trim="cancellationReason" maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton
              type="primary"
              :disabled="!cancellationReason"
              @click="submitCancellationRequest"
              >提交撤销申请</ElButton
            >
          </div>
        </ElForm>

        <ElForm
          v-if="task.permissions.canCancel"
          label-position="top"
          class="form-block"
          @submit.prevent="submitCancel"
        >
          <h4>撤销任务</h4>
          <p class="hint">撤销为终结状态，保留既有反馈与历史记录，且不能恢复。</p>
          <ElFormItem label="撤销原因" required
            ><ElInput v-model.trim="cancelReason" maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="danger" :disabled="!cancelReason" @click="submitCancel"
              >确认撤销任务</ElButton
            >
          </div>
        </ElForm>

        <ElForm
          v-if="task.permissions.canCreateRelatedTask"
          label-position="top"
          class="form-block"
          @submit.prevent="submitRelatedTask"
        >
          <h4>创建关联新任务</h4>
          <p class="hint">原任务保持当前状态与全部历史；新任务作为正式后续工作独立办理。</p>
          <ElFormItem label="新任务标题" required
            ><ElInput v-model.trim="relatedForm.title" maxlength="60"
          /></ElFormItem>
          <ElFormItem label="办理要求" required
            ><ElInput
              v-model.trim="relatedForm.requirements"
              type="textarea"
              :rows="2"
              maxlength="300"
          /></ElFormItem>
          <div class="two-col">
            <ElFormItem label="分管单位" required
              ><ElSelect v-model="relatedForm.unit"
                ><ElOption v-for="unit in units" :key="unit" :value="unit" :label="unit"
              /></ElSelect>
            </ElFormItem>
            <ElFormItem label="截止时间" required
              ><ElDatePicker
                v-model="relatedForm.dueDate"
                type="datetime"
                format="YYYY-MM-DD HH:mm"
                value-format="YYYY-MM-DD HH:mm"
            /></ElFormItem>
          </div>
          <ElFormItem label="创建原因" required
            ><ElInput v-model.trim="relatedForm.reason" maxlength="200"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" @click="submitRelatedTask">创建关联任务</ElButton>
          </div>
        </ElForm>
      </section>

      <section>
        <h3>任务反馈与审核</h3>
        <p v-if="task.responses.length === 0" class="empty">尚无人提交任务反馈。</p>
        <div v-else class="response-list">
          <div v-for="(response, index) in task.responses" :key="response.id" class="response-item">
            <div class="response-head">
              <strong
                >第 {{ index + 1 }} 轮反馈 · {{ response.operator.name }} ·
                {{ response.at }}</strong
              >
              <ElTag
                :type="response.result === '已完成' ? 'success' : 'warning'"
                effect="light"
                size="small"
                >{{ response.result }}</ElTag
              >
            </div>
            <p>{{ response.explanation }}</p>
            <p v-if="response.reason">原因：{{ response.reason }}</p>
            <div v-if="response.review" class="review-box">
              <strong
                >审核：{{ response.review.decision }} · {{ response.review.operator.name }} ·
                {{ response.review.at }}</strong
              >
              <p v-if="response.review.comment">审核意见：{{ response.review.comment }}</p>
            </div>
            <p v-else class="pending-text">等待审核</p>
          </div>
        </div>
      </section>

      <section>
        <h3>变更申请与处理</h3>
        <p v-if="task.requests.length === 0" class="empty">暂无延期或撤销申请。</p>
        <div v-else class="request-list">
          <div v-for="request in task.requests" :key="request.id" class="request-item">
            <div class="response-head">
              <strong
                >{{ requestTypeLabel(request.type) }} · {{ request.operator.name }} ·
                {{ request.at }}</strong
              >
              <ElTag
                :type="
                  request.status === '待处理'
                    ? 'warning'
                    : request.status === '已批准'
                      ? 'success'
                      : 'danger'
                "
                effect="light"
                size="small"
                >{{ request.status }}</ElTag
              >
            </div>
            <p>原因：{{ request.reason }}</p>
            <p v-if="request.proposedDueDate">拟延期至：{{ request.proposedDueDate }}</p>
            <div v-if="request.decision" class="review-box">
              <strong
                >处理结果：{{ request.decision.decision }} · {{ request.decision.operator.name }} ·
                {{ request.decision.at }}</strong
              >
              <p>处理说明：{{ request.decision.reason }}</p>
            </div>
            <ElForm
              v-if="
                request.status === '待处理' &&
                ((request.type === '延期' && task.permissions.canDecideExtension) ||
                  (request.type === '撤销' && task.permissions.canDecideCancellation))
              "
              label-position="top"
              class="decision-form"
              @submit.prevent="submitDecision(request.id, request.type)"
            >
              <ElFormItem label="处理结论" required>
                <ElRadioGroup v-model="requestDecisions[request.id].decision">
                  <ElRadio value="批准">批准</ElRadio>
                  <ElRadio value="拒绝">拒绝</ElRadio>
                </ElRadioGroup>
              </ElFormItem>
              <ElFormItem label="处理原因" required
                ><ElInput v-model.trim="requestDecisions[request.id].reason" maxlength="200"
              /></ElFormItem>
              <div class="form-actions">
                <ElButton
                  type="primary"
                  :disabled="!requestDecisions[request.id].reason"
                  @click="submitDecision(request.id, request.type)"
                  >提交处理</ElButton
                >
              </div>
            </ElForm>
          </div>
        </div>
      </section>

      <section>
        <h3>追加跟进</h3>
        <p v-if="task.followUps.length === 0" class="empty">暂无追加跟进记录。</p>
        <ElTimeline v-else class="timeline">
          <ElTimelineItem
            v-for="item in task.followUps"
            :key="item.id"
            :timestamp="item.at"
            placement="top"
          >
            <strong>{{ item.operator.name }}</strong>
            <p>{{ item.note }}</p>
          </ElTimelineItem>
        </ElTimeline>
        <ElForm
          v-if="task.permissions.canAddFollowUp"
          label-position="top"
          class="form-block"
          @submit.prevent="submitFollowUp"
        >
          <h4>追加跟进记录</h4>
          <p class="hint">仅记录后续进展，不改变任务已办结状态；正式后续工作请创建关联任务。</p>
          <ElFormItem label="跟进内容" required
            ><ElInput v-model.trim="followUpNote" type="textarea" :rows="2" maxlength="300"
          /></ElFormItem>
          <div class="form-actions">
            <ElButton type="primary" :disabled="!followUpNote" @click="submitFollowUp"
              >保存跟进</ElButton
            >
          </div>
        </ElForm>
      </section>

      <section>
        <h3>任务办理记录</h3>
        <ElTimeline class="timeline">
          <ElTimelineItem
            v-for="(record, index) in task.history"
            :key="record.id"
            :timestamp="record.at"
            placement="top"
            :type="index === task.history.length - 1 ? 'primary' : 'info'"
          >
            <strong>{{ record.action }}</strong> · {{ record.operator.name }}
            <p v-for="(line, lineIndex) in historyDetail(record)" :key="lineIndex">
              {{ line }}
            </p>
          </ElTimelineItem>
        </ElTimeline>
      </section>
    </div>
    <div v-else class="empty"> 任务不存在或当前身份无权查看。 </div>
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
    grid-template-columns: 110px 1fr;
    gap: 8px 12px;
  }
  dt {
    color: var(--el-text-color-regular);
  }
  dd {
    white-space: pre-line;
  }
  .alert-link {
    background: var(--el-fill-color-light);
    border-radius: 6px;
    padding: 12px 16px;
    margin-top: 16px;
  }
  .alert-link h4 {
    margin: 0 0 4px;
    font-size: 14px;
    font-weight: 600;
  }
  .alert-link p {
    margin: 2px 0;
  }
  .alert-link small {
    display: block;
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .link-title {
    cursor: pointer;
    color: var(--el-color-primary);
    font-weight: 500;
    background: none;
    border: none;
    padding: 0;
    font-size: 14px;
    text-align: left;
  }
  section {
    margin-top: 24px;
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
    margin: 4px 0 8px;
  }
  .timeline {
    padding-left: 4px;
    margin-top: 12px;
  }
  .timeline p {
    white-space: pre-line;
    color: var(--el-text-color-regular);
  }
  .form-block,
  .decision-form {
    background: var(--el-fill-color-lighter);
    border-radius: 6px;
    padding: 12px 16px;
    margin: 12px 0;
  }
  .form-block :deep(.el-date-editor) {
    width: 100%;
  }
  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .form-actions {
    display: flex;
    gap: 10px;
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
  .response-item,
  .request-item {
    padding: 10px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .response-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .response-item p,
  .request-item p {
    margin: 4px 0;
  }
  .review-box,
  .pending-response {
    background: var(--el-fill-color-light);
    border-radius: 6px;
    padding: 8px 10px;
    margin-top: 8px;
  }
  .review-box p,
  .pending-response p {
    margin: 4px 0;
  }
  .pending-text {
    color: var(--el-color-warning);
    font-size: 12px;
  }
  .decision-form :deep(.el-form-item) {
    margin-bottom: 12px;
  }
  .warn {
    color: var(--el-color-danger);
  }
  button:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
  @media (max-width: 640px) {
    .two-col {
      grid-template-columns: 1fr;
    }
    .meta {
      grid-template-columns: 96px 1fr;
    }
  }
</style>
