<script setup lang="ts">
  import { Plus, Upload } from '@element-plus/icons-vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useBusiness } from '@/business/store'
  import { roundProgress, versionLabel } from '@/business/questionnaire'
  import type { QuestionnaireRound } from '@/business/questionnaire'
  import { downloadResponseTemplate } from './parse'
  import VersionDrawer from './VersionDrawer.vue'
  import RoundDrawer from './RoundDrawer.vue'
  import ResponseDrawer from './ResponseDrawer.vue'

  const route = useRoute()
  const router = useRouter()
  const store = useBusiness()
  const tab = ref<'rounds' | 'versions'>('rounds')
  const versions = computed(() => store.questionnaires.versions)
  const rounds = computed(() => store.questionnaires.rounds)
  const sortedRounds = computed(() =>
    [...rounds.value].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  )
  const sortedVersions = computed(() =>
    [...versions.value].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  )
  function progressOf(round: QuestionnaireRound) {
    return roundProgress(store.questionnaires, round)
  }

  const versionDrawer = ref<string | null>(null)
  function openVersion(versionId: string) {
    versionDrawer.value = versionId
  }

  const createOpen = ref(false)
  const createForm = ref({ name: '', versionId: '' })
  function openCreate() {
    if (versions.value.length === 0) {
      ElMessage.warning('请先在导入中心上传问卷模板')
      return
    }
    createForm.value = { name: '', versionId: sortedVersions.value[0]?.id ?? '' }
    createOpen.value = true
  }
  async function submitCreate() {
    const name = createForm.value.name.trim()
    if (!name) {
      ElMessage.warning('请填写轮次名称')
      return
    }
    if (!createForm.value.versionId) {
      ElMessage.warning('请选择问卷版本')
      return
    }
    const ok = await store.runCommand('createQuestionnaireRound', {
      input: { name, versionId: createForm.value.versionId }
    })
    if (ok) {
      ElMessage.success('问卷轮次已创建')
      createOpen.value = false
      tab.value = 'rounds'
    }
  }

  function openTemplateImport() {
    router.push({ path: '/imports', query: { type: 'questionnaire-template' } })
  }
  function openResultImport(id: string) {
    router.push({ path: '/imports', query: { type: 'questionnaire-results', roundId: id } })
  }
  const roundId = ref('')
  const responseId = ref('')

  function openFromQuery() {
    const roundQuery = Array.isArray(route.query.roundId) ? route.query.roundId[0] : route.query.roundId
    const versionQuery = Array.isArray(route.query.versionId)
      ? route.query.versionId[0]
      : route.query.versionId
    if (route.query.tab === 'versions') tab.value = 'versions'
    if (typeof roundQuery === 'string' && rounds.value.some((item) => item.id === roundQuery)) {
      roundId.value = roundQuery
    }
    if (
      typeof versionQuery === 'string' &&
      versions.value.some((item) => item.id === versionQuery)
    ) {
      versionDrawer.value = versionQuery
    }
  }
  onMounted(openFromQuery)
  watch(() => route.query, openFromQuery)
