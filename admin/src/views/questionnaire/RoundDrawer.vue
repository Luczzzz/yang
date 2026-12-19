<script setup lang="ts">
  import { ArrowLeft, Upload } from '@element-plus/icons-vue'
  import { useBusiness } from '@/business/store'
  import { responsesForRound, roundProgress, versionLabel } from '@/business/questionnaire'

  const props = defineProps<{ roundId: string }>()
  const emit = defineEmits<{ close: []; import: []; openResponse: [id: string] }>()
  const store = useBusiness()
  const visible = ref(true)

  const round = computed(() =>
    store.questionnaires.rounds.find((item) => item.id === props.roundId)
  )
  const version = computed(() =>
    store.questionnaires.versions.find((item) => item.id === round.value?.versionId)
  )
  const progress = computed(() =>
    round.value
      ? roundProgress(store.questionnaires, round.value)
      : { total: 0, completed: 0, pending: 0, pendingPersonIds: [] as string[] }
  )
  const versionText = computed(() =>
    versionLabel(store.questionnaires, round.value?.versionId ?? '')
  )
  const rosterRows = computed(() => {
    const current = round.value
    if (!current) return []
    return current.personIds.map((personId) => {
      const person = store.byId.get(personId)
      const validCount = store.questionnaires.responses.filter(
        (item) => item.roundId === current.id && item.personId === personId && !item.voided
      ).length
      return {
        personId,
        name: person?.name ?? '档案缺失',
        unit: person?.unit ?? '—',
        completed: validCount > 0,
        validCount
      }
    })
  })
  const responses = computed(() => responsesForRound(store.questionnaires, props.roundId))
  const batches = computed(() =>
    store.questionnaires.batches
      .filter((item) => item.roundId === props.roundId)
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
  )
  function personName(personId: string) {
    return store.byId.get(personId)?.name ?? '档案缺失'
  }

  const adjustOpen = ref(false)
  const adjustForm = ref({ addPersonIds: [] as string[], removePersonIds: [] as string[], reason: '' })
  const addCandidates = computed(() =>
    store.people
      .filter((person) => person.active && !(round.value?.personIds ?? []).includes(person.id))
      .map((person) => ({ id: person.id, label: `${person.name} · ${person.id}` }))
  )
  const removeCandidates = computed(() =>
    (round.value?.personIds ?? []).map((id) => {
      const person = store.byId.get(id)
      return { id, label: person ? `${person.name} · ${person.id}` : id }
    })
  )
  function openAdjust() {
    adjustForm.value = { addPersonIds: [], removePersonIds: [], reason: '' }
    adjustOpen.value = true
  }
  async function submitAdjust() {
    const { addPersonIds, removePersonIds, reason } = adjustForm.value
    if (!reason.trim()) {
      ElMessage.warning('请填写调整名单的原因')
      return
    }
    if (addPersonIds.length === 0 && removePersonIds.length === 0) {
      ElMessage.warning('请选择要加入或移出的人员')
      return
    }
    const ok = await store.runCommand('adjustQuestionnaireRoundRoster', {
      roundId: props.roundId,
      input: { addPersonIds: [...addPersonIds], removePersonIds: [...removePersonIds], reason: reason.trim() }
    })
    if (ok) {
      ElMessage.success('应填名单已调整')
      adjustOpen.value = false
    }
  }
