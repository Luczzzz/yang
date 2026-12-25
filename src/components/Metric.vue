<script setup>
import { computed, inject } from 'vue'
import { resolveMetric, liveMetricNote } from '../data/liveMetrics.js'
import { detailFor } from '../data/details.js'

const props = defineProps({ path: { type: String, required: true }, as: { type: String, default: 'span' } })
const openDetail = inject('openDetail')
const progress = inject('progress', null)
const resolved = computed(() => resolveMetric(props.path))
const detail = computed(() => detailFor(props.path))
const shown = computed(() =>
  Math.round(resolved.value.value * (resolved.value.source === 'demo' ? (progress?.value ?? 1) : 1)),
)
const hint = computed(() => {
  if (resolved.value.source === 'manual') return '人工维护的汇总数据'
  if (resolved.value.source === 'demo') return '演示数据'
  return liveMetricNote(props.path) + (detail.value ? '，点击查看明细' : '')
})
</script>
<template>
  <button
    v-if="detail"
    type="button"
    class="clk"
    :data-bind="path"
    :data-source="resolved.source"
    :title="hint"
    :aria-label="`${detail.title}，${shown.toLocaleString('en-US')}，查看明细`"
    aria-haspopup="dialog"
    @click="openDetail(path)"
  >{{ shown.toLocaleString('en-US') }}</button>
  <component v-else :is="as" :data-bind="path" :data-source="resolved.source" :title="hint">
    {{ shown.toLocaleString('en-US') }}
  </component>
</template>
