<script setup>
import { computed } from 'vue'
import Metric from './Metric.vue'
import { DIMS } from '../data/alerts.js'
import { metricSource } from '../data/liveMetrics.js'

const dim = defineModel({ type: String, required: true })
const scopes = [
  { key: 'all', name: '全局概览', icon: 'i-dots', color: '#5CD5FF' },
  { key: 'sex', name: DIMS.sex.n, ...DIMS.sex },
  { key: 'sui', name: DIMS.sui.n, ...DIMS.sui },
  { key: 'crime', name: DIMS.crime.n, ...DIMS.crime },
  { key: 'other', name: DIMS.other.n, ...DIMS.other },
]
const activeScope = computed(() => scopes.find((scope) => scope.key === dim.value) ?? scopes[0])

const pair = (prefix, label, w, d) => ({
  label,
  pairs: [
    { label: '预警', path: `${prefix}.${w}` },
    { label: '处置', path: `${prefix}.${d}` },
  ],
})

const groupsByDim = {
  all: [
    {
      no: '1',
      title: '基础情况',
      items: [
        { label: '全量人员', path: 'basic.totalWcn' },
        { label: '生活在本地', path: 'basic.local' },
        { label: '本地前科人员', path: 'basic.localCrime' },
        { label: '本地在校生', path: 'basic.localStudent' },
      ],
    },
    {
      no: '2',
      title: '风险专题',
      items: [
        { label: '防性侵', path: 'preventionSexual.total' },
        { label: '防自杀', path: 'suicide.total' },
        { label: '防犯罪', path: 'crime.total' },
      ],
    },
  ],
  sex: [
    {
      no: '1',
      title: '基础情况',
      items: [
        { label: '关注人员', path: 'preventionSexual.total' },
        { label: '性侵受害人', path: 'preventionSexual.victim' },
        { label: '性侵行为人', path: 'preventionSexual.offender' },
        { label: '高风险恋爱', path: 'preventionSexual.highRiskLove' },
        { label: '其他', path: 'preventionSexual.other' },
      ],
    },
    {
      no: '2',
      title: '识侵防侵宣教',
      items: [
        { label: '总人次', path: 'preventionSexual.eduTotal' },
        { label: '女学生宣教', path: 'preventionSexual.eduFemale' },
        { label: '男学生宣教', path: 'preventionSexual.eduMale' },
      ],
    },
    {
      no: '3',
      title: '预警情况',
      items: [
        pair('preventionSexual.warn.0', '旅馆混住登记', 'w', 'd'),
        pair('preventionSexual.warn.1', '频繁出入娱乐场所', 'w', 'd'),
        pair('preventionSexual.warn.2', '深夜前科同行', 'w', 'd'),
      ],
    },
    {
      no: '4',
      title: '管控重点人员',
      items: [
        { label: '约谈异常交往', path: 'preventionSexual.keyTalk' },
        { label: '预警线索处置', path: 'preventionSexual.keyClue' },
      ],
    },
  ],
  crime: [
    {
      no: '1',
      title: '基础情况',
      items: [
        { label: '关注人员', path: 'crime.total' },
        { label: '前科人员', path: 'crime.previous' },
        { label: '盗窃', path: 'crime.theft' },
        { label: '打架', path: 'crime.fight' },
        { label: '吸毒', path: 'crime.drugs' },
        { label: '卖淫嫖娼', path: 'crime.prostitution' },
        { label: '闲散人员', path: 'crime.idle' },
        { label: '失学辍学', path: 'crime.dropout' },
      ],
    },
    {
      no: '2',
      title: '警示教育帮扶',
      items: [
        { label: '观护帮教', path: 'crime.help.care' },
        { label: '控辍保学', path: 'crime.help.back' },
        { label: '回访帮扶', path: 'crime.help.revisit' },
        { label: '专门学校', path: 'crime.help.school' },
      ],
    },
    {
      no: '3',
      title: '预警管控情况',
      items: [
        pair('crime.warn.0', '异常聚集', 'w', 'd'),
        pair('crime.warn.1', '频繁出入娱乐场所', 'w', 'd'),
        pair('crime.warn.2', '深夜前科同行', 'w', 'd'),
      ],
    },
    {
      no: '4',
      title: '常态管控措施',
      items: [{ label: '日常走访', path: 'crime.visits' }],
    },
  ],
  sui: [
    {
      no: '1',
      title: '基础情况',
      items: [
        { label: '关注人员', path: 'suicide.total' },
        { label: '教育局报送', path: 'suicide.education' },
        { label: '卫健数据分析', path: 'suicide.health' },
        { label: '涉W自杀警情', path: 'suicide.police' },
        { label: '其他渠道排摸', path: 'suicide.other' },
      ],
    },
    {
      no: '2',
      title: '疏导帮扶情况',
      items: [
        { label: '心育活动次数', path: 'suicide.activities' },
        { label: '心育活动人次', path: 'suicide.participants' },
        { label: '高风险学生帮扶', path: 'suicide.support' },
      ],
    },
    {
      no: '3',
      title: '预警管控情况',
      items: [
        pair('suicide.warnVisit', '异常就诊预警', 'w', 'd'),
        { label: '排摸联动处置', path: 'suicide.jointDisp' },
      ],
    },
    {
      no: '4',
      title: '常态管控措施',
      items: [{ label: '日常走访', path: 'suicide.visits' }],
    },
  ],
  other: [
    {
      no: '1',
      title: '入所监测',
      items: [
        { label: '本地入所', path: 'other.localIn' },
        { label: '底库入所', path: 'other.baseIn' },
      ],
    },
    {
      no: '2',
      title: '预警管控情况',
      items: [
        pair('other.warn.0', '流入预警', 'w', 'd'),
        pair('other.warn.1', '出圈预警', 'w', 'd'),
        pair('other.warn.2', '本区预警', 'w', 'd'),
      ],
    },
  ],
}
/* 给每个分组与指标标注数据来源：shared（共享 API）或 demo（静态演示数据） */
const groups = computed(() =>
  (groupsByDim[dim.value] ?? groupsByDim.all).map((group) => {
    const items = group.items.map((item) => ({
      ...item,
      /* 预警/处置对数在后台没有对应口径，一律按演示数据展示 */
      source: item.pairs ? 'demo' : metricSource(item.path),
    }))
    const sharedItems = items.filter((item) => item.source === 'shared')
    return {
      ...group,
      items,
      sharedCount: sharedItems.length,
      demoCount: items.length - sharedItems.length,
      source: sharedItems.length === 0 ? 'demo' : sharedItems.length === items.length ? 'shared' : 'mixed',
    }
  }),
)
const sourceLabel = (group) =>
  group.source === 'shared'
    ? '共享数据'
    : group.source === 'mixed'
      ? `共享 ${group.sharedCount} · 演示 ${group.demoCount}`
      : '演示数据'
