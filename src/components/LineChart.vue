<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { dashboardData } from '../data/metrics.js'
import { NOANIM } from '../demo.js'
echarts.use([LineChart, GridComponent, LegendComponent, CanvasRenderer])
const props = defineProps({ spark: Boolean })
const host = ref(null)
let chart
onMounted(() => {
  chart = echarts.init(host.value)
  chart.setOption(props.spark ? sparkOption() : trendOption())
})
onBeforeUnmount(() => chart?.dispose())
function trendOption() {
  const T = dashboardData.trend
  const lg = (name, color, a0, a1) => ({
    name,
    type: 'line',
    smooth: true,
    symbol: 'circle',
    symbolSize: 5,
    data: T[name === '性侵' ? 'sexual' : name === '自杀' ? 'suicide' : 'crime'],
    lineStyle: { width: 2, color },
    itemStyle: { color, borderColor: '#fff', borderWidth: 1 },
    areaStyle: {
      color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: a0 },
        { offset: 1, color: a1 },
      ]),
    },
  })
  return {
    animation: !NOANIM,
    animationDuration: 1500,
    grid: { left: 40, right: 16, top: 32, bottom: 26 },
    legend: {
      top: 0,
      right: 4,
      itemWidth: 14,
      itemHeight: 8,
      icon: 'roundRect',
      itemGap: 14,
      textStyle: { color: '#BCD9F2', fontSize: 12 },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: T.months,
      axisLine: { lineStyle: { color: 'rgba(24,144,255,.45)' } },
      axisTick: { show: false },
      axisLabel: { color: '#8FB6D9', fontSize: 12 },
    },
    yAxis: {
      type: 'value',
      max: 500,
      interval: 100,
      splitLine: { lineStyle: { color: 'rgba(24,144,255,.13)', type: 'dashed' } },
      axisLabel: { color: '#8FB6D9', fontSize: 12 },
    },
    series: [
      lg('性侵', '#1890FF', 'rgba(24,144,255,.28)', 'rgba(24,144,255,.02)'),
      lg('自杀', '#36CFC9', 'rgba(54,207,201,.26)', 'rgba(54,207,201,.02)'),
      lg('犯罪', '#FFD666', 'rgba(255,214,102,.22)', 'rgba(255,214,102,.02)'),
    ],
  }
}
function sparkOption() {
  const d = dashboardData.trend.visits
  return {
    animation: !NOANIM,
    animationDuration: 1500,
    grid: { left: 3, right: 3, top: 5, bottom: 3 },
    xAxis: { type: 'category', show: false, data: d.map((_, i) => i) },
    yAxis: { type: 'value', show: false },
    series: [
      {
        type: 'line',
        smooth: true,
        symbol: 'none',
        data: d,
        lineStyle: { width: 1.6, color: '#36CFC9' },
        areaStyle: { color: 'rgba(54,207,201,.22)' },
      },
    ],
  }
}
</script>
<template>
  <div ref="host" />
</template>
