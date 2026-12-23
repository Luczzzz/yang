<script setup>
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import Corners from './Corners.vue'
import { createMap } from '../map.js'
import { dimCfg, dimOf, initialAlerts, nextAlert, mapHM } from '../data/alerts.js'
import { screenState } from '../data/screenSync.js'
import { resolveMapPoints } from '../data/mapPoints.js'
import { demo, NOANIM } from '../demo.js'
const dim = defineModel({ type: String, required: true })
const props = defineProps({ clock: String, selected: Number })
const emit = defineEmits(['open'])
const host = ref(null)

/* 地图点位仍来自合成演示数据：后台没有预警坐标；共享流水只用于列表与统计 */
const demoAlerts = shallowRef(initialAlerts())
const config = computed(() => dimCfg(dim.value))
const demoFiltered = computed(() =>
  demoAlerts.value.filter((a) => dim.value === 'all' || a.type.cat === dim.value),
)
/* 有人工维护点位时，地图只渲染固定展示点位，不关联预警事件或合成明细 */
const manualPoints = computed(() => resolveMapPoints())
const useManualPoints = computed(() => manualPoints.value !== null)

/* 共享 API 预警流水（脱敏投影，无坐标）：轮询成功后替换演示流水与统计 */
const sharedRows = computed(() => {
  const list = screenState.alerts?.alerts
  if (!list) return null
  return list.filter((a) => dim.value === 'all' || a.type.cat === dim.value)
})
const useShared = computed(() => sharedRows.value !== null)
const rows = computed(() => (useShared.value ? sharedRows.value : demoFiltered.value))

const pending = computed(() => {
  if (useShared.value) {
    if (dim.value === 'all') {
      const fromServer = screenState.overview?.alerts.pending ?? screenState.alerts?.pending
      if (fromServer != null) return fromServer
    }
    return rows.value.filter((a) => a.pending).length
  }
  return demoFiltered.value.filter((a) => a.status === '待处置').length
})
const WEEK_MS = 7 * 24 * 3600 * 1000
const weekly = computed(() => {
  const cutoff = Date.now() - WEEK_MS
  if (useShared.value) {
    const fromServer =
      dim.value === 'all'
        ? (screenState.overview?.alerts.last7Days ?? screenState.alerts?.last7Days)
        : null
    if (fromServer != null) return fromServer
    return rows.value.filter((a) => a.t && a.t.getTime() >= cutoff).length
  }
  return demoFiltered.value.filter((a) => a.t >= cutoff).length
})
const hms = (d) =>
  `${mapHM(d)}:${String(d.getSeconds()).padStart(2, '0')}`
const updated = computed(() => {
  if (!useShared.value) return props.clock
  return screenState.alertsAt ? hms(new Date(screenState.alertsAt)) : '—'
})
const rowTime = (a) => (a.t instanceof Date && !Number.isNaN(a.t.getTime()) ? mapHM(a.t) : '—')

