<script setup>
import DataStatus from './DataStatus.vue'
defineProps({ time: String })
</script>
<template>
  <header class="hd">
    <div class="hd-status"><DataStatus /></div>
    <div class="hd-deco left">
      <svg width="430" height="26" viewBox="0 0 430 26">
        <rect x="0" y="12.2" width="300" height="2" fill="url(#gLine)" />
        <rect x="90" y="5.5" width="180" height="1" fill="#1E5C9E" opacity=".55" />
        <path d="M308 19h30l8-12h-30z" fill="#1F6FC4" opacity=".5" />
        <path d="M346 19h32l8-12h-32z" fill="#2E8FE0" opacity=".75" />
        <path d="M386 19h28l8-12h-28z" fill="#5CD5FF" />
        <path d="M418 13l5.5-5.5L429 13l-5.5 5.5z" fill="#8FE8FF" />
      </svg>
    </div>
    <div class="hd-title">
      <svg class="t-ic"><use href="#i-sprout" /></svg>
      <h1>阳光沐苗智能管控应用</h1>
    </div>
    <div class="hd-deco right">
      <svg width="430" height="26" viewBox="0 0 430 26">
        <rect x="0" y="12.2" width="300" height="2" fill="url(#gLine)" />
        <rect x="90" y="5.5" width="180" height="1" fill="#1E5C9E" opacity=".55" />
        <path d="M308 19h30l8-12h-30z" fill="#1F6FC4" opacity=".5" />
        <path d="M346 19h32l8-12h-32z" fill="#2E8FE0" opacity=".75" />
        <path d="M386 19h28l8-12h-28z" fill="#5CD5FF" />
        <path d="M418 13l5.5-5.5L429 13l-5.5 5.5z" fill="#8FE8FF" />
      </svg>
    </div>
    <div class="hd-clock">
      <svg class="ic"><use href="#i-clock" /></svg><span id="clock">{{ time }}</span>
    </div>
  </header>
</template>
