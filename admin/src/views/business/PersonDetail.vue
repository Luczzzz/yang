<script setup lang="ts">
  import { ArrowLeft, Edit } from '@element-plus/icons-vue'
  import { useRouter } from 'vue-router'
  import { useBusiness } from '@/business/store'
  import type { Person, Visit } from '@/business/model'
  import {
    responsesForPerson,
    roundName as questionnaireRoundName,
    versionLabel as questionnaireVersionLabel
  } from '@/business/questionnaire'
  import CategoryTag from './CategoryTag.vue'
  import ResponseDrawer from '../questionnaire/ResponseDrawer.vue'

  const props = defineProps<{ personId: string }>()
  const emit = defineEmits<{ back: []; edit: [person: Person]; visit: [visit: Visit] }>()

  const store = useBusiness()
  const router = useRouter()
  const person = computed(() => store.byId.get(props.personId))

  const visits = computed(() =>
    store.data
      .filter((row): row is Visit => row.kind === 'visit' && row.personId === props.personId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))
  )
  const alerts = computed(() =>
    store.alerts
      .filter((alert) => alert.personId === props.personId)
      .sort((a, b) => b.time.localeCompare(a.time))
  )
  const tasks = computed(() => {
    const ids = new Set(alerts.value.map((alert) => alert.id))
    return store.tasks
      .filter((task) => Boolean(task.alertId && ids.has(task.alertId)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  })

  const responses = computed(() => responsesForPerson(store.questionnaires, props.personId))
  const responseId = ref('')

  const info = computed(() => {
    const p = person.value
    if (!p) return []
    return [
      { label: '档案编号', value: p.id },
      { label: '性别', value: p.sex },
      { label: '年龄', value: `${p.age} 岁` },
      { label: '身份证号码', value: p.nationalId || '未填写' },
      { label: '户籍地', value: p.place },
      { label: '现居住地址', value: p.currentAddress || '未填写' },
      { label: '在读学校', value: p.school || '未填写' },
      { label: '班级', value: p.schoolClass || '未填写' },
      { label: '班主任联系电话', value: p.teacherPhone || '未填写' },
      { label: '监护人联系电话', value: p.guardianPhone || '未填写' },
      { label: '责任单位', value: p.unit },
      { label: '管控状态', value: p.care }
    ]
  })

  function alertStatus(alert: (typeof store.alerts)[number]) {
    if (alert.mergedIntoAlertId) return '已合并'
    if (alert.identityStatus !== '待评估') return alert.identityStatus
    if (alert.evaluations.length === 0) return '待评估'
    if (alert.needsReevaluation) return '待重新评估'
    return alert.latestEvaluation?.outcome ?? '待评估'
  }

  function alertTagType(status: string) {
    if (status === '形成任务') return 'success'
    if (status === '无需形成任务') return 'info'
    if (status === '身份无法确认' || status === '待核实') return 'danger'
    return 'warning'
  }

  function taskTagType(status: string) {
    if (status === '已办结') return 'success'
    if (status === '已撤销') return 'info'
    if (status === '待审核') return 'warning'
    return 'primary'
  }

  function openAlert(id: string) {
    router.push({ path: '/alerts', query: { alert: id } })
  }

  function openTask(id: string) {
    router.push({ path: '/tasks', query: { task: id } })
  }
</script>
<template>
  <section v-if="person" class="workspace">
    <div class="detail-head">
      <div class="head-main">
        <ElButton :icon="ArrowLeft" @click="emit('back')">返回重点人员</ElButton>
        <div>
          <h1>{{ person.name }}</h1>
          <p class="sub">{{ person.id }} · {{ person.unit }}</p>
        </div>
      </div>
      <ElButton type="primary" :icon="Edit" @click="emit('edit', person)">编辑重点人员</ElButton>
    </div>

    <ElAlert
      v-if="!person.active"
      title="该重点人员档案已停用，历史记录仍保留，但不能关联新的走访或预警。"
      type="warning"
      :closable="false"
    />

    <div class="profile-card">
      <div class="photo-panel">
        <div class="photo">
          <img v-if="person.photo" :src="person.photo" :alt="`${person.name}的照片`" />
          <span v-else>{{ person.name.slice(0, 1) }}</span>
        </div>
        <div class="photo-state">
          <ElTag :type="person.active ? 'success' : 'info'" effect="light">{{
            person.active ? '档案启用' : '档案停用'
          }}</ElTag>
          <ElTag type="warning" effect="light">{{ person.care }}</ElTag>
        </div>
      </div>
      <div class="profile-info">
        <h2>基本信息</h2>
        <div class="tag-row">
          <span class="tag-label">关注标签</span>
          <CategoryTag v-for="tag in person.tags" :key="tag" :tag="tag" />
        </div>
        <dl class="info-grid">
          <template v-for="item in info" :key="item.label">
            <dt>{{ item.label }}</dt>
            <dd>{{ item.value }}</dd>
          </template>
        </dl>
      </div>
    </div>

    <section class="record-card">
      <div class="section-head">
        <h2>对应走访记录</h2>
        <span>共 {{ visits.length }} 次</span>
      </div>
      <ElTable :data="visits" row-key="id" empty-text="暂无对应走访记录" :show-table-header="true">
        <ElTableColumn prop="date" label="日期" width="120" />
        <ElTableColumn prop="visitor" label="走访人" min-width="120" />
        <ElTableColumn prop="method" label="方式" width="100" />
        <ElTableColumn label="走访情况" width="110">
          <template #default="{ row }">
            <ElTag
              :type="
                row.outcome === '情况正常'
                  ? 'success'
                  : row.outcome === '存在异常'
                    ? 'warning'
                    : 'danger'
              "
              effect="light"
              >{{ row.outcome }}</ElTag
            >
          </template>
        </ElTableColumn>
        <ElTableColumn prop="note" label="走访说明" min-width="220" show-overflow-tooltip />
        <ElTableColumn label="操作" width="80" align="right">
          <template #default="{ row }">
            <ElButton link type="primary" @click="emit('visit', row)">查看</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </section>

    <section class="record-card">
      <div class="section-head">
        <h2>涉及预警情况</h2>
        <span>共 {{ alerts.length }} 条</span>
      </div>
      <ElTable :data="alerts" row-key="id" empty-text="暂无涉及预警">
        <ElTableColumn prop="id" label="预警编号" width="120" />
        <ElTableColumn prop="category" label="业务维度" width="110" />
        <ElTableColumn prop="level" label="风险等级" width="100" />
        <ElTableColumn prop="time" label="触发时间" width="160" />
        <ElTableColumn prop="place" label="地点" min-width="160" show-overflow-tooltip />
        <ElTableColumn label="状态" width="130">
          <template #default="{ row }">
            <ElTag :type="alertTagType(alertStatus(row))" effect="light">{{
              alertStatus(row)
            }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="80" align="right">
          <template #default="{ row }">
            <ElButton link type="primary" @click="openAlert(row.id)">查看</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </section>

    <section class="record-card">
      <div class="section-head">
        <h2>涉及任务情况</h2>
        <span>共 {{ tasks.length }} 项</span>
      </div>
      <ElTable :data="tasks" row-key="id" empty-text="暂无涉及任务">
        <ElTableColumn prop="id" label="任务编号" width="120" />
        <ElTableColumn prop="title" label="任务标题" min-width="200" show-overflow-tooltip />
        <ElTableColumn prop="unit" label="分管单位" min-width="120" />
        <ElTableColumn label="责任人" min-width="110">
          <template #default="{ row }">{{ row.assigneeName || '待指派' }}</template>
        </ElTableColumn>
        <ElTableColumn prop="dueDate" label="截止时间" width="160" />
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElTag :type="taskTagType(row.state)" effect="light">{{ row.state }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="80" align="right">
          <template #default="{ row }">
            <ElButton link type="primary" @click="openTask(row.id)">查看</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </section>
    <section class="record-card">
      <div class="section-head">
        <h2>问卷作答记录</h2>
        <span>共 {{ responses.length }} 份</span>
      </div>
      <ElTable :data="responses" row-key="id" empty-text="暂无问卷作答记录">
        <ElTableColumn label="所属轮次" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">{{ questionnaireRoundName(store.questionnaires, row.roundId) }}</template>
        </ElTableColumn>
        <ElTableColumn label="问卷版本" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">{{ questionnaireVersionLabel(store.questionnaires, row.versionId) }}</template>
        </ElTableColumn>
        <ElTableColumn prop="filledAt" label="填写时间" width="150" />
        <ElTableColumn label="状态" width="90">
          <template #default="{ row }">
            <ElTag :type="row.voided ? 'info' : 'success'" effect="light">{{
              row.voided ? '已作废' : '有效'
            }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="80" align="right">
          <template #default="{ row }">
            <ElButton link type="primary" @click="responseId = row.id">查看</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </section>
    <p class="updated">档案更新时间：{{ person.updatedAt }}</p>
    <ResponseDrawer v-if="responseId" :response-id="responseId" @close="responseId = ''" />
  </section>
  <section v-else class="workspace">
    <ElButton :icon="ArrowLeft" @click="emit('back')">返回重点人员</ElButton>
    <ElAlert
      title="未找到该重点人员档案"
      type="warning"
      :closable="false"
      style="margin-top: 18px"
    />
  </section>
</template>
<style scoped>
  .workspace {
    padding: 22px 0 28px;
    color: var(--el-text-color-primary);
    font-variant-numeric: tabular-nums;
  }
  .detail-head,
  .head-main,
  .section-head {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .detail-head,
  .section-head {
    justify-content: space-between;
  }
  .detail-head {
    margin-bottom: 18px;
    flex-wrap: wrap;
  }
  h1 {
    margin: 0;
    font-size: 23px;
    font-weight: 600;
  }
  h2 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
  }
  .sub,
  .updated {
    margin: 4px 0 0;
    color: var(--el-text-color-regular);
    font-size: 13px;
  }
  .profile-card,
  .record-card {
    border: 1px solid var(--default-border);
    border-radius: 6px;
    margin-top: 16px;
    background: var(--el-bg-color);
  }
  .profile-card {
    display: grid;
    grid-template-columns: 230px 1fr;
    gap: 28px;
    padding: 24px;
  }
  .photo-panel {
    text-align: center;
  }
  .photo {
    width: 170px;
    height: 204px;
    margin: 0 auto 14px;
    border-radius: 8px;
    overflow: hidden;
    display: grid;
    place-items: center;
    background: var(--el-fill-color-light);
    color: var(--el-color-primary);
    font-size: 56px;
    font-weight: 600;
  }
  .photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .photo-state,
  .tag-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .photo-state {
    justify-content: center;
  }
  .profile-info {
    min-width: 0;
  }
  .tag-row {
    margin: 14px 0 18px;
  }
  .tag-label {
    color: var(--el-text-color-regular);
    font-size: 13px;
    margin-right: 4px;
  }
  .info-grid {
    display: grid;
    grid-template-columns: 112px minmax(0, 1fr) 132px minmax(0, 1fr);
    gap: 0 18px;
    margin: 0;
  }
  .info-grid div,
  .info-grid dt,
  .info-grid dd {
    margin: 0;
  }
  .info-grid dt {
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 20px;
  }
  .info-grid dd {
    margin-bottom: 10px;
    line-height: 24px;
    overflow-wrap: anywhere;
  }
  .record-card {
    padding: 20px 22px 16px;
  }
  .section-head {
    margin-bottom: 14px;
  }
  .section-head span {
    color: var(--el-text-color-regular);
    font-size: 13px;
  }
  .updated {
    text-align: right;
  }
  @media (max-width: 720px) {
    .workspace {
      padding-top: 15px;
    }
    .profile-card {
      grid-template-columns: 1fr;
      padding: 18px;
    }
    .info-grid {
      grid-template-columns: 104px minmax(0, 1fr);
      gap: 0 12px;
    }
    .record-card {
      padding: 16px 12px 12px;
    }
    h1 {
      font-size: 20px;
    }
  }
</style>
