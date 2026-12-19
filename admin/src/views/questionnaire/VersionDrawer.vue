<script setup lang="ts">
  import { Upload } from '@element-plus/icons-vue'
  import { useBusiness } from '@/business/store'
  import type { QuestionnaireQuestion } from '@/business/questionnaire'
  import {
    downloadResponseTemplate,
    parseQuestionBankRows,
    readWorkbookRows
  } from './parse'

  const props = defineProps<{ versionId?: string }>()
  const emit = defineEmits<{ close: []; registered: [] }>()
  const store = useBusiness()
  const visible = ref(true)
  const viewVersion = computed(() =>
    props.versionId ? store.questionnaires.versions.find((item) => item.id === props.versionId) : undefined
  )
  const isRegister = computed(() => !props.versionId)

  const name = ref('')
  const fileName = ref('')
  const questions = ref<QuestionnaireQuestion[]>([])
  const issues = ref<string[]>([])
  const parseError = ref('')
  const parsing = ref(false)
  const saving = ref(false)
  const fileInput = ref<HTMLInputElement | null>(null)

  async function onFileChange(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    previewReset()
    fileName.value = file.name
    if (!name.value.trim()) name.value = file.name.replace(/\.xlsx$/i, '').trim()
    parsing.value = true
    try {
      const rows = await readWorkbookRows(file, '题本', { requireSheet: true })
      const parsed = parseQuestionBankRows(rows)
      questions.value = parsed.questions
      issues.value = parsed.issues
    } catch (error) {
      parseError.value = error instanceof Error ? error.message : '题本文件解析失败'
    } finally {
      parsing.value = false
    }
  }

  function previewReset() {
    questions.value = []
    issues.value = []
    parseError.value = ''
  }

  const canSubmit = computed(
    () =>
      Boolean(name.value.trim()) &&
      Boolean(fileName.value.trim()) &&
      questions.value.length > 0 &&
      issues.value.length === 0 &&
      !parseError.value &&
      !parsing.value &&
      !saving.value
  )

  async function submit() {
    if (!canSubmit.value) return
    saving.value = true
    try {
      const ok = await store.runCommand('registerQuestionnaireVersion', {
        input: {
          name: name.value.trim(),
          fileName: fileName.value.trim(),
          questions: questions.value.map((question) => ({
            ...question,
            options: [...question.options]
          }))
        }
      })
      if (ok) {
        ElMessage.success('问卷版本已登记')
        emit('registered')
        visible.value = false
      }
    } finally {
      saving.value = false
    }
  }
</script>
<template>
  <ElDrawer
    v-model="visible"
    :title="isRegister ? '上传问卷模板' : '问卷版本详情'"
    size="min(100%, 620px)"
    append-to-body
    @closed="emit('close')"
  >
    <div v-if="isRegister" class="version-form">
      <p class="notice">
        问卷模板使用工作表“题本”，表头包含题号、类型（单）、标题、选项1…。上传后先预览题目，确认登记为新版本，不覆盖历史版本。
      </p>
      <ElForm label-position="top" @submit.prevent="submit()">
        <ElFormItem label="问卷名称" required>
          <ElInput
            v-model.trim="name"
            maxlength="100"
            placeholder="例如：中国中学生心理健康量表（MSSMHS）"
          />
        </ElFormItem>
        <ElFormItem label="问卷模板文件" required>
          <input
            ref="fileInput"
            type="file"
            accept=".xlsx"
            hidden
            @change="onFileChange"
          />
          <div class="file-pick">
            <ElButton :icon="Upload" :loading="parsing" @click="fileInput?.click()"
              >选择问卷模板表格</ElButton
            >
            <span>{{ fileName || '尚未选择文件' }}</span>
          </div>
        </ElFormItem>
      </ElForm>
      <ElAlert v-if="parseError" :title="parseError" type="error" :closable="false" />
      <ElAlert
        v-else-if="issues.length > 0"
        title="问卷模板存在以下问题，请修正后重新选择文件"
        type="error"
        :closable="false"
      >
        <ul class="issue-list">
          <li v-for="(issue, index) in issues" :key="index">{{ issue }}</li>
        </ul>
      </ElAlert>
      <template v-if="questions.length > 0">
        <p class="preview-title">题目预览：共 {{ questions.length }} 道单选题</p>
        <ElTable :data="questions" row-key="number" max-height="320" size="small">
          <ElTableColumn prop="number" label="题号" width="64" />
          <ElTableColumn prop="title" label="题干" min-width="200" show-overflow-tooltip />
          <ElTableColumn label="选项" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ row.options.join(' / ') }}</template>
          </ElTableColumn>
        </ElTable>
      </template>
    </div>

    <div v-else-if="viewVersion" class="version-view">
      <dl class="info">
        <dt>版本编号</dt>
        <dd>{{ viewVersion.id }}</dd>
        <dt>问卷名称</dt>
        <dd>{{ viewVersion.name }}</dd>
        <dt>版本</dt>
        <dd>第 {{ viewVersion.version }} 版</dd>
        <dt>登记时间</dt>
        <dd>{{ viewVersion.createdAt }} · {{ viewVersion.createdBy.name }}</dd>
        <dt>题目数量</dt>
        <dd>{{ viewVersion.questions.length }} 道单选题</dd>
      </dl>
      <ElAlert
        title="历史版本的题目与选项不会被后续登记覆盖；已有问卷结果始终对应填写时的版本。"
        type="info"
        :closable="false"
      />
      <ElTable :data="viewVersion.questions" row-key="number" max-height="420" size="small">
        <ElTableColumn prop="number" label="题号" width="64" />
        <ElTableColumn prop="title" label="题干" min-width="220" />
        <ElTableColumn label="选项" min-width="200">
          <template #default="{ row }">{{ row.options.join(' / ') }}</template>
        </ElTableColumn>
      </ElTable>
    </div>
    <ElAlert v-else title="未找到该问卷版本。" type="warning" :closable="false" />

    <template #footer>
      <ElButton @click="visible = false">{{
        isRegister ? '取消' : '关闭'
      }}</ElButton>
      <ElButton
        v-if="!isRegister && viewVersion"
        type="primary"
        @click="downloadResponseTemplate(viewVersion)"
        >下载问卷结果模板</ElButton
      >
      <ElButton v-if="isRegister" type="primary" :disabled="!canSubmit" :loading="saving" @click="submit()"
        >登记为新版本</ElButton
      >
    </template>
  </ElDrawer>
</template>
<style scoped>
  .version-form,
  .version-view {
    display: flex;
    flex-direction: column;
    gap: 14px;
    font-size: 14px;
    color: var(--el-text-color-primary);
  }
  .notice {
    padding: 10px 14px;
    font-size: 13px;
    line-height: 1.7;
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }
  .file-pick {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    color: var(--el-text-color-regular);
    font-size: 13px;
  }
  .preview-title {
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  .issue-list {
    padding-left: 18px;
  }
  .info {
    display: grid;
    grid-template-columns: 80px 1fr;
    gap: 8px 12px;
  }
  .info dt {
    color: var(--el-text-color-regular);
  }
</style>
