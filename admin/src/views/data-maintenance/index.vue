<script setup lang="ts">
  import { Check, RefreshLeft, Upload } from '@element-plus/icons-vue'
  import { useRouter } from 'vue-router'
  import { useBusiness } from '@/business/store'
  import {
    automaticScreenKeys,
    dirtyScreenRows,
    effectiveScreenValues,
    groupScreenFields,
    mergeScreenBaselineRefresh,
    screenFields
  } from '@/business/screen-data'
  import type { ScreenField } from '@/business/screen-data'

  const router = useRouter()
  const store = useBusiness()

  const groups = groupScreenFields()
  const baseline = computed(() => effectiveScreenValues(store.screenData))
  const draft = reactive<Record<string, number | undefined>>({})
  // 编辑会话开始时冻结的基准值，与 store 的外部基线分开，避免冲突刷新把未改字段算作已改。
  const editBase = ref<Record<string, number> | null>(null)

  const automaticLabels: Record<string, string> = {
    'preventionSexual.total': '防性侵关注人员总数',
    'crime.total': '防犯罪关注人员总数',
    'suicide.total': '防自杀关注人员总数',
    'preventionSexual.eduTotal': '防性侵宣教总人次',
    'suicide.activities': '防自杀宣教活动场次',
    'suicide.participants': '防自杀宣教覆盖人次',
    'crime.visits': '防犯罪走访次数',
    'suicide.visits': '防自杀走访次数'
  }
  const automaticHints = automaticScreenKeys.map((key) => ({
    key,
    label: automaticLabels[key] ?? key
  }))

  function resetDraft() {
    const values = baseline.value
    for (const field of screenFields) draft[field.key] = values[field.key]
  }
  resetDraft()

  function isValidValue(field: ScreenField, value: number | undefined) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return false
    if (field.kind === 'count') return Number.isSafeInteger(value) && value >= 0
    if (field.kind === 'latitude') return value >= -90 && value <= 90
    return value >= -180 && value <= 180
  }

  const comparisonBase = computed(() => editBase.value ?? baseline.value)
  const invalidKeys = computed(
    () =>
      new Set(
        screenFields
          .filter((field) => !isValidValue(field, draft[field.key]))
          .map((field) => field.key)
      )
  )
  const dirtyKeys = computed(
    () =>
      new Set(
        screenFields
          .filter((field) => draft[field.key] !== comparisonBase.value[field.key])
          .map((field) => field.key)
      )
  )
  const dirty = computed(() => editBase.value !== null && dirtyKeys.value.size > 0)
  const saving = ref(false)

  function startEdit() {
    if (editBase.value) return
    editBase.value = { ...baseline.value }
    if (!store.editing) store.beginEdit()
  }

  function finishEdit() {
    editBase.value = null
    resetDraft()
    if (store.editing) store.endEdit()
  }

  // 外部刷新（轮询、保存响应或 409 冲突重载）：未改字段跟随最新基准，已改字段保留草稿。
  watch(
    () => store.screenData,
    () => {
      const nextBase = baseline.value
      if (!editBase.value) {
        resetDraft()
        return
      }
      const merged = mergeScreenBaselineRefresh({ ...draft }, editBase.value, nextBase)
      for (const field of screenFields) draft[field.key] = merged.draft[field.key]
      editBase.value = merged.base
      if (dirtyKeys.value.size === 0) finishEdit()
    }
  )
  onUnmounted(() => {
    editBase.value = null
    if (store.editing) store.endEdit()
  })

  function minOf(field: ScreenField) {
    if (field.kind === 'count') return 0
    return field.kind === 'latitude' ? -90 : -180
  }
  function maxOf(field: ScreenField) {
    if (field.kind === 'count') return Number.MAX_SAFE_INTEGER
    return field.kind === 'latitude' ? 90 : 180
  }
  function stepOf(field: ScreenField) {
    return field.kind === 'count' ? 1 : 0.000001
  }
  function precisionOf(field: ScreenField) {
    return field.kind === 'count' ? 0 : 6
  }
  function valueOf(field: ScreenField) {
    const value = draft[field.key]
    return typeof value === 'number' ? value : undefined
  }
  function setValue(field: ScreenField, value: number | undefined) {
    if (!editBase.value) {
      if (value === baseline.value[field.key]) {
        draft[field.key] = value
        return
      }
      startEdit()
    }
    draft[field.key] = value
    if (dirtyKeys.value.size === 0) finishEdit()
  }

  function discardDraft() {
    finishEdit()
  }

  async function save() {
    if (!dirty.value || invalidKeys.value.size > 0 || saving.value) return
    saving.value = true
    try {
      const rows = dirtyScreenRows({ ...draft }, editBase.value ?? baseline.value)
      if (rows.length === 0) return
      const ok = await store.runCommand('saveScreenData', { input: { rows } })
      if (ok) {
        ElMessage.success('基础数据已保存')
        finishEdit()
      }
    } finally {
      saving.value = false
    }
  }
