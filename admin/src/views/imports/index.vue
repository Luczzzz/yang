<script setup lang="ts">
  import { Download, Upload } from '@element-plus/icons-vue'
  import { useRoute, useRouter } from 'vue-router'
  import type { Revision } from '@/api/business'
  import { useBusiness } from '@/business/store'
  import { effectiveScreenValues, previewScreenRows } from '@/business/screen-data'
  import { roundProgress, versionLabel } from '@/business/questionnaire'
  import type { ScreenDataRow } from './parse'
  import {
    downloadScreenDataTemplate,
    parseScreenDataRows,
    readScreenDataWorkbook
  } from './parse'
  import { mergeImportHistory } from './history'
  import type { UnifiedImportRow } from './history'
  import VersionDrawer from '@/views/questionnaire/VersionDrawer.vue'
  import ImportDrawer from '@/views/questionnaire/ImportDrawer.vue'

  type ImportTab = 'screen-data' | 'questionnaire-template' | 'questionnaire-results'

  const tabs: { key: ImportTab; label: string }[] = [
    { key: 'screen-data', label: '大屏基础数据' },
    { key: 'questionnaire-template', label: '问卷模板' },
    { key: 'questionnaire-results', label: '问卷结果' }
  ]

  const route = useRoute()
  const router = useRouter()
  const store = useBusiness()

  function queryText(value: unknown) {
    const raw = Array.isArray(value) ? value[0] : value
    return typeof raw === 'string' ? raw : ''
  }
  function normalizeTab(value: unknown): ImportTab {
    const raw = queryText(value)
    if (raw === 'questionnaire-template' || raw === 'questionnaire-results' || raw === 'screen-data') {
      return raw
    }
    return 'screen-data'
  }

  const activeTab = ref<ImportTab>(normalizeTab(route.query.type))
  watch(
    () => route.query.type,
    (value) => {
      activeTab.value = normalizeTab(value)
    }
  )
  function selectTab(tab: ImportTab) {
    activeTab.value = tab
    router.replace({ path: '/imports', query: { type: tab } })
  }

  // 问卷模板：复用 VersionDrawer（不传 versionId 即上传模式）
  const templateOpen = ref(false)
  const viewVersionId = ref<string | null>(null)
  function onTemplateRegistered() {
    templateOpen.value = false
  }
  function openVersionDetail(versionId?: string) {
    if (versionId) viewVersionId.value = versionId
  }

  // 问卷结果：选择轮次后复用 ImportDrawer
  const sortedRounds = computed(() =>
    [...store.questionnaires.rounds].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  )
  const selectedRoundId = ref('')
  const selectedRound = computed(() => sortedRounds.value.find((item) => item.id === selectedRoundId.value))
  const selectedRoundProgress = computed(() =>
    selectedRound.value ? roundProgress(store.questionnaires, selectedRound.value) : null
  )
  const importRoundId = ref('')
  function syncRoundFromQuery() {
    const roundId = queryText(route.query.roundId)
    if (roundId && sortedRounds.value.some((item) => item.id === roundId)) {
      selectedRoundId.value = roundId
    }
  }
  syncRoundFromQuery()
  watch(() => route.query.roundId, syncRoundFromQuery)
  watch(sortedRounds, syncRoundFromQuery)
  function openResultImport() {
    if (!selectedRoundId.value) {
      ElMessage.warning('请先选择问卷轮次')
      return
    }
    importRoundId.value = selectedRoundId.value
  }

  // 大屏基础数据
  const screenFileInput = ref<HTMLInputElement | null>(null)
  const screenFileName = ref('')
  const screenRows = ref<ScreenDataRow[]>([])
  const screenPreview = ref<ReturnType<typeof previewScreenRows> | null>(null)
  const screenError = ref('')
  const screenLoading = ref(false)
  const screenImporting = ref(false)
  let screenRevision: Revision | null = null
  const screenCanImport = computed(() => {
    const preview = screenPreview.value
    return Boolean(
      preview &&
        preview.summary.errors === 0 &&
        preview.summary.importable > 0 &&
        preview.summary.importable === preview.summary.total &&
        !screenLoading.value &&
        !screenImporting.value
    )
  })

  function resetScreenImport() {
    screenFileName.value = ''
    screenRows.value = []
    screenPreview.value = null
    screenError.value = ''
    screenRevision = null
  }

  async function onScreenFileChange(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    resetScreenImport()
    screenFileName.value = file.name
    // 文件选取时固定并发基准 revision；轮询推进 revision 后仍以旧基准提交并由服务端拒绝。
    screenRevision = store.revision
    screenLoading.value = true
    try {
      const sheetRows = await readScreenDataWorkbook(file)
      const parsed = parseScreenDataRows(sheetRows)
      screenRows.value = parsed.rows
      screenPreview.value = parsed.preview
    } catch (error) {
      screenError.value = error instanceof Error ? error.message : '基础数据表格解析失败'
    } finally {
      screenLoading.value = false
    }
  }

  function screenValueText(raw: unknown) {
    if (raw === '' || raw === undefined || raw === null) return '（空）'
    return String(raw)
  }

  async function confirmScreenImport() {
    if (!screenCanImport.value || !screenPreview.value || screenRevision === null) return
    const rows = screenPreview.value.rows.map((row) => ({
      key: row.key,
      value: row.value as number
    }))
    const conflictsBefore = store.conflictCount
    screenImporting.value = true
    try {
      const ok = await store.runCommand(
        'importScreenData',
        { input: { rows, fileName: screenFileName.value } },
        { baseRevision: screenRevision }
      )
      if (ok) {
        ElMessage.success(`已导入 ${rows.length} 项基础数据`)
        resetScreenImport()
      } else if (store.conflictCount > conflictsBefore) {
        // 409 后必须重新上传并重新校验预览，不能用轮询后的 revision 静默重试。
        resetScreenImport()
        screenError.value = '数据已被其他用户更新，已刷新最新数据；请重新选择基础数据表格并确认预览后再导入。'
      }
    } finally {
      screenImporting.value = false
    }
  }

  function downloadScreenTemplate() {
    downloadScreenDataTemplate(effectiveScreenValues(store.screenData))
  }

  // 统一导入历史
  const historyRows = computed(() =>
    mergeImportHistory(store.screenData.batches, store.questionnaires.batches)
  )
  function typeTag(type: UnifiedImportRow['type']): 'primary' | 'success' | 'warning' {
    if (type === '基础数据') return 'primary'
    if (type === '问卷模板') return 'success'
    return 'warning'
  }
  function roundName(roundId?: string) {
    return store.questionnaires.rounds.find((item) => item.id === roundId)?.name ?? '轮次缺失'
  }
  function goRound(roundId?: string) {
    if (!roundId) return
    router.push({ path: '/questionnaires', query: { roundId } })
  }
  function goVersion(versionId?: string) {
    router.push({
      path: '/questionnaires',
      query: versionId ? { versionId } : undefined
    })
  }

  const errorDialog = ref(false)
  const errorReport = ref<UnifiedImportRow | null>(null)
  function openErrorReport(row: UnifiedImportRow) {
    errorReport.value = row
    errorDialog.value = true
  }
  function goReportRound() {
    const roundId = errorReport.value?.roundId
    errorDialog.value = false
    if (roundId) goRound(roundId)
  }
