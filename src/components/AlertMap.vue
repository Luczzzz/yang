<script setup>
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import Corners from './Corners.vue'
import { createMap } from '../map.js'
import { dimCfg, DIMS, initialAlerts, nextAlert, mapHM } from '../data/alerts.js'
import { demo, NOANIM } from '../demo.js'
const dim = defineModel({ type: String, required: true })
const props = defineProps({ clock: String, selected: Number })
const emit = defineEmits(['open'])
const host = ref(null)
const alerts = shallowRef(initialAlerts())
const config = computed(() => dimCfg(dim.value))
const filtered = computed(() => alerts.value.filter((a) => dim.value === 'all' || a.type.cat === dim.value))
const pending = computed(() => filtered.value.filter((a) => a.status === '待处置').length)
const hourly = computed(() => filtered.value.filter((a) => a.t >= Date.now() - 3600000).length)
const toast = shallowRef(null)
const leaving = ref(false)
const newId = ref(null)
let map, interval, fadeTimer, hideTimer, markTimer
let nextId = alerts.value.length + 1
function push() {
  const alert = nextAlert(dim.value, nextId++)
  alerts.value = [alert, ...alerts.value.slice(0, 59)]
  newId.value = alert.uid
  toast.value = alert
  leaving.value = false
  if (NOANIM) return
  fadeTimer = setTimeout(() => (leaving.value = true), 4300)
  hideTimer = setTimeout(() => (toast.value = null), 4820)
  markTimer = setTimeout(() => (newId.value = null), 5000)
}
function render() {
  map.render(dim.value, filtered.value, newId.value)
  if (props.selected) map.highlight(props.selected)
}
watch([filtered, newId], render)
watch(
  () => props.selected,
  (id) => map.highlight(id),
)
onMounted(() => {
  map = createMap(host.value, (a) => emit('open', a))
  render()
  if (demo.has('mapdemo')) emit('open', alerts.value[0])
  if (demo.has('maptoast')) push()
  if (!NOANIM) interval = setInterval(push, 7000)
})
onBeforeUnmount(() => {
  clearInterval(interval)
  for (const timer of [fadeTimer, hideTimer, markTimer]) clearTimeout(timer)
  map?.destroy()
})
</script>
<template>
  <section class="map-area">
    <div id="leafMap" ref="host"></div>
    <div class="map-tint"></div>
    <div class="map-ovl">
      <span class="mo-title"><i class="live"></i>预警实时地图 · 松阳县</span>
    </div>
    <div class="feed-wrap" id="feedPanel" :class="`feed-${dim}`">
      <div class="feed-stat">
        <div class="fs-item">
          <span class="fs-lb">近1小时预警</span>
          <span class="fs-v"><b id="mapWarnN">{{ hourly }}</b>条</span>
        </div>
        <i class="vd"></i>
        <div class="fs-item">
          <span class="fs-lb">待处置</span>
          <span class="fs-v"><b id="mapTodoN">{{ pending }}</b>条</span>
        </div>
        <i class="vd"></i>
        <div class="fs-item">
          <span class="fs-lb">更新时间</span>
          <span class="fs-v mut"><b id="mapUpd">{{ clock }}</b></span>
        </div>
      </div>
      <div class="feed-hd">
        <i class="live"></i><span class="tt">实时预警流水</span>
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
        <span class="ln"></span><span class="fd-cnt" id="feedCnt">{{ filtered.length }} 条</span>
      </div>
      <div class="feed-list" id="mapFeed">
        <div
          v-for="a in filtered.slice(0, 40)"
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
          <span class="fd-tm">{{ mapHM(a.t) }}</span><span class="fd-cat">{{ DIMS[a.type.cat].n }}</span
          ><span class="fd-nm">{{ a.type.name }}</span
          ><span class="fd-pl">{{ a.town.n }}</span
          ><span class="dm-tag" :class="a.lv[1]">{{ a.lv[0] }}</span>
        </div>
        <div class="fd-empty" v-if="!filtered.length">暂无该类型预警</div>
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
    <div class="map-src">底图 © 高德卫星影像 · 演示数据</div>
    <Corners />
  </section>
</template>