</script>

<template>
  <section class="workspace">
    <div class="heading">
      <div>
        <h1>基础数据管理</h1>
        <p class="sub">
          按大屏固定栏目维护暂无明确业务记录来源的数据；已有业务自动统计的项目不在此处修改。
        </p>
        <p class="meta">
          <template v-if="store.screenData.updatedAt">
            最近保存：{{ store.screenData.updatedAt }}
            <template v-if="store.screenData.updatedBy">
              · {{ store.screenData.updatedBy.name }}
            </template>
          </template>
          <template v-else>尚无人工保存记录，当前显示大屏目录默认值。</template>
        </p>
      </div>
      <div class="actions">
        <ElButton :icon="Upload" @click="router.push({ path: '/imports', query: { type: 'screen-data' } })"
          >批量导入</ElButton
        >
        <ElButton :icon="RefreshLeft" :disabled="!dirty || saving" @click="discardDraft()"
          >放弃修改</ElButton
        >
        <ElButton
          type="primary"
          :icon="Check"
          :disabled="!dirty || invalidKeys.size > 0 || store.failure"
          :loading="saving"
          @click="save()"
          >保存修改</ElButton
        >
      </div>
    </div>

    <ElAlert
      v-if="store.failure"
      title="无法读取共享业务数据。请检查网络连接，稍后会自动重试或可重新登录。"
      type="error"
      :closable="false"
    />

    <template v-else>
      <ElCollapse class="readonly-note">
        <ElCollapseItem name="auto-fields">
          <template #title>
            <span class="readonly-head">
              <ElTag type="info" effect="light">只读</ElTag>
              <strong class="readonly-title">业务自动统计项目</strong>
              <span
                >共 {{ automaticHints.length }} 项 · 由共享业务记录自动计算，不接受人工值覆盖；如有错误请到对应业务更正。</span
              >
            </span>
          </template>
          <ul class="readonly-list">
            <li v-for="item in automaticHints" :key="item.key">
              <span class="readonly-label">{{ item.label }}</span>
              <span class="readonly-state">自动统计 · 只读</span>
            </li>
          </ul>
        </ElCollapseItem>
      </ElCollapse>

      <ElAlert
        v-if="invalidKeys.size > 0"
        :title="`有 ${invalidKeys.size} 个项目数值不符合要求：数量为非负整数，纬度 -90 至 90，经度 -180 至 180。`"
        type="warning"
        :closable="false"
        class="invalid-alert"
      />

      <div class="groups">
        <section v-for="group in groups" :key="group.group" class="page-content group">
          <div class="group-head">
            <h2>{{ group.group }}</h2>
            <span>{{ group.fields.length }} 项</span>
          </div>
          <div class="field-grid">
            <div
              v-for="field in group.fields"
              :key="field.key"
              class="field-row"
              :class="{
                changed: dirtyKeys.has(field.key),
                invalid: invalidKeys.has(field.key)
              }"
            >
              <label class="field-title" :for="`screen-field-${field.key}`">
                <span>{{ field.label }}</span>
                <small v-if="dirtyKeys.has(field.key)">已修改</small>
              </label>
              <ElInputNumber
                :id="`screen-field-${field.key}`"
                :model-value="valueOf(field)"
                :min="minOf(field)"
                :max="maxOf(field)"
                :step="stepOf(field)"
                :precision="precisionOf(field)"
                :controls="false"
                :value-on-clear="null"
                :disabled="saving"
                class="field-input"
                @update:model-value="(value: number | undefined | null) => setValue(field, value ?? undefined)"
              />
            </div>
          </div>
          <details class="group-keys">
            <summary>查看本组项目编号（用于批量导入表）</summary>
            <ul>
              <li v-for="field in group.fields" :key="field.key">
                <code>{{ field.key }}</code>
                <span>{{ field.label }}</span>
              </li>
            </ul>
          </details>
        </section>
      </div>

      <div class="save-bar" :class="{ active: dirty }">
        <span v-if="dirty">已修改 {{ dirtyKeys.size }} 项（保存时仅提交修改项目），保存前已暂停自动刷新。</span>
        <span v-else>当前没有未保存的修改。</span>
        <div class="save-actions">
          <ElButton :disabled="!dirty || saving" @click="discardDraft()">放弃修改</ElButton>
          <ElButton
            type="primary"
            :disabled="!dirty || invalidKeys.size > 0"
            :loading="saving"
            @click="save()"
            >保存修改</ElButton
          >
        </div>
      </div>
    </template>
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
  .group-head,
  .readonly-head,
  .save-bar,
  .save-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  .heading,
  .group-head,
  .save-bar {
    justify-content: space-between;
  }
  .heading {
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
  .meta {
    margin-top: 6px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }
  .readonly-note {
    margin-bottom: 16px;
    overflow: hidden;
    background: var(--el-fill-color-light);
    border: 1px solid var(--default-border);
    border-radius: 6px;
    --el-collapse-border-color: transparent;
    --el-collapse-header-bg-color: transparent;
    --el-collapse-content-bg-color: transparent;
  }
  .readonly-note :deep(.el-collapse-item__header) {
    height: auto;
    padding: 12px 16px;
    line-height: 1.6;
    border-bottom: 0;
  }
  .readonly-note :deep(.el-collapse-item__wrap) {
    border-bottom: 0;
  }
  .readonly-note :deep(.el-collapse-item__content) {
    padding: 0 16px 14px;
  }
  .readonly-head {
    flex-wrap: wrap;
    gap: 10px;
    width: 100%;
    padding-right: 12px;
    text-align: left;
  }
  .readonly-title {
    font-size: 15px;
    font-weight: 600;
  }
  .readonly-head span {
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 1.6;
  }
  .readonly-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 6px 18px;
    margin: 0;
    list-style: none;
  }
  .readonly-list li {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 8px;
    align-items: baseline;
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .readonly-label {
    color: var(--el-text-color-primary);
    font-size: 13px;
  }
  .readonly-state {
    color: var(--el-text-color-secondary);
  }
  code {
    color: var(--el-text-color-secondary);
    font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
    font-size: 11px;
    overflow-wrap: anywhere;
  }
  .invalid-alert {
    margin-bottom: 14px;
  }
  .groups {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .group {
    padding: 14px 16px 18px;
  }
  .group-head {
    margin-bottom: 12px;
  }
  .group-head h2 {
    font-size: 16px;
    font-weight: 600;
  }
  .group-head span {
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .field-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 10px 18px;
  }
  .field-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    border: 1px solid transparent;
    border-radius: 5px;
  }
  .field-row.changed {
    background: var(--el-fill-color-light);
    border-color: var(--el-color-primary-light-7);
  }
  .field-row.invalid {
    border-color: var(--el-color-danger-light-5);
  }
  .field-title {
    display: flex;
    gap: 8px;
    align-items: baseline;
    justify-content: space-between;
    font-size: 13px;
    color: var(--el-text-color-primary);
  }
  .field-title small {
    color: var(--el-color-primary);
    font-size: 11px;
    white-space: nowrap;
  }
  .field-input {
    width: 100%;
  }
  .field-input :deep(.el-input__inner) {
    text-align: left;
  }
  .group-keys {
    margin-top: 12px;
    color: var(--el-text-color-regular);
    font-size: 12px;
  }
  .group-keys summary {
    width: fit-content;
    cursor: pointer;
  }
  .group-keys ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 4px 16px;
    padding: 8px 0 0;
    margin: 0;
    list-style: none;
  }
  .group-keys li {
    display: flex;
    gap: 8px;
    align-items: baseline;
  }
  .save-bar {
    position: sticky;
    bottom: 0;
    z-index: 5;
    padding: 10px 14px;
    margin-top: 16px;
    color: var(--el-text-color-regular);
    font-size: 12px;
    background: var(--default-box-color);
    border: 1px solid var(--default-border);
    border-radius: 6px;
  }
  .save-bar.active {
    color: var(--el-text-color-primary);
    border-color: var(--el-color-primary-light-5);
  }
  button:focus-visible,
  .field-input:focus-within {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
  @media (max-width: 720px) {
    .workspace {
      padding-top: 15px;
    }
    h1 {
      font-size: 20px;
    }
    .group.page-content {
      padding: 12px !important;
    }
    .save-bar {
      flex-direction: column;
      align-items: stretch;
    }
    .save-actions {
      justify-content: flex-end;
    }
  }
</style>
