<script setup>
import { computed } from 'vue'
import Metric from './Metric.vue'
import { DIMS } from '../data/alerts.js'

const dim = defineModel({ type: String, required: true })
const scopes = [
  { key: 'all', name: '全局概览', icon: 'i-dots', color: '#5CD5FF' },
  { key: 'sex', name: DIMS.sex.n, ...DIMS.sex },
  { key: 'sui', name: DIMS.sui.n, ...DIMS.sui },
  { key: 'crime', name: DIMS.crime.n, ...DIMS.crime },
  { key: 'other', name: DIMS.other.n, ...DIMS.other },
]
const activeScope = computed(() => scopes.find((scope) => scope.key === dim.value) ?? scopes[0])
const metrics = {
  all: [
    { label: '全量人员', path: 'basic.totalWcn' },
    { label: '生活在本地', path: 'basic.local' },
    { label: '本地前科人员', path: 'basic.localCrime' },
    { label: '本地在校生', path: 'basic.localStudent' },
  ],
  sex: [
    { label: '关注人员', path: 'preventionSexual.total' },
    { label: '性侵受害人', path: 'preventionSexual.victim' },
    { label: '性侵行为人', path: 'preventionSexual.offender' },
    { label: '高风险恋爱', path: 'preventionSexual.highRiskLove' },
  ],
  sui: [
    { label: '关注人员', path: 'suicide.total' },
    { label: '教育局报送', path: 'suicide.education' },
    { label: '卫健数据分析', path: 'suicide.health' },
    { label: '高风险学生帮扶', path: 'suicide.support' },
  ],
  crime: [
    { label: '关注人员', path: 'crime.total' },
    { label: '前科人员', path: 'crime.previous' },
    { label: '闲散人员', path: 'crime.idle' },
    { label: '日常走访', path: 'crime.visits' },
  ],
  other: [
    { label: '本地入所', path: 'other.localIn' },
    { label: '底库入所', path: 'other.baseIn' },
    { label: '流入预警', path: 'other.warn.0.w' },
    { label: '本区预警', path: 'other.warn.2.w' },
  ],
}
const visibleMetrics = computed(() => metrics[dim.value] ?? metrics.all)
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
      <div class="scope-metrics">
        <div v-for="item in visibleMetrics" :key="item.path" class="scope-metric">
          <span class="scope-label">{{ item.label }}</span>
          <Metric as="span" class="scope-value" :path="item.path" />
        </div>
      </div>
    </div>
  </section>
</template>
