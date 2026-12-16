<script setup>
defineProps({ icon: String, number: String, title: String })
</script>
<template>
  <div class="p-hd">
    <svg class="ic"><use :href="'#' + icon" /></svg><i v-if="number" class="no">{{ number }}.</i
    ><span class="tt">{{ title }}</span
    ><span class="ln"></span>
  </div>
</template>
