<script setup>
import Metric from './Metric.vue'
defineProps({ icon: String, label: String, path: String })
</script>
<template>
  <div class="wcard">
    <span class="m-top"
      ><svg class="ic"><use :href="'#' + icon" /></svg>{{ label }}</span
    >
    <div class="wrow">
      <span class="wi"><span class="wl">预警数</span><Metric as="b" class="wn" :path="path + '.w'" /></span
      ><span class="wi"><span class="wl">处置数</span><Metric as="b" class="wd" :path="path + '.d'" /></span>
    </div>
  </div>
</template>
