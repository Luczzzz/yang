<script setup lang="ts">
  import type { Entry } from '@/business/model'
  import {
    alertTypes,
    categories,
    careStates,
    deadline,
    handleAlert,
    hours,
    labels,
    levels,
    localTime,
    methods,
    outcomes,
    save,
    status,
    units
  } from '@/business/model'
  import { useBusiness } from '@/business/store'
  const props = defineProps<{ row: Entry; mode: 'detail' | 'edit' | 'handle' }>()
  const emit = defineEmits(['close', 'created'])
  const store = useBusiness()
  const visible = ref(true)
  const mode = ref(props.mode)
  const form = ref<Entry>(JSON.parse(JSON.stringify(props.row)))
  const note = ref('')
  const unit = ref('unit' in props.row ? props.row.unit : '')
  const selected = computed(() =>
    store.people.filter((p) => p.active || ('personId' in props.row && props.row.personId === p.id))
  )
  const title = computed(() =>
    mode.value === 'handle'
      ? '预警处置'
      : mode.value === 'detail'
        ? `${labels[form.value.kind]}详情`
        : `${form.value.id ? '编辑' : '新增'}${labels[form.value.kind]}`
  )
  const fields = computed(() => {
    const r = props.row
    const basic = { 编号: r.id, 业务维度: r.category }
    const person = 'personId' in r ? store.byId.get(r.personId) : undefined
    const display = person
      ? `${person.name} · ${person.id}${person.active ? '' : '（已停用）'}`
      : '档案缺失'
    switch (r.kind) {
      case 'person':
        return {
          ...basic,
          姓名: r.name,
          性别: r.sex,
          年龄: `${r.age} 岁`,
          户籍地: r.place,
          管控状态: r.care,
          责任单位: r.unit,
          档案状态: status(r),
          关联预警: store.data.filter((v) => v.kind === 'alert' && v.personId === r.id).length,
          走访次数: store.data.filter((v) => v.kind === 'visit' && v.personId === r.id).length
        }
      case 'visit':
        return {
          ...basic,
          走访对象: display,
          日期: r.date,
          走访人: r.visitor,
          方式: r.method,
          走访情况: r.outcome,
          走访说明: r.note || '未填写'
        }
      case 'activity':
        return {
          ...basic,
          活动名称: r.name,
          日期: r.date,
          地点: r.place,
          覆盖人次: r.count,
          组织单位: r.unit
        }
      case 'alert':
        return {
          ...basic,
          预警类型: r.type,
          涉及对象: display,
          风险等级: r.level,
          触发时间: r.time,
          触发地点: r.place,
          责任单位: r.unit,
          处置状态: r.stage,
          处置截止: `${localTime(deadline(r))}（${hours(r.level)} 小时内）`
        }
    }
  })
  function submit(advance = false) {
    const row = form.value
    const ok = store.commit((db) => {
      if (mode.value === 'handle') handleAlert(db, row.id, unit.value, note.value, advance)
      else save(db, row)
    })
    if (!ok) return
    if (!row.id) emit('created')
    ElMessage.success('已保存')
    visible.value = false
  }
  function changeCategory() {
    const r = form.value
    if (r.kind === 'alert') r.type = alertTypes[r.category][0]
  }
