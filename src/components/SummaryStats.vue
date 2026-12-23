<script setup>
import { computed } from 'vue'
import Metric from './Metric.vue'
import { DIMS } from '../data/alerts.js'
import {
  metricSource,
  summarizeSources,
  summarizeSourceItems,
  SOURCE_LABELS,
} from '../data/liveMetrics.js'

const dim = defineModel({ type: String, required: true })
const scopes = [
  { key: 'all', name: '基本情况', icon: 'i-dots', color: '#5CD5FF' },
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
      title: '基本情况',
      items: [
        {
          label: '在校生',
          path: 'basic.student',
          notes: [
            { label: '失学辍学', path: 'basic.dropout' },
            { label: '已劝返', path: 'basic.returned' },
          ],
        },
        { label: '非在校生', path: 'basic.nonStudent' },
        { label: '本地前科人员', path: 'basic.localCrime' },
        { label: '严重不良未成年人', path: 'basic.serious' },
        { label: '观护生', path: 'basic.care', notes: [{ label: '累计', path: 'basic.careTotal' }] },
        {
          label: '专门学校学生',
          path: 'basic.specialSchool',
          notes: [{ label: '累计', path: 'basic.specialSchoolTotal' }],
        },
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
      title: '识侵防侵宣教',
      items: [
        { label: '总人次', path: 'preventionSexual.eduTotal' },
        { label: '女学生宣教', path: 'preventionSexual.eduFemale' },
        { label: '男学生宣教', path: 'preventionSexual.eduMale' },
      ],
    },
    {
      no: '2',
      title: '预警情况',
      items: [
        pair('preventionSexual.warn.0', '旅馆混住登记', 'w', 'd'),
        pair('preventionSexual.warn.1', '频繁出入娱乐场所', 'w', 'd'),
        pair('preventionSexual.warn.2', '深夜前科同行', 'w', 'd'),
      ],
    },
    {
      no: '3',
      title: '管控重点人员',
      cols: 2,
      items: [
        { label: '约谈异常交往', path: 'preventionSexual.keyTalk' },
        { label: '预警线索处置', path: 'preventionSexual.keyClue' },
        { label: '约谈可疑校外人员数', path: 'preventionSexual.suspectTalk' },
      ],
    },
    {
      no: '4',
      title: '协同处置情况',
      items: [
        { label: '月内数量', path: 'preventionSexual.joint.month' },
        { label: '累计数量', path: 'preventionSexual.joint.total' },
      ],
    },
  ],
  crime: [
    {
      no: '1',
      title: '基础情况',
      items: [
        { label: '失学辍学', path: 'crime.dropout' },
        { label: '初中毕业闲散', path: 'crime.idle' },
        { label: '前科人员', path: 'crime.previous' },
      ],
    },
    {
      no: '2',
      title: '管控干预情况',
      items: [
        pair('crime.warn.0', '异常聚集', 'w', 'd'),
        pair('crime.warn.1', '频繁出入娱乐场所', 'w', 'd'),
        pair('crime.warn.2', '深夜前科同行', 'w', 'd'),
        {
          label: '联动管控校外闲散人员',
          pairs: [
            { label: '第一次', path: 'crime.link.first' },
            { label: '第二次', path: 'crime.link.second' },
            { label: '第三次', path: 'crime.link.third' },
          ],
        },
      ],
    },
    {
      no: '3',
      title: '矫治帮扶情况',
      items: [
        { label: '观护帮教', path: 'crime.help.care' },
        { label: '控辍保学', path: 'crime.help.back' },
        { label: '回访帮扶', path: 'crime.help.revisit' },
        { label: '专门学校', path: 'crime.help.school' },
      ],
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
        { label: '日常走访', path: 'suicide.visits' },
      ],
    },
    {
      no: '4',
      title: '协同处置情况',
      items: [
        { label: '月内数量', path: 'suicide.joint.month' },
        { label: '累计数量', path: 'suicide.joint.total' },
      ],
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
/* 给每个分组与指标标注数据来源：自动业务（共享）/ 人工维护 / 静态演示 */
const SOURCE_ITEM_TITLE = {
  shared: '共享数据：来自后台实体统计',
  manual: '人工维护：来自基础数据维护值，暂无明细',
  demo: '演示数据：后台没有对应实体或口径',
}
const SOURCE_GROUP_TITLE = {
  shared: '该组指标来自共享演示环境的后台实体统计',
  manual: '该组指标来自基础数据的人工维护值，暂无明细',
  demo: '该组指标为合成演示数据，后台没有对应实体或口径',
}
const groups = computed(() =>
  (groupsByDim[dim.value] ?? groupsByDim.all).map((group) => {
    const items = group.items.map((item) => {
      const paths = item.pairs
        ? item.pairs.map((p) => p.path)
        : [item.path, ...(item.notes?.map((note) => note.path) ?? [])]
      const sources = paths.map((path) => metricSource(path))
      const summary = summarizeSources(sources)
      const pairSources = item.pairs
        ? item.pairs.map((p, i) => ({ ...p, source: sources[i] }))
        : null
      return { ...item, source: summary.source, sources, summary, pairSources }
    })
    const summary = summarizeSourceItems(items.map((item) => item.source))
    return { ...group, items, summary, source: summary.source }
  }),
)
const sourceLabel = (group) => group.summary.label
const sourceTitle = (group) => {
  if (group.source !== 'mixed') return SOURCE_GROUP_TITLE[group.source]
  const parts = ['shared', 'manual', 'demo']
    .map((source) => {
      const labels = group.items.filter((item) => item.source === source).map((item) => item.label)
      return labels.length ? `${SOURCE_LABELS[source]}：${labels.join('、')}` : ''
    })
    .filter(Boolean)
  const mixed = group.items
    .filter((item) => item.source === 'mixed')
    .map((item) =>
      item.pairSources
        ? `${item.label}（${item.pairSources
            .map((part) => `${part.label}：${SOURCE_LABELS[part.source]}`)
            .join('、')}）`
        : item.label,
    )
  if (mixed.length) parts.push(`来源混合：${mixed.join('、')}`)
  return parts.join('；')
}
const chipClass = (group, item) => {
  if (item.source === 'mixed') return { pair: item.pairs, mixed: true }
  if (group.source === 'mixed')
    return {
      pair: item.pairs,
      shared: item.source === 'shared',
      manual: item.source === 'manual',
      demo: item.source === 'demo',
    }
  return { pair: item.pairs }
}
const chipTitle = (group, item) => {
  if (item.pairSources) {
    const first = item.pairSources[0]?.source
    if (item.pairSources.some((part) => part.source !== first)) {
      return item.pairSources
        .map((part) => `${part.label}：${SOURCE_LABELS[part.source]}`)
        .join('；')
    }
  }
  if (group.source !== 'mixed') return undefined
  return SOURCE_ITEM_TITLE[item.source] ?? '同一单元格内两项数值的数据来源不同'
}
const colsFor = (group) => {
  if (group.cols) return group.cols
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
          <div
            class="kpi-items"
            :class="{
              dense:
                (group.items.some((item) => item.pairs) && group.items.length > 3) ||
                group.items.some((item) => item.notes),
            }"
            :style="{ gridTemplateColumns: `repeat(${colsFor(group)}, minmax(0, 1fr))` }"
          >
            <div
              v-for="item in group.items"
              :key="item.label"
              class="kpi-chip"
              :class="[
                chipClass(group, item),
                {
                  'has-notes': item.notes,
                  row: !item.pairs && group.items.some((other) => other.pairs),
                },
              ]"
              :title="chipTitle(group, item)"
            >
              <span class="lb">{{ item.label }}</span>
              <span v-if="item.pairs" class="pv">
                <span v-for="p in item.pairs" :key="p.path" class="pvi">
                  <i>{{ p.label }}</i><Metric class="v" :path="p.path" />
                </span>
              </span>
              <template v-else>
                <Metric class="v" :path="item.path" />
                <span v-if="item.notes" class="kpi-notes">
                  <span v-for="note in item.notes" :key="note.path" class="kpi-note">
                    <i>{{ note.label }}</i><Metric :path="note.path" />
                  </span>
                </span>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
