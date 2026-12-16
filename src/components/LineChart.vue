<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { NOANIM } from '../demo.js'
echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])
const props = defineProps({ chart: { type: Object, required: true } })
const host = ref(null)
let chart

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

function toOption(cfg) {
  return {
    animation: !NOANIM,
    animationDuration: 1200,
    grid: { left: 48, right: 18, top: 36, bottom: 26 },
    legend: {
      top: 0,
      right: 4,
      itemWidth: 14,
      itemHeight: 8,
      icon: 'roundRect',
      itemGap: 14,
      textStyle: { color: '#BCD9F2', fontSize: 12 },
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(6, 26, 50, 0.94)',
      borderColor: 'rgba(94, 213, 255, 0.5)',
      textStyle: { color: '#ddf5ff', fontSize: 12 },
      axisPointer: { type: 'line', lineStyle: { color: 'rgba(94,213,255,.45)' } },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: cfg.categories,
      axisLine: { lineStyle: { color: 'rgba(24,144,255,.45)' } },
      axisTick: { show: false },
      axisLabel: { color: '#8FB6D9', fontSize: 12 },
    },
    yAxis: {
      type: 'value',
      splitNumber: 4,
      splitLine: { lineStyle: { color: 'rgba(24,144,255,.13)', type: 'dashed' } },
      axisLabel: { color: '#8FB6D9', fontSize: 12 },
    },
    series: cfg.series.map((s) => ({
      name: s.name,
      type: 'line',
      smooth: true,
      symbol: 'circle',
      symbolSize: 5,
      data: s.data,
      lineStyle: { width: 2, color: s.color, type: s.dashed ? 'dashed' : 'solid' },
      itemStyle: { color: s.color, borderColor: '#fff', borderWidth: 1 },
      areaStyle: s.area
        ? {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: rgba(s.color, 0.28) },
              { offset: 1, color: rgba(s.color, 0.02) },
            ]),
          }
        : undefined,
    })),
  }
}

onMounted(() => {
  chart = echarts.init(host.value)
  chart.setOption(toOption(props.chart))
})
watch(
  () => props.chart,
  (cfg) => chart?.setOption(toOption(cfg), true),
)
onBeforeUnmount(() => chart?.dispose())
</script>
<template>
  <div ref="host" class="chart-body" />
</template>