</script>
<template>
  <ElDrawer
    v-model="visible"
    :title="title"
    size="min(100%, 520px)"
    append-to-body
    :close-on-click-modal="mode === 'detail'"
    @closed="emit('close')"
  >
    <div class="record">
      <ElForm v-if="mode === 'edit'" label-position="top" @submit.prevent="submit()">
        <p class="notice">仅限本地演示，请勿填写真实个人信息。</p>
        <ElFormItem label="业务维度" required
          ><ElSelect v-model="form.category" @change="changeCategory"
            ><ElOption v-for="c in categories" :key="c" :value="c" /></ElSelect
        ></ElFormItem>
        <ElFormItem
          v-if="'personId' in form"
          :label="form.kind === 'visit' ? '走访对象' : '涉及对象'"
          required
        >
          <ElSelect
            v-model="form.personId"
            filterable
            placeholder="按姓名或档案编号选择"
            no-data-text="请先新增或启用人员档案"
            ><ElOption
              v-for="p in selected"
              :key="p.id"
              :value="p.id"
              :label="`${p.name} · ${p.id}${p.active ? '' : '（已停用）'}`"
          /></ElSelect>
        </ElFormItem>
        <ElFormItem
          v-if="'name' in form"
          :label="form.kind === 'person' ? '姓名' : '活动名称'"
          required
          ><ElInput v-model.trim="form.name" :maxlength="form.kind === 'person' ? 20 : 60"
        /></ElFormItem>
        <ElFormItem v-if="'date' in form" label="日期" required
          ><ElDatePicker v-model="form.date" type="date" value-format="YYYY-MM-DD"
        /></ElFormItem>
        <template v-if="form.kind === 'person'">
          <ElFormItem label="性别" required
            ><ElRadioGroup v-model="form.sex"
              ><ElRadio value="女">女</ElRadio><ElRadio value="男">男</ElRadio></ElRadioGroup
            ></ElFormItem
          >
          <ElFormItem label="年龄" required
            ><ElInputNumber v-model="form.age" :min="0" :max="17" :precision="0"
          /></ElFormItem>
          <ElFormItem label="管控状态" required
            ><ElSelect v-model="form.care"
              ><ElOption v-for="c in careStates" :key="c" :value="c" /></ElSelect
          ></ElFormItem>
        </template>
        <template v-if="form.kind === 'alert'">
          <ElFormItem label="预警类型" required
            ><ElSelect v-model="form.type"
              ><ElOption v-for="c in alertTypes[form.category]" :key="c" :value="c" /></ElSelect
          ></ElFormItem>
          <ElFormItem label="风险等级" required
            ><ElRadioGroup v-model="form.level"
              ><ElRadio v-for="l in levels" :key="l" :value="l">{{ l }}</ElRadio></ElRadioGroup
            ></ElFormItem
          >
          <ElFormItem label="触发时间" required
            ><ElDatePicker
              v-model="form.time"
              type="datetime"
              format="YYYY-MM-DD HH:mm"
              value-format="YYYY-MM-DD HH:mm"
          /></ElFormItem>
        </template>
        <ElFormItem
          v-if="'place' in form"
          :label="form.kind === 'person' ? '户籍地' : form.kind === 'alert' ? '触发地点' : '地点'"
          required
          ><ElInput v-model.trim="form.place" maxlength="60"
        /></ElFormItem>
        <ElFormItem v-if="form.kind === 'activity'" label="覆盖人次" required
          ><ElInputNumber v-model="form.count" :min="1" :precision="0"
        /></ElFormItem>
        <ElFormItem
          v-if="'unit' in form"
          :label="form.kind === 'activity' ? '组织单位' : '责任单位'"
          required
          ><ElSelect
            v-model="form.unit"
            :disabled="form.kind === 'alert' && form.stage === '已办结'"
            ><ElOption v-for="u in units" :key="u" :value="u" /></ElSelect
        ></ElFormItem>
        <template v-if="form.kind === 'visit'">
          <ElFormItem label="走访人" required
            ><ElInput v-model.trim="form.visitor" maxlength="30"
          /></ElFormItem>
          <ElFormItem label="走访方式" required
            ><ElSelect v-model="form.method"
              ><ElOption v-for="m in methods" :key="m" :value="m" /></ElSelect
          ></ElFormItem>
          <ElFormItem label="走访情况" required
            ><ElSelect v-model="form.outcome"
              ><ElOption v-for="o in outcomes" :key="o" :value="o" /></ElSelect
          ></ElFormItem>
          <ElFormItem label="走访说明"
            ><ElInput
              v-model.trim="form.note"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
          /></ElFormItem>
        </template>
      </ElForm>
      <template v-else>
        <dl v-if="mode === 'detail'"
          ><template v-for="(v, k) in fields" :key="k"
            ><dt>{{ k }}</dt
            ><dd>{{ v }}</dd></template
          ><dt>更新时间</dt><dd>{{ row.updatedAt }}</dd></dl
        >
        <ElForm v-else-if="row.kind === 'alert'" label-position="top" @submit.prevent>
          <p class="notice"
            >{{ row.id }} · {{ row.type }} · {{ row.stage }}<br />{{
              store.byId.get(row.personId)?.name
            }}
            · {{ row.level }} · {{ row.place }}</p
          >
          <ElFormItem label="责任单位" required
            ><ElSelect v-model="unit"><ElOption v-for="u in units" :key="u" :value="u" /></ElSelect
          ></ElFormItem>
          <ElFormItem label="处置说明" required
            ><ElInput
              v-model="note"
              type="textarea"
              :rows="4"
              maxlength="500"
              show-word-limit
              placeholder="填写办理情况，仅限演示信息"
          /></ElFormItem>
        </ElForm>
        <template v-if="row.kind === 'alert'"
          ><h3>处置记录</h3
          ><ElTimeline
            ><ElTimelineItem
              v-for="(log, i) in row.logs"
              :key="i"
              :timestamp="log.at"
              placement="top"
              :type="i === row.logs.length - 1 ? 'primary' : 'info'"
              ><strong>{{ log.stage }} · {{ log.unit }}</strong
              ><p>{{ log.note }}</p></ElTimelineItem
            ></ElTimeline
          ></template
        >
      </template>
    </div>
    <template #footer>
      <ElButton @click="visible = false">{{ mode === 'detail' ? '关闭' : '取消' }}</ElButton>
      <ElButton v-if="mode === 'detail'" @click="mode = 'edit'">编辑</ElButton>
      <ElButton v-if="mode === 'edit'" type="primary" @click="submit()">保存</ElButton>
      <template v-if="row.kind === 'alert' && row.stage !== '已办结'">
        <ElButton v-if="mode === 'detail'" type="primary" @click="mode = 'handle'">处置</ElButton>
        <template v-if="mode === 'handle'"
          ><ElButton @click="submit()">仅记进展</ElButton
          ><ElButton type="primary" @click="submit(true)">{{
            row.stage === '待处置' ? '开始处置' : '确认办结'
          }}</ElButton></template
        >
      </template>
    </template>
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
  dl {
    display: grid;
    grid-template-columns: 90px 1fr;
    gap: 12px;
  }
  dt {
    color: var(--el-text-color-regular);
  }
  dd {
    white-space: pre-line;
  }
  h3 {
    font-weight: 600;
    font-size: 16px;
    border-top: 1px solid var(--el-border-color-lighter);
    padding-top: 18px;
    margin: 24px 0 16px;
  }
  .record :deep(.el-timeline) {
    padding-left: 4px;
  }
  .record :deep(.el-date-editor) {
    width: 100%;
  }
  .record :deep(.el-timeline-item__content p) {
    white-space: pre-line;
  }
</style>