</script>

<template>
  <section class="workspace">
    <div class="heading">
      <div>
        <h1>导入中心</h1>
        <p class="sub">
          统一校验并导入大屏基础数据、问卷模板与问卷结果；三类导入均先校验预览，由平台管理员确认后写入。
        </p>
      </div>
      <div class="actions">
        <ElButton @click="router.push('/data-maintenance')">基础数据管理</ElButton>
        <ElButton @click="router.push('/questionnaires')">问卷管理</ElButton>
      </div>
    </div>

    <ElAlert
      v-if="store.failure"
      title="无法读取共享业务数据。请检查网络连接，稍后会自动重试或可重新登录。"
      type="error"
      :closable="false"
    />

    <template v-else>
      <div class="page-content ledger">
        <div class="tab-bar">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            :aria-pressed="activeTab === tab.key"
            @click="selectTab(tab.key)"
          >
            {{ tab.label }}
          </button>
        </div>

        <div v-if="activeTab === 'screen-data'" class="panel-body">
          <div class="panel-intro">
            <h2>大屏基础数据</h2>
            <p>
              使用工作表“基础数据”，表头为“项目编号、项目名称、数值”；项目名称仅作提示，项目编号需为可人工维护的固定项目。任一错误整批拒绝，全量校验通过后才可导入。
            </p>
          </div>
          <div class="toolbar">
            <input
              ref="screenFileInput"
              type="file"
              accept=".xlsx"
              hidden
              @change="onScreenFileChange"
            />
            <ElButton :icon="Download" @click="downloadScreenTemplate()">下载基础数据表</ElButton>
            <ElButton :icon="Upload" :loading="screenLoading" @click="screenFileInput?.click()"
              >选择基础数据表格</ElButton
            >
            <span class="file-name">{{ screenFileName || '尚未选择文件' }}</span>
          </div>
          <ElAlert v-if="screenError" :title="screenError" type="error" :closable="false" />

          <template v-if="screenPreview">
            <div class="summary">
              <span>共 <b>{{ screenPreview.summary.total }}</b> 行</span>
              <span class="ok">可导入 <b>{{ screenPreview.summary.importable }}</b></span>
              <span class="danger">错误 <b>{{ screenPreview.summary.errors }}</b></span>
            </div>
            <ElTable :data="screenPreview.rows" row-key="row" max-height="380" size="small">
              <ElTableColumn type="expand">
                <template #default="{ row }">
                  <div class="row-detail">
                    <span>项目编号：<code>{{ row.key || '—' }}</code></span>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn prop="row" label="行号" width="64" />
              <ElTableColumn prop="label" label="项目名称" min-width="240" show-overflow-tooltip />
              <ElTableColumn label="数值" width="130">
                <template #default="{ $index }">{{ screenValueText(screenRows[$index]?.value) }}</template>
              </ElTableColumn>
              <ElTableColumn label="校验" width="88">
                <template #default="{ row }">
                  <ElTag :type="row.status === '可导入' ? 'success' : 'danger'" effect="light">{{
                    row.status
                  }}</ElTag>
                </template>
              </ElTableColumn>
              <ElTableColumn prop="message" label="说明" min-width="200" show-overflow-tooltip />
            </ElTable>
            <div class="confirm-bar">
              <ElButton
                type="primary"
                :disabled="!screenCanImport"
                :loading="screenImporting"
                @click="confirmScreenImport()"
              >
                确认导入{{ screenCanImport ? ` ${screenPreview.summary.importable} 行` : '' }}
              </ElButton>
              <span v-if="!screenCanImport" class="confirm-hint">
                存在错误行或尚未解析数据时不能导入，请修正后重新选择文件。
              </span>
            </div>
          </template>
        </div>

        <div v-else-if="activeTab === 'questionnaire-template'" class="panel-body">
          <div class="panel-intro">
            <h2>问卷模板</h2>
            <p>
              问卷模板定义题目与选项，使用工作表“题本”，表头包含题号、类型（单）、标题、选项1…。上传后先预览题目，确认后登记为新的问卷版本，不覆盖历史版本。
            </p>
          </div>
          <div class="toolbar">
            <ElButton type="primary" :icon="Upload" @click="templateOpen = true"
              >上传问卷模板</ElButton
            >
            <ElButton
              @click="router.push({ path: '/questionnaires', query: { tab: 'versions' } })"
              >查看问卷版本</ElButton
            >
          </div>
          <p class="muted">
            题目或选项任一错误将整批拒绝；题目预览与校验在上传窗口完成，确认后自动出现在下方导入历史中。
          </p>
        </div>

        <div v-else class="panel-body">
          <div class="panel-intro">
            <h2>问卷结果</h2>
            <p>
              问卷结果仅导入重点人员在平台外填写的逐题答案，不评分、不判定风险。请选择轮次后上传结果表：有效行导入，完全重复的行跳过，错误行保留报告并可回到所属问卷查看。
            </p>
          </div>
          <ElAlert
            v-if="sortedRounds.length === 0"
            title="尚无问卷轮次，请先在问卷管理中创建轮次。"
            type="info"
            :closable="false"
          />
          <div class="toolbar">
            <ElSelect
              v-model="selectedRoundId"
              filterable
              placeholder="选择问卷轮次"
              class="round-select"
              :disabled="sortedRounds.length === 0"
            >
              <ElOption
                v-for="round in sortedRounds"
                :key="round.id"
                :value="round.id"
                :label="`${round.name} · ${versionLabel(store.questionnaires, round.versionId)}`"
              />
            </ElSelect>
            <ElButton
              type="primary"
              :icon="Upload"
              :disabled="!selectedRound"
              @click="openResultImport()"
              >上传问卷结果</ElButton
            >
            <ElButton v-if="!selectedRound" link type="primary" @click="router.push('/questionnaires')"
              >前往问卷管理</ElButton
            >
          </div>
          <div v-if="selectedRound && selectedRoundProgress" class="round-brief">
            <span>所属轮次：{{ selectedRound.name }}</span>
            <span>应填 <b>{{ selectedRoundProgress.total }}</b></span>
            <span>已完成 <b>{{ selectedRoundProgress.completed }}</b></span>
            <span>待导入 <b>{{ selectedRoundProgress.pending }}</b></span>
            <ElButton link type="primary" @click="goRound(selectedRound.id)">查看轮次详情</ElButton>
          </div>
        </div>
      </div>

      <div class="page-content ledger history">
        <div class="history-head">
          <div>
            <h2>导入历史</h2>
            <p>合并展示大屏基础数据、问卷模板与问卷结果的导入批次，保留操作人、时间与处理结果。</p>
          </div>
          <span>共 {{ historyRows.length }} 批</span>
        </div>
        <ElTable
          :data="historyRows"
          :row-key="(row: UnifiedImportRow) => row.key"
          empty-text="暂无导入记录"
          size="small"
        >
          <ElTableColumn type="expand">
            <template #default="{ row }">
              <div class="error-report">
                <template v-if="row.origin === 'questionnaire'">
                  <p v-if="row.errors.length === 0" class="muted">本批没有错误行。</p>
                  <ElTable v-else :data="row.errors" size="small">
                    <ElTableColumn prop="row" label="表格行号" width="90" />
                    <ElTableColumn prop="nationalId" label="身份证号" width="170" />
                    <ElTableColumn prop="message" label="错误原因" min-width="240" />
                  </ElTable>
                </template>
                <p v-else class="muted">整批校验通过后写入，无错误行记录。</p>
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="导入类型" width="110">
            <template #default="{ row }">
              <ElTag :type="typeTag(row.type)" effect="light">{{ row.type }}</ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="文件名" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ row.fileName || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn prop="importedAt" label="导入时间" width="140" />
          <ElTableColumn label="操作人" width="100">
            <template #default="{ row }">{{ row.importedBy.name }}</template>
          </ElTableColumn>
          <ElTableColumn prop="totalRows" label="总行数" width="76" />
          <ElTableColumn prop="importedCount" label="导入" width="66" />
          <ElTableColumn prop="skippedCount" label="跳过" width="66" />
          <ElTableColumn label="错误" width="66">
            <template #default="{ row }">
              <span :class="{ danger: row.errorCount > 0 }">{{ row.errorCount }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="所属业务" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">
              <template v-if="row.origin === 'questionnaire'">
                {{ roundName(row.roundId) }} ·
                {{ versionLabel(store.questionnaires, row.versionId ?? '') }}
              </template>
              <template v-else-if="row.type === '问卷模板'">
                {{ row.versionId ? versionLabel(store.questionnaires, row.versionId) : '问卷版本缺失' }}
              </template>
              <template v-else>大屏基础数据</template>
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="190" align="right">
            <template #default="{ row }">
              <template v-if="row.origin === 'screen' && row.type === '基础数据'">
                <ElButton link type="primary" @click="router.push('/data-maintenance')"
                  >查看基础数据</ElButton
                >
              </template>
              <template v-else-if="row.origin === 'screen'">
                <ElButton v-if="row.versionId" link type="primary" @click="openVersionDetail(row.versionId)"
                  >查看版本</ElButton
                >
                <ElButton link type="primary" @click="goVersion(row.versionId)">回所属问卷</ElButton>
              </template>
              <template v-else>
                <ElButton
                  v-if="row.errorCount > 0"
                  link
                  type="primary"
                  @click="openErrorReport(row)"
                  >查看错误报告</ElButton
                >
                <ElButton link type="primary" @click="goRound(row.roundId)">回所属问卷</ElButton>
              </template>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </template>

    <VersionDrawer
      v-if="templateOpen"
      @close="templateOpen = false"
      @registered="onTemplateRegistered"
    />
    <VersionDrawer
      v-if="viewVersionId"
      :version-id="viewVersionId"
      @close="viewVersionId = null"
      @registered="viewVersionId = null"
    />
    <ImportDrawer
      v-if="importRoundId"
      :round-id="importRoundId"
      @close="importRoundId = ''"
      @imported="importRoundId = ''"
    />

    <ElDialog
      v-model="errorDialog"
      :title="errorReport ? `${errorReport.fileName || errorReport.id} · 错误报告` : '错误报告'"
      width="min(92vw, 700px)"
      append-to-body
    >
      <template v-if="errorReport">
        <p class="dialog-hint">
          {{ roundName(errorReport.roundId) }} · 共 {{ errorReport.errorCount }} 行错误，已导入有效行
          {{ errorReport.importedCount }} 行。
        </p>
        <ElTable :data="errorReport.errors" size="small" empty-text="本批没有错误行">
          <ElTableColumn prop="row" label="表格行号" width="90" />
          <ElTableColumn prop="nationalId" label="身份证号" width="170" />
          <ElTableColumn prop="message" label="错误原因" min-width="240" />
        </ElTable>
      </template>
      <template #footer>
        <ElButton @click="errorDialog = false">关闭</ElButton>
        <ElButton v-if="errorReport?.roundId" type="primary" @click="goReportRound()"
          >回所属问卷</ElButton
        >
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
  .actions,
  .tab-bar,
  .toolbar,
  .summary,
  .round-brief,
  .confirm-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  .heading {
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 18px;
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
  .tab-bar {
    gap: 24px;
    margin-bottom: 12px;
  }
  .tab-bar button {
    padding: 8px 0;
    color: var(--el-text-color-primary);
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    background: none;
    border: 0;
    border-bottom: 2px solid transparent;
  }
  .tab-bar button[aria-pressed='true'],
  .tab-bar button:hover {
    color: var(--el-color-primary);
  }
  .tab-bar button[aria-pressed='true'] {
    border-color: currentColor;
  }
  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .panel-intro h2,
  .history-head h2 {
    font-size: 16px;
    font-weight: 600;
  }
  .panel-intro p,
  .history-head p {
    max-width: 72ch;
    margin-top: 4px;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.7;
  }
  .file-name {
    color: var(--el-text-color-regular);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .muted {
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.7;
  }
  .summary {
    gap: 18px;
    color: var(--el-text-color-regular);
    font-size: 13px;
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
  code {
    color: var(--el-text-color-regular);
    font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
    font-size: 11px;
    overflow-wrap: anywhere;
  }
  .confirm-bar {
    justify-content: flex-start;
  }
  .confirm-hint {
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .round-select {
    width: min(100%, 420px);
  }
  .round-brief {
    gap: 16px;
    padding: 10px 14px;
    color: var(--el-text-color-regular);
    font-size: 13px;
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }
  .round-brief b {
    color: var(--el-text-color-primary);
    font-weight: 600;
  }
  .history {
    margin-top: 16px;
    padding: 14px 16px 18px;
  }
  .history-head {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: flex-start;
    justify-content: space-between;
    margin-bottom: 12px;
  }
  .history-head > span {
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .error-report {
    padding: 4px 12px 8px;
  }
  .row-detail {
    padding: 2px 12px;
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .danger {
    color: var(--el-color-danger);
    font-weight: 600;
  }
  .dialog-hint {
    margin-bottom: 12px;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.7;
  }
  .ledger {
    border: 1px solid var(--default-border);
    padding: 14px 16px 18px;
  }
  button:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
  @media (max-width: 720px) {
    .workspace {
      padding-top: 15px;
    }
    .ledger.page-content {
      padding: 12px !important;
    }
    h1 {
      font-size: 20px;
    }
  }
</style>
