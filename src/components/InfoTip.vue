<script setup>
import { inject } from 'vue'
defineProps({ name: String })
const openTip = inject('openTip')
</script>
<template>
  <i
    class="tip"
    :data-tip="name"
    role="button"
    tabindex="0"
    @click="openTip(name)"
    @keydown.enter="openTip(name)"
    @keydown.space.prevent="openTip(name)"
    title="统计口径说明"
    ><svg viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="10.8" x2="12" y2="16.6" />
      <line x1="12" y1="7.1" x2="12" y2="7.9" /></svg
  ></i>
</template>
