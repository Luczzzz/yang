<script setup lang="ts">
  import type { Entry } from '@/business/model'
  import {
    categories,
    careStates,
    labels,
    methods,
    outcomes,
    status,
    units
  } from '@/business/model'
  import { useBusiness } from '@/business/store'
  import { compressPhoto } from '@/business/photo'
  const props = defineProps<{ row: Entry; mode: 'detail' | 'edit' }>()
  const emit = defineEmits(['close', 'created'])
  const store = useBusiness()
  const visible = ref(true)
  const mode = ref(props.mode)
  const form = ref<Entry>(JSON.parse(JSON.stringify(props.row)))
  // 打开编辑时捕获基准 revision：轮询冻结且提交始终带旧 revision，他人改动只会 409，不会静默覆盖。
  const baseRevision = store.revision
  const editConflict = ref(false)
  const saving = ref(false)
  onMounted(() => store.beginEdit())
  onUnmounted(() => store.endEdit())
  const photoInput = ref<HTMLInputElement | null>(null)
  const photoBusy = ref(false)
  const selected = computed(() =>
    store.people.filter((p) => p.active || ('personId' in props.row && props.row.personId === p.id))
  )
  const title = computed(() =>
    mode.value === 'detail'
      ? `${labels[form.value.kind]}详情`
      : `${form.value.id ? '编辑' : '新增'}${labels[form.value.kind]}`
  )
  const fields = computed(() => {
    const r = props.row
    const basic = { 编号: r.id, ...('category' in r ? { 业务维度: r.category } : {}) }
    const person = 'personId' in r ? store.byId.get(r.personId) : undefined
    const display = person
      ? `${person.name} · ${person.id}${person.active ? '' : '（已停用）'}`
      : '档案缺失'
    switch (r.kind) {
      case 'person':
        return {
          编号: r.id,
          姓名: r.name,
          性别: r.sex,
          年龄: `${r.age} 岁`,
          关注标签: r.tags.join('、'),
          身份证号码: r.nationalId,
          户籍地: r.place,
          现居住地址: r.currentAddress || '未填写',
          在读学校: r.school || '未填写',
          班级: r.schoolClass || '未填写',
          班主任联系电话: r.teacherPhone || '未填写',
          监护人联系电话: r.guardianPhone || '未填写',
          管控状态: r.care,
          责任单位: r.unit,
          档案状态: status(r),
          ...(store.isPlatform
            ? { 关联预警: store.alerts.filter((alert) => alert.personId === r.id).length }
            : {}),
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
      default:
        return basic
    }
  })
  async function onPhotoChange(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    const target = form.value
    if (!file || target.kind !== 'person') return
    photoBusy.value = true
    try {
      target.photo = await compressPhoto(file)
      ElMessage.success('照片已处理，保存后生效')
    } catch (error) {
      ElMessage.error(error instanceof Error ? error.message : '照片处理失败')
    } finally {
      photoBusy.value = false
    }
  }
  async function submit() {
    if (saving.value || editConflict.value) return
    const row = form.value
    const isNew = !row.id
    saving.value = true
    const conflictsBefore = store.conflictCount
    try {
      const ok = await store.runCommand(
        'saveRecord',
        { input: JSON.parse(JSON.stringify(row)) },
        isNew ? {} : { baseRevision }
      )
      if (!ok) {
        if (!isNew && store.conflictCount > conflictsBefore) editConflict.value = true
        return
      }
      if (isNew) emit('created')
      ElMessage.success('已保存')
      visible.value = false
    } finally {
      saving.value = false
    }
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
        <p class="notice">仅限共享演示，请勿填写真实个人信息。</p>
        <ElAlert
          v-if="editConflict"
          title="该记录已被其他用户修改，已刷新为最新数据。请关闭后重新打开编辑，避免覆盖他人改动。"
          type="warning"
          :closable="false"
          class="conflict"
        />
        <ElFormItem v-if="form.kind !== 'person'" label="业务维度" required
          ><ElSelect v-model="form.category"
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
            no-data-text="请先新增或启用重点人员"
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
          <ElFormItem label="关注标签" required
            ><ElSelect v-model="form.tags" multiple placeholder="请选择一个或多个关注标签">
              <ElOption v-for="c in categories" :key="c" :value="c" />
            </ElSelect>
          </ElFormItem>
          <ElFormItem label="性别" required
            ><ElRadioGroup v-model="form.sex"
              ><ElRadio value="女">女</ElRadio><ElRadio value="男">男</ElRadio></ElRadioGroup
            ></ElFormItem
          >
          <ElFormItem label="年龄" required
            ><ElInputNumber v-model="form.age" :min="0" :max="17" :precision="0"
          /></ElFormItem>
          <ElFormItem label="照片">
            <div class="photo-edit">
              <div class="photo-preview">
                <img
                  v-if="form.photo"
                  :src="form.photo"
                  :alt="`${form.name || '重点人员'}的照片`"
                />
                <span v-else>{{ (form.name || '照').slice(0, 1) }}</span>
              </div>
              <div class="photo-actions">
                <input
                  ref="photoInput"
                  type="file"
                  accept="image/*"
                  hidden
                  @change="onPhotoChange"
                />
                <ElButton :loading="photoBusy" @click="photoInput?.click()">{{
                  form.photo ? '更换照片' : '选择照片'
                }}</ElButton>
                <ElButton v-if="form.photo" @click="form.photo = ''">移除照片</ElButton>
                <p>支持常见图片格式，不超过 8MB，将在浏览器压缩后上传共享服务。</p>
              </div>
            </div>
          </ElFormItem>
          <ElFormItem label="身份证号码" required
            ><ElInput v-model.trim="form.nationalId" maxlength="18" placeholder="请输入身份证号码"
          /></ElFormItem>
          <ElFormItem label="现居住地址"
            ><ElInput v-model.trim="form.currentAddress" maxlength="120" placeholder="选填"
          /></ElFormItem>
          <ElFormItem label="在读学校"
            ><ElInput v-model.trim="form.school" maxlength="60" placeholder="选填"
          /></ElFormItem>
          <ElFormItem label="班级"
            ><ElInput v-model.trim="form.schoolClass" maxlength="40" placeholder="选填"
          /></ElFormItem>
          <ElFormItem label="班主任联系电话"
            ><ElInput v-model.trim="form.teacherPhone" maxlength="20" placeholder="选填"
          /></ElFormItem>
          <ElFormItem label="监护人联系电话"
            ><ElInput v-model.trim="form.guardianPhone" maxlength="20" placeholder="选填"
          /></ElFormItem>
          <ElFormItem label="管控状态" required
            ><ElSelect v-model="form.care"
              ><ElOption v-for="c in careStates" :key="c" :value="c" /></ElSelect
          ></ElFormItem>
        </template>
        <ElFormItem
          v-if="'place' in form"
          :label="form.kind === 'person' ? '户籍地' : '地点'"
          required
          ><ElInput v-model.trim="form.place" maxlength="60"
        /></ElFormItem>
        <ElFormItem v-if="form.kind === 'activity'" label="覆盖人次" required
          ><ElInputNumber v-model="form.count" :min="1" :precision="0"
        /></ElFormItem>
        <ElFormItem v-if="'unit' in form" label="单位" required
          ><ElSelect v-model="form.unit"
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
      <dl v-else
        ><template v-for="(v, k) in fields" :key="k"
          ><dt>{{ k }}</dt
          ><dd>{{ v }}</dd></template
        ><dt>更新时间</dt><dd>{{ row.updatedAt }}</dd></dl
      >
    </div>
    <template #footer>
      <ElButton @click="visible = false">{{ mode === 'detail' ? '关闭' : '取消' }}</ElButton>
      <ElButton v-if="mode === 'detail'" @click="mode = 'edit'">编辑</ElButton>
      <ElButton
        v-if="mode === 'edit'"
        type="primary"
        :loading="saving"
        :disabled="editConflict"
        @click="submit()"
        >保存</ElButton
      >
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
  .notice,
  .conflict {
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
  .record :deep(.el-date-editor) {
    width: 100%;
  }
  .photo-edit {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    width: 100%;
  }
  .photo-preview {
    width: 88px;
    height: 106px;
    flex-shrink: 0;
    overflow: hidden;
    border-radius: 6px;
    display: grid;
    place-items: center;
    background: var(--el-fill-color-light);
    color: var(--el-color-primary);
    font-size: 28px;
    font-weight: 600;
  }
  .photo-preview img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .photo-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .photo-actions p {
    width: 100%;
    margin: 0;
    color: var(--el-text-color-regular);
    font-size: 12px;
    line-height: 1.6;
  }
</style>
