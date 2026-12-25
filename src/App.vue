<script setup>
import { computed, ref, provide, onMounted, onBeforeUnmount, shallowRef, watch } from 'vue'
import VScaleScreen from 'v-scale-screen'
import IconSprite from './components/IconSprite.vue'
import ScreenHeader from './components/ScreenHeader.vue'
import SummaryStats from './components/SummaryStats.vue'
import BusinessPanel from './components/BusinessPanel.vue'
import AlertMap from './components/AlertMap.vue'
import DialogFrame from './components/DialogFrame.vue'
import DetailTable from './components/DetailTable.vue'
import AlertDetail from './components/AlertDetail.vue'
import { demo, NOANIM } from './demo.js'
import { screenState, startScreenSync, stopScreenSync } from './data/screenSync.js'
import { TIP_MAP } from './data/metrics.js'
import { detailFor } from './data/details.js'
import { mapFull, DIMS } from './data/alerts.js'

const current = demo.get('mapf')
const dim = ref(Object.hasOwn(DIMS, current) ? current : 'all')
function clockTime() {
  const now = new Date()
  return `${mapFull(now)}:${String(now.getSeconds()).padStart(2, '0')}`
}
const clock = ref(clockTime())
const progress = ref(NOANIM ? 1 : 0)
const dialog = shallowRef(null)
const detail = computed(() => dialog.value?.path ? detailFor(dialog.value.path) : null)
watch(detail, (current) => {
  if (!current && dialog.value?.path) dialog.value = null
})
function openDetail(path, query = '') {
  if (detailFor(path)) dialog.value = { path, query }
}
function openTip(key) {
  if (Object.hasOwn(TIP_MAP, key)) dialog.value = { tip: TIP_MAP[key] }
}
provide('openDetail', openDetail)
provide('openTip', openTip)
provide('progress', progress)
let timer, frame
onMounted(() => {
  startScreenSync()
  timer = setInterval(() => (clock.value = clockTime()), 1000)
  if (!NOANIM) {
    const start = performance.now()
    function animate(t) {
      const ratio = Math.min(1, Math.max(0, (t - start) / 1400))
      progress.value = 1 - (1 - ratio) ** 3
      if (ratio < 1) frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
  }
  if (demo.has('dmdemo')) {
    const openDemoDetail = () => {
      if (!dialog.value) openDetail(demo.get('dmdemo') || 'preventionSexual.total', demo.get('dmq') || '')
    }
    if (screenState.ready) openDemoDetail()
    else watch(() => screenState.ready, openDemoDetail, { once: true })
  }
  if (demo.has('helptip')) openTip(demo.get('helptip') || 'student')
})
onBeforeUnmount(() => {
  stopScreenSync()
  clearInterval(timer)
  cancelAnimationFrame(frame)
})
</script>
<template>
  <IconSprite />
  <VScaleScreen
    :width="1920"
    :height="1080"
    :delay="30"
    :box-style="{ backgroundColor: '#0a1628' }"
    :wrapper-style="{ width: '1920px', height: '1080px', overflow: 'visible', transition: 'none' }"
  >
    <div id="dashboard">
      <div style="display: contents" :inert="!!dialog">
        <ScreenHeader :time="clock" />
        <SummaryStats v-model="dim" />
        <main class="workspace">
          <AlertMap
            v-model="dim"
            :clock="clock.slice(-8)"
            :selected="dialog?.alert?.uid"
            @open="dialog = { alert: $event }"
          />
          <BusinessPanel v-model="dim" />
        </main>
      </div>
      <DetailTable
        v-if="detail"
        :detail="detail"
        :initial-query="dialog.query"
        @close="dialog = null"
      />
      <AlertDetail
        v-else-if="dialog?.alert"
        :alert="dialog.alert"
        @close="dialog = null"
      />
      <DialogFrame
        v-else-if="dialog?.tip"
        prefix="hm"
        :title="dialog.tip[0] + ' · 统计口径'"
        width="600px"
        @close="dialog = null"
      >
        <div class="hm-body">
          <div class="hm-txt" id="hmTxt">
            <div class="hm-intro">{{ dialog.tip[1] }}</div>
            <div v-for="(item, index) in dialog.tip[2]" :key="item" class="hm-li">
              {{ index + 1 }}）{{ item }}；
            </div>
          </div>
        </div>
      </DialogFrame>
    </div>
  </VScaleScreen>
</template>
