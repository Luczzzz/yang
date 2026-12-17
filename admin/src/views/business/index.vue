<script setup lang="ts">
  import { Plus, Search, RefreshLeft } from '@element-plus/icons-vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useBusiness } from '@/business/store'
  import { categories, draft, labels, outcomes, status } from '@/business/model'
  import type { Category, Entry, Kind } from '@/business/model'
  import RecordDrawer from './RecordDrawer.vue'
  import PersonDetail from './PersonDetail.vue'
  import CategoryTag from './CategoryTag.vue'
  import { categoryColors } from './category-colors'

  const props = defineProps<{ kind: Kind }>()
  const store = useBusiness()
  const route = useRoute()
  const router = useRouter()
  const { width } = useWindowSize()
  const mobile = computed(() => width.value < 720)
  const page = ref(1)
  const size = ref(10)
  const query = ref(''),
    category = ref<Category | ''>(''),
    filter = ref('')
  const drawer = ref<{ row: Entry; mode: 'detail' | 'edit' }>()
  const selectedPersonId = ref<string>()
  const title = computed(() => labels[props.kind])
  const placeholder = {
    person: '搜索姓名、编号、标签、地址、学校、电话或单位',
    visit: '搜索走访对象、走访人、方式或日期',
    activity: '搜索活动名称、地点、单位或日期'
  }
  const rows = computed(() => store.data.filter((r) => r.kind === props.kind))
  const nameOf = (row: Entry) =>
    'personId' in row ? store.byId.get(row.personId)?.name || '档案缺失' : row.name
  const matches = computed(() =>
    rows.value.filter((row) => {
      if (category.value) {
        if (row.kind === 'person') {
          if (!row.tags.includes(category.value)) return false
        } else if (row.category !== category.value) return false
      }
      const fields = [
        nameOf(row),
        ...Object.values(row)
          .map((value) => (Array.isArray(value) ? value.join(' ') : value))
          .filter((value) => typeof value === 'string')
      ]
      return fields.join(' ').toLowerCase().includes(query.value.trim().toLowerCase())
    })
  )
  const tabs = computed(() => {
    const choices = { person: ['启用', '停用'], visit: outcomes, activity: [] }[props.kind]
    return ['', ...choices].map((value) => ({
      value,
      count: matches.value.filter((r) => !value || status(r) === value).length
    }))
  })
  const filtered = computed(() =>
    matches.value.filter((r) => !filter.value || status(r) === filter.value)
  )
  const summary = computed(() => {
    const items = filtered.value
    if (props.kind === 'activity')
      return `共 ${items.length} 场，覆盖 ${items.reduce((n, r) => n + (r.kind === 'activity' ? r.count : 0), 0).toLocaleString()} 人次`
    if (props.kind === 'person')
      return `重点关注 ${items.filter((r) => r.kind === 'person' && r.active && r.care === '重点关注').length} 人（启用中）`
    return `走访 ${new Set(items.map((r) => (r.kind === 'visit' ? r.personId : ''))).size} 人，共 ${items.length} 次`
  })
  const pageRows = computed(() =>
    filtered.value.slice((page.value - 1) * size.value, page.value * size.value)
  )
  watch([category, filter, query, size], () => (page.value = 1))
  watch(
    filtered,
    (items) =>
      (page.value = Math.min(page.value, Math.max(1, Math.ceil(items.length / size.value))))
  )
  function reset() {
    query.value = category.value = filter.value = ''
    page.value = 1
  }
  watch(
    () => store.resetCount,
    () => {
      drawer.value = undefined
      closePersonDetail()
      reset()
    }
  )
  watch(
    [() => route.query.person, () => props.kind],
    ([value, kind]) => {
      selectedPersonId.value =
        kind === 'person' && typeof value === 'string' && value ? value : undefined
    },
    { immediate: true }
  )
  watch(
    () => props.kind,
    () => {
      drawer.value = undefined
      reset()
    }
  )
  function open(row: Entry, mode: 'detail' | 'edit') {
    if (props.kind === 'person' && row.kind === 'person' && mode === 'detail') {
      selectedPersonId.value = row.id
      router.replace({ path: route.path, query: { person: row.id } })
      return
    }
    drawer.value = { row, mode }
  }
  function closePersonDetail(syncRoute = true) {
    selectedPersonId.value = undefined
    if (syncRoute && route.query.person) router.replace({ path: route.path })
  }
  function action(row: Entry) {
    return row.kind === 'person' ? (row.active ? '停用' : '启用') : '删除'
  }
  async function confirmAction(row: Entry) {
    const message =
      row.kind === 'person'
        ? row.active
          ? '停用后保留已有记录，新走访将无法选择该人员。'
          : '启用后可以再次关联该人员。'
        : '删除后无法撤销。'
    const yes = await ElMessageBox.confirm(
      message,
      `${action(row)}${labels[row.kind]}「${nameOf(row)}」？`,
      { type: 'warning', confirmButtonText: `确认${action(row)}`, cancelButtonText: '取消' }
    ).catch(() => false)
    if (!yes) return
    const ok = await store.runCommand('toggleOrDelete', { id: row.id })
    if (ok) ElMessage.success(`已${action(row)}`)
  }