const sourceTitle = (group) =>
  group.source === 'shared'
    ? '该组指标来自共享演示环境的后台实体统计'
    : group.source === 'mixed'
      ? `共享数据：${group.items
          .filter((item) => item.source === 'shared')
          .map((item) => item.label)
          .join('、')}；演示数据：${group.items
          .filter((item) => item.source === 'demo')
          .map((item) => item.label)
          .join('、')}`
      : '该组指标为合成演示数据，后台没有对应实体或口径'
const chipClass = (group, item) =>
  group.source === 'mixed' ? { pair: item.pairs, shared: item.source === 'shared', demo: item.source === 'demo' } : { pair: item.pairs }
const chipTitle = (group, item) =>
  group.source !== 'mixed'
    ? undefined
    : item.source === 'shared'
      ? '共享数据：来自后台实体统计'
      : '演示数据：后台没有对应实体或口径'
const colsFor = (group) => {
  if (group.items.some((item) => item.pairs)) return 1
  const n = group.items.length
  if (n <= 3) return n
  if (n === 4) return 2
  if (n <= 6) return 3
  return 4
}
</script>

<template>
  <section class="basic" aria-label="专题概览">
    <nav class="scope-tabs" aria-label="风险专题">
      <button
        v-for="scope in scopes"
        :key="scope.key"
        class="scope-tab"
        :class="{ on: dim === scope.key }"
        :style="{ '--scope-color': scope.color }"
        type="button"
        :aria-pressed="dim === scope.key"
        @click="dim = scope.key"
      >
        <svg class="ic"><use :href="`#${scope.icon}`" /></svg>
        <span>{{ scope.name }}</span>
      </button>
    </nav>

    <div class="basic-panel">
      <div class="scope-heading">
        <span class="scope-mark" :style="{ backgroundColor: activeScope.color, color: activeScope.color }"></span>
        <span>{{ activeScope.name }}</span>
        <span class="scope-caption">关键指标</span>
      </div>
      <div class="kpi-groups" :style="{ gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` }">
        <div v-for="group in groups" :key="group.title" class="kpi-group">
          <div class="kpi-group-h">
            <i v-if="group.no" class="no">{{ group.no }}.</i><span>{{ group.title }}</span>
            <span class="data-tag" :class="group.source" :title="sourceTitle(group)">{{ sourceLabel(group) }}</span>
          </div>
          <div class="kpi-items" :style="{ gridTemplateColumns: `repeat(${colsFor(group)}, minmax(0, 1fr))` }">
            <div
              v-for="item in group.items"
              :key="item.label"
              class="kpi-chip"
              :class="chipClass(group, item)"
              :title="chipTitle(group, item)"
            >
              <span class="lb">{{ item.label }}</span>
              <span v-if="item.pairs" class="pv">
                <span v-for="p in item.pairs" :key="p.path" class="pvi">
                  <i>{{ p.label }}</i><Metric class="v" :path="p.path" />
                </span>
              </span>
              <Metric v-else class="v" :path="item.path" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
