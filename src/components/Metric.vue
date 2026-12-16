<script setup>
import { inject } from 'vue'
import { metricValue } from '../data/metrics.js'

defineProps({ path: { type: String, required: true }, as: { type: String, default: 'span' } })
const openDetail = inject('openDetail')
const progress = inject('progress')
</script>
<template>
  <component
    :is="as"
    class="clk"
    :data-bind="path"
    title="点击查看详情"
    role="button"
    tabindex="0"
    @click="openDetail(path)"
    @keydown.enter="openDetail(path)"
    @keydown.space.prevent="openDetail(path)"
    >{{ Math.round(metricValue(path) * progress).toLocaleString('en-US') }}</component
  >
</template>