</script>
<template>
  <ElDrawer
    v-model="visible"
    :title="round ? round.name : '轮次详情'"
    size="min(100%, 920px)"
    append-to-body
    @closed="emit('close')"
  >
    <div v-if="round" class="round-detail">
      <div class="detail-head">
        <div>
          <p class="sub">
            {{ versionText }} · 创建于 {{ round.createdAt }} · {{ round.createdBy.name }}
          </p>
        </div>
        <div class="actions">
          <ElButton @click="openAdjust">调整应填名单</ElButton>
          <ElButton type="primary" :icon="Upload" @click="emit('import')">导入问卷结果</ElButton>
        </div>
      </div>

      <div class="stats">
        <div>
          <span>应填人数</span><b>{{ progress.total }}</b>
        </div>
        <div>
          <span>已完成</span><b class="ok">{{ progress.completed }}</b>
        </div>
        <div>
          <span>待导入</span><b class="muted">{{ progress.pending }}</b>
        </div>
      </div>
      <p class="hint">待导入仅表示本轮次尚无有效问卷结果，不代表未填写；完成情况按人员计一次。</p>

      <section class="block">
        <div class="block-head">
          <h2>应填名单</h2>
          <span>共 {{ round.personIds.length }} 人</span>
        </div>
        <ElTable :data="rosterRows" row-key="personId" max-height="280" size="small" empty-text="本轮次暂无应填人员">
          <ElTableColumn label="姓名 / 编号" min-width="170">
            <template #default="{ row }">
              {{ row.name }} <small>{{ row.personId }}</small>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="unit" label="责任单位" min-width="120" show-overflow-tooltip />
          <ElTableColumn label="状态" width="96">
            <template #default="{ row }">
              <ElTag :type="row.completed ? 'success' : 'warning'" effect="light">{{
                row.completed ? '已导入' : '待导入'
              }}</ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="validCount" label="有效结果" width="96" />
        </ElTable>
      </section>

      <section class="block">
        <div class="block-head">
          <h2>问卷结果</h2>
          <span>共 {{ responses.length }} 份（含已作废）</span>
        </div>
        <ElTable :data="responses" row-key="id" max-height="280" size="small" empty-text="暂无已导入的问卷结果">
          <ElTableColumn label="重点人员" min-width="130">
            <template #default="{ row }">{{ personName(row.personId) }}</template>
          </ElTableColumn>
          <ElTableColumn prop="filledAt" label="填写时间" width="140" />
          <ElTableColumn prop="batchId" label="导入批次" width="100" />
          <ElTableColumn prop="importedAt" label="导入时间" width="140" />
          <ElTableColumn label="状态" width="86">
            <template #default="{ row }">
              <ElTag :type="row.voided ? 'info' : 'success'" effect="light">{{
                row.voided ? '已作废' : '有效'
              }}</ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="74" align="right">
            <template #default="{ row }">
              <ElButton link type="primary" @click="emit('openResponse', row.id)">查看</ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </section>

      <section class="block">
        <div class="block-head">
          <h2>结果导入批次</h2>
          <span>共 {{ batches.length }} 批</span>
        </div>
        <ElTable :data="batches" row-key="id" size="small" empty-text="暂无结果导入批次">
          <ElTableColumn type="expand">
            <template #default="{ row }">
              <p v-if="row.errors.length === 0" class="no-errors">本批没有错误行。</p>
              <ElTable v-else :data="row.errors" size="small">
                <ElTableColumn prop="row" label="表格行号" width="90" />
                <ElTableColumn prop="nationalId" label="身份证号" width="170" />
                <ElTableColumn prop="message" label="错误原因" min-width="240" />
              </ElTable>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="id" label="批次编号" width="100" />
          <ElTableColumn label="文件名" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ row.fileName || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn prop="importedAt" label="导入时间" width="140" />
          <ElTableColumn label="操作人" width="100">
            <template #default="{ row }">{{ row.importedBy.name }}</template>
          </ElTableColumn>
          <ElTableColumn prop="totalRows" label="总行数" width="78" />
          <ElTableColumn prop="importedCount" label="导入" width="70" />
          <ElTableColumn prop="skippedCount" label="跳过" width="70" />
          <ElTableColumn prop="errorCount" label="错误" width="70" />
        </ElTable>
      </section>
    </div>
    <ElAlert v-else title="未找到该问卷轮次。" type="warning" :closable="false" />
  </ElDrawer>

  <ElDialog
    v-model="adjustOpen"
    title="调整应填名单"
    width="min(92vw, 540px)"
    append-to-body
    :close-on-click-modal="false"
  >
    <ElForm label-position="top" @submit.prevent="submitAdjust()">
      <ElAlert
        title="名单调整只影响本轮次，不会改写其它轮次；后续档案启用或停用不会自动改变本名单。"
        type="info"
        :closable="false"
        class="adjust-hint"
      />
      <ElFormItem label="加入应填名单（仅启用中的重点人员）">
        <ElSelect v-model="adjustForm.addPersonIds" multiple filterable placeholder="选择要加入的人员" style="width: 100%">
          <ElOption
            v-for="item in addCandidates"
            :key="item.id"
            :value="item.id"
            :label="item.label"
          />
        </ElSelect>
      </ElFormItem>
      <ElFormItem label="移出应填名单">
        <ElSelect v-model="adjustForm.removePersonIds" multiple filterable placeholder="选择要移出的人员" style="width: 100%">
          <ElOption
            v-for="item in removeCandidates"
            :key="item.id"
            :value="item.id"
            :label="item.label"
          />
        </ElSelect>
      </ElFormItem>
      <ElFormItem label="调整原因" required>
        <ElInput
          v-model.trim="adjustForm.reason"
          type="textarea"
          :rows="3"
          maxlength="200"
          show-word-limit
          placeholder="请填写调整名单的原因"
        />
      </ElFormItem>
    </ElForm>
    <template #footer>
      <ElButton @click="adjustOpen = false">取消</ElButton>
      <ElButton type="primary" @click="submitAdjust()">保存调整</ElButton>
    </template>
  </ElDialog>
</template>
<style scoped>
  .round-detail {
    display: flex;
    flex-direction: column;
    gap: 16px;
    font-size: 14px;
    color: var(--el-text-color-primary);
  }
  .detail-head {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }
  .sub {
    color: var(--el-text-color-regular);
    font-size: 13px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
  }
  .stats > div {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 112px;
    padding: 12px 16px;
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }
  .stats span {
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .stats b {
    font-size: 22px;
    font-weight: 600;
  }
  .stats .ok {
    color: var(--el-color-success);
  }
  .stats .muted {
    color: var(--el-text-color-secondary);
  }
  .hint,
  .no-errors {
    color: var(--el-text-color-regular);
    font-size: 13px;
  }
  .block-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 8px;
  }
  .block-head h2 {
    font-size: 15px;
    font-weight: 600;
  }
  .block-head span {
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .block small {
    margin-left: 6px;
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .adjust-hint {
    margin-bottom: 14px;
  }
</style>