</script>
<template>
  <section class="workspace">
    <div class="heading">
      <div>
        <h1>问卷管理</h1>
        <p class="sub">
          管理问卷模板版本、轮次与问卷结果查看；模板与结果上传请在导入中心完成，不评分、不判定风险、不生成预警。
        </p>
      </div>
      <div class="actions">
        <ElButton :icon="Upload" @click="openTemplateImport()">上传问卷模板</ElButton>
        <ElButton type="primary" :icon="Plus" :disabled="store.failure" @click="openCreate()"
          >新建轮次</ElButton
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
      <div class="tab-bar">
        <button :aria-pressed="tab === 'rounds'" @click="tab = 'rounds'">
          问卷轮次 <b>{{ rounds.length }}</b>
        </button>
        <button :aria-pressed="tab === 'versions'" @click="tab = 'versions'">
          问卷版本 <b>{{ versions.length }}</b>
        </button>
      </div>

      <template v-if="tab === 'rounds'">
        <ElTable
          :data="sortedRounds"
          row-key="id"
          empty-text="暂无问卷轮次，请先在导入中心上传问卷模板并新建轮次"
        >
          <ElTableColumn label="轮次名称" min-width="200">
            <template #default="{ row }">
              <button class="link-button" @click="roundId = row.id">{{ row.name }}</button>
              <small>{{ row.id }}</small>
            </template>
          </ElTableColumn>
          <ElTableColumn label="问卷版本" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">{{ versionLabel(store.questionnaires, row.versionId) }}</template>
          </ElTableColumn>
          <ElTableColumn prop="createdAt" label="创建时间" width="140" />
          <ElTableColumn label="应填人数" width="90">
            <template #default="{ row }">{{ progressOf(row).total }}</template>
          </ElTableColumn>
          <ElTableColumn label="已完成" width="84">
            <template #default="{ row }">{{ progressOf(row).completed }}</template>
          </ElTableColumn>
          <ElTableColumn label="待导入" width="84">
            <template #default="{ row }">{{ progressOf(row).pending }}</template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="200" align="right">
            <template #default="{ row }">
              <ElButton link type="primary" @click="roundId = row.id">查看</ElButton>
              <ElButton link type="primary" @click="openResultImport(row.id)">导入问卷结果</ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </template>

      <template v-else>
        <ElTable
          :data="sortedVersions"
          row-key="id"
          empty-text="暂无问卷版本，请在导入中心上传问卷模板登记初始版本"
        >
          <ElTableColumn prop="id" label="版本编号" width="100" />
          <ElTableColumn prop="name" label="问卷名称" min-width="220" show-overflow-tooltip />
          <ElTableColumn label="版本" width="86">
            <template #default="{ row }">第 {{ row.version }} 版</template>
          </ElTableColumn>
          <ElTableColumn label="题目数" width="84">
            <template #default="{ row }">{{ row.questions.length }} 题</template>
          </ElTableColumn>
          <ElTableColumn prop="createdAt" label="登记时间" width="140" />
          <ElTableColumn label="登记人" width="100">
            <template #default="{ row }">{{ row.createdBy.name }}</template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="190" align="right">
            <template #default="{ row }">
              <ElButton link type="primary" @click="openVersion(row.id)">查看题目</ElButton>
              <ElButton link type="primary" @click="downloadResponseTemplate(row)"
                >下载问卷结果模板</ElButton
              >
            </template>
          </ElTableColumn>
        </ElTable>
      </template>
    </div>

    <ElDialog
      v-model="createOpen"
      title="新建问卷轮次"
      width="min(92vw, 500px)"
      append-to-body
      :close-on-click-modal="false"
    >
      <ElForm label-position="top" @submit.prevent="submitCreate()">
        <ElAlert
          title="应填名单固定为创建时全部启用中的重点人员；后续档案变化不会自动改写名单，可在轮次详情中明确调整。"
          type="info"
          :closable="false"
          class="dialog-hint"
        />
        <ElFormItem label="轮次名称" required>
          <ElInput
            v-model.trim="createForm.name"
            maxlength="100"
            placeholder="例如：2026年秋季重点人员心理测评"
          />
        </ElFormItem>
        <ElFormItem label="问卷版本" required>
          <ElSelect v-model="createForm.versionId" placeholder="请选择问卷版本" style="width: 100%">
            <ElOption
              v-for="version in sortedVersions"
              :key="version.id"
              :value="version.id"
              :label="`${version.name} · 第 ${version.version} 版`"
            />
          </ElSelect>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="createOpen = false">取消</ElButton>
        <ElButton type="primary" @click="submitCreate()">创建轮次</ElButton>
      </template>
    </ElDialog>

    <VersionDrawer
      v-if="versionDrawer"
      :version-id="versionDrawer"
      @close="versionDrawer = null"
      @registered="versionDrawer = null"
    />
    <RoundDrawer
      v-if="roundId"
      :round-id="roundId"
      @close="roundId = ''"
      @import="openResultImport(roundId)"
      @open-response="responseId = $event"
    />
    <ResponseDrawer v-if="responseId" :response-id="responseId" @close="responseId = ''" />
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
  .tab-bar {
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
  .ledger {
    border: 1px solid var(--default-border);
    padding: 14px 16px 18px;
  }
  .tab-bar {
    gap: 24px;
    margin-bottom: 10px;
  }
  .tab-bar button,
  .link-button {
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    color: var(--el-text-color-primary);
    text-align: left;
  }
  .tab-bar button {
    padding: 8px 0;
    border-bottom: 2px solid transparent;
  }
  .tab-bar button[aria-pressed='true'] {
    border-color: currentColor;
  }
  .tab-bar button[aria-pressed='true'],
  .tab-bar button:hover,
  .link-button:hover {
    color: var(--el-color-primary);
  }
  .tab-bar b {
    margin-left: 3px;
    font-weight: 600;
  }
  small {
    display: block;
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 19px;
  }
  .dialog-hint {
    margin-bottom: 14px;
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
