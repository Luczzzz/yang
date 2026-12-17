<script setup>
import { computed, inject } from 'vue'
import { resolveMetric, liveMetricNote } from '../data/liveMetrics.js'

const props = defineProps({ path: { type: String, required: true }, as: { type: String, default: 'span' } })
const openDetail = inject('openDetail')
const progress = inject('progress', null)
const resolved = computed(() => resolveMetric(props.path))
const shared = computed(() => resolved.value.source === 'shared')
/* 共享数值不做入场计数动画；演示数值保留原稿的入场动画 */
const shown = computed(() =>
  Math.round(resolved.value.value * (shared.value ? 1 : (progress?.value ?? 1))),
)
const hint = computed(() =>
  shared.value
    ? `${liveMetricNote(props.path) ?? '共享演示环境的后台统计'}（明细列表尚未接入）`
    : '点击查看详情（演示数据）',
)
function open() {
  if (!shared.value) openDetail(props.path)
}
</script>
<template>
  <component
    :is="as"
    class="clk"
    :data-bind="path"
    :data-source="resolved.source"
    :title="hint"
    :role="shared ? undefined : 'button'"
    :tabindex="shared ? undefined : 0"
    @click="open"
    @keydown.enter="open"
    @keydown.space.prevent="open"
    >{{ shown.toLocaleString('en-US') }}</component
  >
</template>
