<script setup lang="ts">
  import { Download, Upload } from '@element-plus/icons-vue'
  import { previewQuestionnaireImportApi } from '@/api/business'
  import { useBusiness } from '@/business/store'
  import type {
    QuestionnaireImportPreview,
    QuestionnaireImportRow
  } from '@/business/questionnaire'
  import {
    downloadResponseTemplate,
    parseResponseRows,
    readWorkbookRows
  } from './parse'

  const props = defineProps<{ roundId: string }>()
  const emit = defineEmits<{ close: []; imported: [] }>()
  const store = useBusiness()
  const visible = ref(true)
  const fileInput = ref<HTMLInputElement | null>(null)
  const fileName = ref('')
  const rows = ref<QuestionnaireImportRow[]>([])
  const preview = ref<QuestionnaireImportPreview | null>(null)
  const loading = ref(false)
  const importing = ref(false)
  const errorMessage = ref('')

  const round = computed(() =>
    store.questionnaires.rounds.find((item) => item.id === props.roundId)
  )
  const version = computed(() =>
    store.questionnaires.versions.find((item) => item.id === round.value?.versionId)
  )

  function reset() {
    rows.value = []
    preview.value = null
    errorMessage.value = ''
  }

  async function onFileChange(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file || !round.value || !version.value) return
    reset()
    fileName.value = file.name
    loading.value = true
    try {
      let sheetRows: unknown[][]
      try {
        sheetRows = await readWorkbookRows(file, '结果表', { requireSheet: true })
      } catch (error) {
        if (!(error instanceof Error) || !error.message.includes('缺少工作表“结果表”')) throw error
        // 兼容旧结果文件，新模板使用“结果表”。
        sheetRows = await readWorkbookRows(file, '作答表', { requireSheet: true })
      }
      const parsed = parseResponseRows(sheetRows, version.value)
      if (parsed.length === 0) throw new Error('表格中没有问卷结果数据行')
      rows.value = parsed
      preview.value = await previewQuestionnaireImportApi(round.value.id, parsed)
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : '问卷结果表格解析失败'
    } finally {
      loading.value = false
    }
  }

  function statusTagType(status: string) {
    if (status === '可导入') return 'success'
    if (status === '跳过') return 'info'
    return 'danger'
  }

  const canImport = computed(
    () => Boolean(preview.value && preview.value.summary.importable > 0) && !loading.value && !importing.value
  )

  async function confirmImport() {
    if (!canImport.value || !preview.value) return
    importing.value = true
    const existingBatchIds = new Set(store.questionnaires.batches.map((item) => item.id))
    try {
      const ok = await store.runCommand('importQuestionnaireResponses', {
        input: { roundId: props.roundId, fileName: fileName.value, rows: rows.value }
      })
      if (ok) {
        const batch = store.questionnaires.batches.find(
          (item) => item.roundId === props.roundId && !existingBatchIds.has(item.id)
        )
        ElMessage.success(
          batch
            ? `已导入 ${batch.importedCount} 条有效记录，跳过 ${batch.skippedCount} 条，错误 ${batch.errorCount} 条`
            : '导入完成，已刷新最新数据'
        )
        emit('imported')
        visible.value = false
      }
    } finally {
      importing.value = false
    }
  }
</script>
<template>
  <ElDrawer
    v-model="visible"
    title="导入问卷结果"
    size="min(100%, 760px)"
    append-to-body
    :close-on-click-modal="false"
    @closed="emit('close')"
  >
    <div class="import">
      <dl class="info">
        <dt>所属轮次</dt>
        <dd>{{ round?.name ?? '轮次缺失' }}</dd>
        <dt>问卷版本</dt>
        <dd>
          {{
            version ? `${version.name} · 第 ${version.version} 版（${version.questions.length} 题）` : '版本缺失'
          }}
        </dd>
      </dl>
      <ElAlert
        :title="`每行填写一名重点人员的一份问卷结果（逐题答案）；答案填写选项原文，共 ${
          version?.questions.length ?? 0
        } 题每题填写一个选项原文；填写时间格式 YYYY-MM-DD HH:mm。确认后仅导入有效记录，完全重复的记录跳过，错误行修正后可重新上传。`"
        type="info"
        :closable="false"
      />
      <div class="toolbar">
        <input
          ref="fileInput"
          type="file"
          accept=".xlsx"
          hidden
          @change="onFileChange"
        />
        <ElButton :icon="Upload" :loading="loading" @click="fileInput?.click()"
          >选择问卷结果表格</ElButton
        >
        <ElButton
          v-if="version"
          :icon="Download"
          @click="downloadResponseTemplate(version)"
          >下载问卷结果模板</ElButton
        >
        <span class="file-name">{{ fileName || '尚未选择文件' }}</span>
      </div>

      <ElAlert v-if="errorMessage" :title="errorMessage" type="error" :closable="false" />

      <template v-if="preview">
        <div class="summary">
          <span>共 <b>{{ preview.summary.total }}</b> 行</span>
          <span class="ok">可导入 <b>{{ preview.summary.importable }}</b></span>
          <span class="muted">跳过 <b>{{ preview.summary.skipped }}</b></span>
          <span class="danger">错误 <b>{{ preview.summary.errors }}</b></span>
        </div>
        <ElTable :data="preview.rows" row-key="row" max-height="360" size="small">
          <ElTableColumn prop="row" label="行号" width="64" />
          <ElTableColumn prop="nationalId" label="身份证号" width="166" show-overflow-tooltip />
          <ElTableColumn label="重点人员" min-width="120" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.personName ? `${row.personName} · ${row.personId}` : '—' }}
            </template>
          </ElTableColumn>
          <ElTableColumn prop="filledAt" label="填写时间" width="140" />
          <ElTableColumn label="状态" width="84">
            <template #default="{ row }">
              <ElTag :type="statusTagType(row.status)" effect="light">{{ row.status }}</ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="message" label="说明" min-width="200" show-overflow-tooltip />
        </ElTable>
      </template>
    </div>
    <template #footer>
      <ElButton @click="visible = false">取消</ElButton>
      <ElButton type="primary" :disabled="!canImport" :loading="importing" @click="confirmImport()">
        确认导入{{ preview ? ` ${preview.summary.importable} 条` : '' }}
      </ElButton>
    </template>
  </ElDrawer>
</template>
<style scoped>
  .import {
    display: flex;
    flex-direction: column;
    gap: 14px;
    font-size: 14px;
    color: var(--el-text-color-primary);
  }
  .info {
    display: grid;
    grid-template-columns: 80px 1fr;
    gap: 8px 12px;
  }
  .info dt {
    color: var(--el-text-color-regular);
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
  }
  .file-name {
    color: var(--el-text-color-regular);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .summary {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  .summary b {
    font-weight: 600;
  }
  .summary .ok b {
    color: var(--el-color-success);
  }
  .summary .danger b {
    color: var(--el-color-danger);
  }
  .summary .muted b {
    color: var(--el-text-color-secondary);
  }
</style>
