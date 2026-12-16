<script setup>
import Metric from './Metric.vue'
defineProps({ icon: String, label: String, path: String })
</script>
<template>
  <div class="mini">
    <span class="m-top"
      ><svg class="ic"><use :href="'#' + icon" /></svg>{{ label }}</span
    ><Metric class="m-num" :path="path" />
  </div>
</template>
