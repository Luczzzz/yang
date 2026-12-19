<script setup lang="ts">
  import { useBusiness } from '@/business/store'
  import { versionLabel } from '@/business/questionnaire'

  const props = defineProps<{ responseId: string }>()
  const emit = defineEmits<{ close: [] }>()
  const store = useBusiness()
  const visible = ref(true)
  const voiding = ref(false)

  const response = computed(() =>
    store.questionnaires.responses.find((item) => item.id === props.responseId)
  )
  const person = computed(() =>
    response.value ? store.byId.get(response.value.personId) : undefined
  )
  const round = computed(() =>
    store.questionnaires.rounds.find((item) => item.id === response.value?.roundId)
  )
  const version = computed(() =>
    store.questionnaires.versions.find((item) => item.id === response.value?.versionId)
  )
  const batch = computed(() =>
    store.questionnaires.batches.find((item) => item.id === response.value?.batchId)
  )
  const answers = computed(() => {
    if (!response.value || !version.value) return []
    return version.value.questions.map((question) => ({
      number: question.number,
      title: question.title,
      answer: response.value?.answers[String(question.number)] ?? '未作答'
    }))
  })

  async function voidResponse() {
    if (!response.value || voiding.value) return
    let reason = ''
    try {
      const result = await ElMessageBox.prompt(
        '作废后保留历史记录，不计入有效问卷结果，也不阻止修正后重新导入。请填写作废理由。',
        '作废问卷结果',
        {
          confirmButtonText: '确认作废',
          cancelButtonText: '取消',
          inputPlaceholder: '作废理由',
          inputValidator: (value) => Boolean(value && value.trim()) || '请填写作废理由',
          type: 'warning'
        }
      )
      reason = String((result as { value?: string }).value ?? '').trim()
    } catch {
      return
    }
    if (!reason) return
    voiding.value = true
    try {
      const ok = await store.runCommand('voidQuestionnaireResponse', {
        responseId: props.responseId,
        input: { reason }
      })
      if (ok) ElMessage.success('问卷结果已作废')
    } finally {
      voiding.value = false
    }
  }
</script>
<template>
  <ElDrawer
    v-model="visible"
    title="问卷结果详情"
    size="min(100%, 560px)"
    append-to-body
    @closed="emit('close')"
  >
    <div v-if="response" class="detail">
      <dl class="info">
        <dt>重点人员</dt>
        <dd>{{ person ? `${person.name} · ${person.id}` : `档案缺失（${response.personId}）` }}</dd>
        <dt>身份证号码</dt>
        <dd>{{ response.nationalId }}</dd>
        <dt>所属轮次</dt>
        <dd>{{ round?.name ?? '轮次缺失' }}</dd>
        <dt>问卷版本</dt>
        <dd>
          {{
            version
              ? `${versionLabel(store.questionnaires, version.id)}（${version.id}）`
              : '版本缺失'
          }}
        </dd>
        <dt>填写时间</dt>
        <dd>{{ response.filledAt }}</dd>
        <dt>导入批次</dt>
        <dd>
          {{ response.batchId }}
          <template v-if="batch?.fileName"> · {{ batch.fileName }}</template>
        </dd>
        <dt>导入时间</dt>
        <dd>{{ response.importedAt }} · {{ response.importedBy.name }}</dd>
        <dt>状态</dt>
        <dd>
          <ElTag :type="response.voided ? 'info' : 'success'" effect="light">{{
            response.voided ? '已作废' : '有效'
          }}</ElTag>
        </dd>
        <template v-if="response.voided">
          <dt>作废信息</dt>
          <dd>
            {{ response.voided.at }} · {{ response.voided.by.name }} · {{ response.voided.reason }}
          </dd>
        </template>
      </dl>

      <ElAlert
        v-if="response.voided"
        title="该问卷结果已作废，不计入轮次完成情况。"
        type="info"
        :closable="false"
      />

      <table class="answers">
        <thead>
          <tr>
            <th scope="col">题号</th>
            <th scope="col">题目</th>
            <th scope="col">答案</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in answers" :key="item.number">
            <td>{{ item.number }}</td>
            <td>{{ item.title }}</td>
            <td>{{ item.answer }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <ElAlert v-else title="未找到该问卷结果。" type="warning" :closable="false" />
    <template #footer>
      <ElButton @click="visible = false">关闭</ElButton>
      <ElButton
        v-if="response && !response.voided"
        type="danger"
        :loading="voiding"
        @click="voidResponse()"
        >作废问卷结果</ElButton
      >
    </template>
  </ElDrawer>
</template>
<style scoped>
  .detail {
    display: flex;
    flex-direction: column;
    gap: 16px;
    font-size: 14px;
    line-height: 1.7;
    color: var(--el-text-color-primary);
  }
  .info {
    display: grid;
    grid-template-columns: 90px 1fr;
    gap: 8px 12px;
  }
  .info dt {
    color: var(--el-text-color-regular);
  }
  .info dd {
    overflow-wrap: anywhere;
  }
  .answers {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }
  .answers th,
  .answers td {
    padding: 8px 10px;
    text-align: left;
    vertical-align: top;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .answers th {
    position: sticky;
    top: 0;
    font-weight: 500;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
  }
  .answers td:first-child,
  .answers th:first-child {
    width: 48px;
    color: var(--el-text-color-regular);
  }
  .answers td:last-child,
  .answers th:last-child {
    width: 76px;
    white-space: nowrap;
  }
</style>
