<script setup>
import Corners from './Corners.vue'
import PanelHeading from './PanelHeading.vue'
import { computed, defineAsyncComponent } from 'vue'
import { months, resolveAnalytics } from '../data/analytics.js'
const LineChart = defineAsyncComponent(() => import('./LineChart.vue'))
const dim = defineModel({ type: String, required: true })
const data = computed(() => resolveAnalytics(dim.value))
const tagText = (chart) => ({ manual: '人工维护', mixed: '人工维护 · 部分演示', demo: '演示数据' }[chart.source])
const growthTagTitle = computed(() =>
  data.value.growth.source === 'manual'
    ? '增长趋势与同比/环比来自基础数据的人工维护值'
    : data.value.growth.source === 'mixed'
      ? '部分月份为人工维护，其余月份仍为演示数据，同比和环比可能混合两种来源'
      : '后台没有人员历史快照，增长趋势与同比/环比为合成演示数据',
)
const warnTagTitle = computed(() =>
  data.value.warn.source === 'manual'
    ? '预警与处置趋势来自基础数据的人工维护值'
    : data.value.warn.source === 'mixed'
      ? '部分月份为人工维护，其余月份仍为演示数据，同比和环比可能混合两种来源'
      : '后台没有历史月度快照，预警与处置趋势为合成演示数据',
)

const pct = (cur, prev) => (prev ? (cur - prev) / prev : 0)
const pctText = (v) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`
const trendClass = (v) => ({ up: v > 0, down: v < 0, flat: v === 0 })

const growthStats = computed(() => {
  const g = data.value.growth
  const latest = g.current.at(-1)
  return {
    latest,
    yoy: pct(latest, g.previous.at(-1)),
    mom: pct(latest, g.current.at(-2)),
  }
})
const warnStats = computed(() => {
  const w = data.value.warn
  const latest = w.warn.at(-1)
  return {
    latest,
    handled: w.handled.at(-1),
    yoy: pct(latest, w.previous.at(-1)),
    mom: pct(latest, w.warn.at(-2)),
  }
})

const growthChart = computed(() => {
  const g = data.value.growth
  return {
    categories: months,
    series: [
      { name: g.currentName, data: g.current, color: '#4fc3ff', area: true },
      { name: g.previousName, data: g.previous, color: '#8fb6d9', dashed: true },
    ],
  }
})

const warnChart = computed(() => {
  const w = data.value.warn
  return {
    categories: months,
    series: [
      { name: w.warnName, data: w.warn, color: '#ffc53d', area: true },
      { name: w.handledName, data: w.handled, color: '#36cfc9' },
      { name: w.previousName, data: w.previous, color: '#8fb6d9', dashed: true },
    ],
  }
})
</script>

<template>
  <section class="side-area">
    <div class="side-body">
      <section class="business-column side-pane charts-pane on">
        <Corners />
        <div class="panel chart-panel">
          <PanelHeading
            icon="i-chart"
            :title="data.growth.title"
            :tag="tagText(data.growth)"
            :tag-kind="data.growth.source"
            :tag-title="growthTagTitle"
          />
          <div class="chart-hd-row">
            <div class="chart-kpis">
              <span class="chart-kpi"><i>本月</i><b>{{ growthStats.latest }}</b>人</span>
              <span class="chart-kpi" :class="trendClass(growthStats.yoy)"><i>同比</i><b>{{ pctText(growthStats.yoy) }}</b></span>
              <span class="chart-kpi" :class="trendClass(growthStats.mom)"><i>环比</i><b>{{ pctText(growthStats.mom) }}</b></span>
            </div>
          </div>
          <LineChart :chart="growthChart" />
        </div>

        <div class="panel chart-panel">
          <PanelHeading
            icon="i-bell"
            :title="data.warn.title"
            :tag="tagText(data.warn)"
            :tag-kind="data.warn.source"
            :tag-title="warnTagTitle"
          />
          <div class="chart-hd-row">
            <div class="chart-kpis">
              <span class="chart-kpi"><i>本月预警</i><b>{{ warnStats.latest }}</b>条</span>
              <span class="chart-kpi"><i>已处置</i><b>{{ warnStats.handled }}</b>条</span>
              <span class="chart-kpi" :class="trendClass(warnStats.yoy)"><i>同比</i><b>{{ pctText(warnStats.yoy) }}</b></span>
              <span class="chart-kpi" :class="trendClass(warnStats.mom)"><i>环比</i><b>{{ pctText(warnStats.mom) }}</b></span>
            </div>
          </div>
          <LineChart :chart="warnChart" />
        </div>
      </section>
    </div>
  </section>
</template>
