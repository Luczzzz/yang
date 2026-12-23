<script setup>
import Corners from './Corners.vue'
import PanelHeading from './PanelHeading.vue'
import { computed, defineAsyncComponent } from 'vue'
import { resolveAnalytics } from '../data/analytics.js'
const LineChart = defineAsyncComponent(() => import('./LineChart.vue'))
const dim = defineModel({ type: String, required: true })
const data = computed(() => resolveAnalytics(dim.value))
const tagText = (chart) => ({ manual: '人工维护', mixed: '人工维护 · 部分演示', demo: '演示数据' }[chart.source])
const tagTitle = (chart) =>
  chart.source === 'manual'
    ? '趋势来自基础数据的人工维护值'
    : chart.source === 'mixed'
      ? '部分月份为人工维护，其余月份仍为演示数据，同比和环比可能混合两种来源'
      : '后台没有历史趋势快照，趋势为合成演示数据'
const iconOf = (chart) => (chart.title === '预警趋势' ? 'i-bell' : 'i-chart')
</script>

<template>
  <section class="side-area">
    <div class="side-body">
      <section class="business-column side-pane charts-pane on">
        <Corners />
        <div v-for="chart in [data.warn, data.case]" :key="chart.title" class="panel chart-panel">
          <PanelHeading
            :icon="iconOf(chart)"
            :title="chart.title"
            :tag="tagText(chart)"
            :tag-kind="chart.source"
            :tag-title="tagTitle(chart)"
          />
          <div class="chart-hd-row">
            <div class="chart-kpis">
              <span
                v-for="kpi in chart.kpis"
                :key="kpi.label"
                class="chart-kpi"
                :class="kpi.cls"
              >
                <i>{{ kpi.label }}</i><b>{{ kpi.text }}</b>{{ kpi.unit }}
              </span>
            </div>
          </div>
          <LineChart :chart="chart.chart" />
        </div>
      </section>
    </div>
  </section>
</template>