</script>
<template>
  <PersonDetail
    v-if="kind === 'person' && selectedPersonId"
    :person-id="selectedPersonId"
    @back="closePersonDetail()"
    @edit="open($event, 'edit')"
    @visit="open($event, 'detail')"
  />
  <section v-else class="workspace">
    <div class="heading"
      ><h1>{{ title }}</h1
      ><ElButton
        type="primary"
        :icon="Plus"
        :disabled="store.failure"
        @click="open(draft(kind), 'edit')"
        >新增{{ labels[kind] }}</ElButton
      ></div
    >
    <ElAlert
      v-if="store.failure"
      title="无法读取共享业务数据。请检查网络连接，稍后会自动重试或可重新登录。"
      type="error"
      :closable="false"
    />
    <div v-else class="page-content ledger">
      <div class="filters">
        <ElInput
          v-model="query"
          :placeholder="placeholder[kind]"
          :aria-label="placeholder[kind]"
          clearable
          :prefix-icon="Search"
        />
        <ElSelect
          v-model="category"
          :placeholder="kind === 'person' ? '全部关注标签' : '全部业务维度'"
          :aria-label="kind === 'person' ? '关注标签' : '业务维度'"
          clearable
          ><ElOption v-for="c in categories" :key="c" :value="c" :label="c">
            <span v-if="kind === 'person'" class="tag-option">
              <i :style="{ background: categoryColors[c] }" />{{ c }}
            </span>
            <template v-else>{{ c }}</template>
          </ElOption>
        </ElSelect>
        <ElButton :icon="RefreshLeft" @click="reset">重置</ElButton>
      </div>
      <div class="overview">
        <div class="states" v-if="tabs.length > 1"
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
        empty-text="暂无符合条件的记录"
        :pagination="{ current: page, size, total: filtered.length }"
        :pagination-options="{
          layout: mobile ? 'prev, pager, next' : 'total, sizes, prev, pager, next',
          pageSizes: [10, 20, 50],
          align: mobile ? 'center' : 'right'
        }"
        @pagination:current-change="page = $event"
        @pagination:size-change="size = $event"
      >
        <ElTableColumn
          :label="{ person: '姓名 / 编号', activity: '活动名称', visit: '走访对象' }[kind]"
          :min-width="kind === 'activity' ? 180 : 102"
          show-overflow-tooltip
          ><template #default="{ row }"
            ><button class="item-title" @click="open(row, 'detail')">{{ nameOf(row) }}</button
            ><small v-if="kind === 'person'">{{ row.id }}</small></template
          ></ElTableColumn
        >
        <ElTableColumn v-if="kind !== 'person'" prop="category" label="业务维度" min-width="100" />
        <template v-if="kind === 'person'">
          <ElTableColumn label="关注标签" min-width="150">
            <template #default="{ row }">
              <div class="tag-list">
                <CategoryTag v-for="tag in row.tags" :key="tag" :tag="tag" />
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="sex" label="性别" width="70" /><ElTableColumn
            prop="age"
            label="年龄"
            width="70"
          /><ElTableColumn
            prop="place"
            label="户籍地"
            min-width="150"
            show-overflow-tooltip
          /><ElTableColumn prop="care" label="管控状态" min-width="100" />
        </template>
        <ElTableColumn
          v-if="kind === 'visit' || kind === 'activity'"
          prop="date"
          label="日期"
          min-width="125"
        />
        <template v-if="kind === 'activity'"
          ><ElTableColumn
            prop="place"
            label="地点"
            min-width="150"
            show-overflow-tooltip /><ElTableColumn prop="count" label="覆盖人次" width="105"
        /></template>
        <template v-if="kind === 'visit'"
          ><ElTableColumn
            prop="visitor"
            label="走访人"
            min-width="110"
            show-overflow-tooltip /><ElTableColumn prop="method" label="方式" min-width="110"
        /></template>
        <ElTableColumn
          v-else
          prop="unit"
          :label="kind === 'activity' ? '组织单位' : '责任单位'"
          min-width="118"
          show-overflow-tooltip
        />
        <ElTableColumn
          v-if="kind !== 'activity'"
          :label="kind === 'visit' ? '走访情况' : '档案状态'"
          min-width="106"
          ><template #default="{ row }"
            ><ElTag
              :type="
                ['启用', '情况正常'].includes(status(row))
                  ? 'success'
                  : status(row) === '停用'
                    ? 'info'
                    : 'warning'
              "
              effect="light"
              >{{ status(row) }}</ElTag
            ></template
          ></ElTableColumn
        >
        <ElTableColumn label="操作" :fixed="mobile ? false : 'right'" width="140" align="right"
          ><template #default="{ row }">
            <ElButton link type="primary" @click="open(row, 'detail')">详情</ElButton
            ><ElButton link type="primary" @click="open(row, 'edit')">编辑</ElButton>
            <ElButton
              link
              :type="action(row) === '启用' ? 'primary' : 'danger'"
              @click="confirmAction(row)"
              >{{ action(row) }}</ElButton
            >
          </template></ElTableColumn
        >
      </ArtTable>
    </div>
    <RecordDrawer v-if="drawer" v-bind="drawer" @close="drawer = undefined" @created="reset" />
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
  }
  h1 {
    font-weight: 600;
    font-size: 23px;
  }
  .ledger {
    border: 1px solid var(--default-border);
  }
  .filters .el-input {
    width: min(330px, 100%);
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
    gap: 24px;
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
  .tag-list {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }
  .tag-option {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .tag-option i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  small {
    display: block;
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 19px;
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