const toast = shallowRef(null)
const leaving = ref(false)
const newId = ref(null)
let map, interval, fadeTimer, hideTimer, markTimer
let nextId = demoAlerts.value.length + 1
function push() {
  const alert = nextAlert(dim.value, nextId++)
  demoAlerts.value = [alert, ...demoAlerts.value.slice(0, 59)]
  newId.value = alert.uid
  toast.value = alert
  leaving.value = false
  if (NOANIM) return
  fadeTimer = setTimeout(() => (leaving.value = true), 4300)
  hideTimer = setTimeout(() => (toast.value = null), 4820)
  markTimer = setTimeout(() => (newId.value = null), 5000)
}
function stopDemoStream() {
  clearInterval(interval)
  interval = 0
  for (const timer of [fadeTimer, hideTimer, markTimer]) clearTimeout(timer)
  toast.value = null
  leaving.value = false
  newId.value = null
}
function startDemoStream() {
  if (NOANIM || interval) return
  interval = setInterval(push, 7000)
}
function render() {
  map.render(dim.value, demoFiltered.value, newId.value, manualPoints.value)
  if (props.selected) map.highlight(props.selected)
}
watch([demoFiltered, newId, manualPoints], render)
/* 有共享流水时停止模拟推送，避免把合成推送混进共享数据 */
watch(useShared, (shared) => (shared ? stopDemoStream() : startDemoStream()))
watch(
  () => props.selected,
  (id) => map.highlight(id),
)
onMounted(() => {
  map = createMap(host.value, (a) => emit('open', a))
  render()
  if (demo.has('mapdemo')) emit('open', demoAlerts.value[0])
  if (demo.has('maptoast') && !useShared.value) push()
  if (!useShared.value) startDemoStream()
})
onBeforeUnmount(() => {
  stopDemoStream()
  map?.destroy()
})
</script>
<template>
  <section class="map-area">
    <div id="leafMap" ref="host"></div>
    <div class="map-tint"></div>
    <div class="map-ovl">
      <span class="mo-title"><i class="live"></i>预警实时地图 · 松阳县</span>
      <span
        class="data-tag"
        :class="useManualPoints ? 'manual' : 'demo'"
        :title="
          useManualPoints
            ? '地图点位为人工维护的展示点位，仅按经纬度落图，不关联真实或合成预警详情'
            : '后台没有预警坐标，地图点位继续使用合成演示坐标'
        "
      >
        {{ useManualPoints ? '点位为人工维护' : '点位为演示数据' }}
      </span>
    </div>
    <div class="feed-wrap" id="feedPanel" :class="`feed-${dim}`">
      <div class="feed-stat">
        <div class="fs-item">
          <span class="fs-lb">近7日预警</span>
          <span class="fs-v"><b id="mapWarnN">{{ weekly }}</b>条</span>
        </div>
        <i class="vd"></i>
        <div class="fs-item">
          <span class="fs-lb">待处置</span>
          <span class="fs-v"><b id="mapTodoN">{{ pending }}</b>条</span>
        </div>
        <i class="vd"></i>
        <div class="fs-item">
          <span class="fs-lb">更新时间</span>
          <span class="fs-v mut"><b id="mapUpd">{{ updated }}</b></span>
        </div>
      </div>
      <div class="feed-hd">
        <i class="live"></i><span class="tt">实时预警流水</span>
        <span
          class="data-tag"
          :class="useShared ? 'shared' : 'demo'"
          :title="
            useShared
              ? '流水与近7日/待处置数量来自共享演示环境 API，每 30 秒刷新'
              : screenState.authRequired
                ? '登录后查看共享数据（后台登录成功后返回大屏）；当前暂用合成演示流水，每 30 秒轮询自动刷新'
                : '共享 API 不可用，流水为合成演示数据'
          "
          >{{ useShared ? '共享数据' : '演示数据' }}</span
        >
        <span
          class="fd-dim"
          id="feedDim"
          :style="{ color: config.color }"
          :class="{ clk: dim !== 'all' }"
          :title="dim === 'all' ? '' : '点击返回全部预警流水'"
          :role="dim === 'all' ? undefined : 'button'"
          :tabindex="dim === 'all' ? undefined : 0"
          @click="dim = 'all'"
          @keydown.enter="dim = 'all'"
          @keydown.space.prevent="dim = 'all'"
          >{{ config.n }}<i v-if="dim !== 'all'">✕</i></span
        >
        <span class="ln"></span><span class="fd-cnt" id="feedCnt">{{ rows.length }} 条</span>
      </div>
      <div class="feed-list" id="mapFeed">
        <div
          v-for="a in rows.slice(0, 40)"
          :key="a.uid"
          class="fd-row"
          :class="[a.type.cat, { on: selected === a.uid, enter: newId === a.uid }]"
          :data-id="a.uid"
          role="button"
          tabindex="0"
          @click="emit('open', a)"
          @keydown.enter="emit('open', a)"
          @keydown.space.prevent="emit('open', a)"
        >
          <span class="fd-tm">{{ rowTime(a) }}</span
          ><span class="fd-cat">{{ dimOf(a.type.cat).n }}</span
          ><span class="fd-nm">{{ a.type.name }}</span
          ><span class="fd-pl">{{ a.town?.n || a.place || '—' }}</span
          ><span class="dm-tag" :class="a.lv[1]">{{ a.lv[0] }}</span>
        </div>
        <div class="fd-empty" v-if="!rows.length">暂无该类型预警</div>
      </div>
    </div>
    <div id="mapToast">
      <div v-if="toast" class="mk-toast" :class="[toast.type.cat, { out: leaving }]">
        <svg class="ic"><use :href="'#' + toast.type.icon" /></svg>
        <div>
          <div class="t1">实时预警 · {{ toast.type.name }}</div>
          <div class="t2">
            松阳县{{ toast.town.n }} · {{ toast.spot }} · {{ mapHM(toast.t) }} · {{ toast.lv[0] }}
          </div>
        </div>
      </div>
    </div>
    <div class="map-zoom">
      <i
        v-for="delta in [0.5, -0.5]"
        :key="delta"
        :id="delta > 0 ? 'mzIn' : 'mzOut'"
        :title="delta > 0 ? '放大' : '缩小'"
        role="button"
        tabindex="0"
        @click="map.zoom(delta)"
        @keydown.enter="map.zoom(delta)"
        @keydown.space.prevent="map.zoom(delta)"
        >{{ delta > 0 ? '+' : '−' }}</i
      >
    </div>
    <div class="map-src">
      底图 © 高德卫星影像 · {{ useManualPoints ? '点位为人工维护' : '点位为演示数据' }}
    </div>
    <Corners />
  </section>
</template>
