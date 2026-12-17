<script setup>
import { computed } from 'vue'
import DialogFrame from './DialogFrame.vue'
import { dimOf, mapFull } from '../data/alerts.js'
const props = defineProps({ alert: Object })
const emit = defineEmits(['close', 'more'])
/* 共享 API 的预警是脱敏投影：没有人员身份、地点与推送渠道 */
const shared = computed(() => props.alert.live === true)
const caption = computed(() =>
  shared.value ? props.alert.no || '共享预警流水' : `${props.alert.no} · 演示数据`,
)
const fields = computed(() => {
  const a = props.alert
  if (shared.value) {
    const rows = [
      ['所属维度', dimOf(a.type.cat).n],
      ['预警等级', a.lv[0]],
      ['触发时间', a.t ? mapFull(a.t) : '—'],
      ['处置状态', a.status || '—'],
    ]
    if (a.place) rows.push(['触发地点', a.place, true])
    rows.push(
      ['责任单位', a.unit || '—'],
      ['预警编号', a.no || '—'],
      ['数据来源', '共享演示环境（脱敏投影）', true],
    )
    return rows
  }
  const person = `${a.who}（${a.sex}，${a.age}岁）`
  return [
    ['所属维度', dimOf(a.type.cat).n],
    ['预警等级', a.lv[0]],
    ['触发时间', mapFull(a.t)],
    ['处置状态', a.status],
    ['触发乡镇', '松阳县' + a.town.n],
    ['责任单位', a.unit],
    ['触发地点', `松阳县${a.town.n} · ${a.spot}`, true],
    ['涉及对象', person],
    ['处置时限', a.lv[0] === '高风险' ? '2 小时内' : '24 小时内'],
    ['推送渠道', a.push.join(' / '), true],
    ['数据来源', '演示数据（静态合成）', true],
  ]
})
// 原稿模板中 <b> 标记的部分以文本节点渲染。
const description = computed(() => {
  if (shared.value)
    return ['该预警来自共享演示环境的后台预警记录，人员身份与地图坐标未接入，已脱敏展示。']
  const person = `${props.alert.who}（${props.alert.sex}，${props.alert.age}岁）`
  return props.alert.type.desc({ ...props.alert, who: person }).split(/<\/?b>/)
})
</script>
<template>
  <DialogFrame prefix="am" width="560px" :title="alert.type.name" :caption="caption" @close="emit('close')">
    <div class="am-bd" id="amBody">
      <div class="am-desc">
        <template v-for="(part, index) in description" :key="index"
          ><b v-if="index % 2">{{ part }}</b
          ><template v-else>{{ part }}</template></template
        >
      </div>
      <div class="am-grid">
        <div v-for="[key, value, full] in fields" :key="key" class="am-it" :class="{ full }">
          <span class="k">{{ key }}</span
          ><span class="v"
            ><span v-if="key === '预警等级'" class="dm-tag" :class="alert.lv[1]">{{ value }}</span
            ><template v-else>{{ value }}</template></span
          >
        </div>
      </div>
    </div>
    <div class="am-ft">
      <button v-if="!shared" class="dm-btn ghost" id="amMore" @click="emit('more')">查看全部预警记录</button
      ><button class="dm-btn" id="amOk" @click="emit('close')">知 道 了</button>
    </div>
  </DialogFrame>
</template>
