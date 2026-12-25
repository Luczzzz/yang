<script setup>
import { ref, computed, watch } from 'vue'
import DialogFrame from './DialogFrame.vue'
import { detailRows, pageSize } from '../data/details.js'
const props = defineProps({ detail: Object, initialQuery: String })
const emit = defineEmits(['close'])
const { type } = props.detail
const filterLabel = { people: '全部管控状态', activities: '全部单位', visits: '全部走访结果' }[type]
const options = computed(() => [...new Set(props.detail.rows.map((row) => row.at(-1)))])
const [kw, sex, st] = props.initialQuery.split('|')
const draft = ref({
  kw,
  sex: type === 'people' ? ['', '男', '女'][Number(sex)] || '' : '',
  st: options.value[Number(st) - 1] || '',
})
const page = ref(1)
const query = ref({ ...draft.value })
function search() {
  page.value = 1
  query.value = { ...draft.value, kw: draft.value.kw.trim() }
}
function reset() {
  draft.value = { kw: '', sex: '', st: '' }
  search()
}
const result = computed(() => detailRows(props.detail, page.value, query.value))
const pages = computed(() => Math.max(1, Math.ceil(result.value.total / pageSize)))
watch(pages, (count) => { page.value = Math.min(page.value, count) })
const caption = computed(() => {
  const { filtered, total, participants } = result.value
  const unit = { people: '人', activities: '场', visits: '次' }[type]
  const coverage = participants == null ? '' : `，覆盖 ${participants.toLocaleString()} 人次`
  return `${filtered ? '筛选出' : '共'} ${total.toLocaleString()} ${unit}${coverage} · 共享数据`
})
</script>
<template>
  <DialogFrame prefix="dm" :title="detail.title" :caption="caption" @close="emit('close')">
    <form class="dm-qry" @submit.prevent="search">
      <input id="dmKw" v-model="draft.kw" placeholder="输入关键字查询" aria-label="关键字" />
      <select
        v-if="type === 'people'"
        id="dmSex"
        v-model="draft.sex"
        aria-label="性别"
        @change="search"
      >
        <option value="">性别全部</option>
        <option>男</option>
        <option>女</option>
      </select>
      <select id="dmSt" v-model="draft.st" :aria-label="filterLabel" @change="search">
        <option value="">{{ filterLabel }}</option>
        <option v-for="option in options" :key="option">{{ option }}</option>
      </select>
      <button class="dm-btn" id="dmQuery">查 询</button
      ><button type="button" class="dm-btn ghost" id="dmReset" @click="reset">重 置</button>
    </form>
    <div class="dm-bd">
      <table class="dm-tb">
        <thead id="dmHead">
          <tr>
            <th>序号</th>
            <th v-for="name in detail.columns" :key="name">{{ name }}</th>
          </tr>
        </thead>
        <tbody id="dmBody">
          <tr v-for="(row, i) in result.rows" :key="i">
            <td>{{ (page - 1) * pageSize + i + 1 }}</td>
            <td v-for="(cell, j) in row" :key="j">{{ cell }}</td>
          </tr>
          <tr v-if="!result.rows.length">
            <td
              :colspan="detail.columns.length + 1"
              style="text-align: center; color: #8fb6d9; padding: 26px 0; letter-spacing: 2px"
            >
              暂无符合条件的数据
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="dm-ft">
      <span id="dmPage">第 {{ page }} / {{ pages }} 页</span>
      <div class="dm-pg">
        <button id="dmPrev" :disabled="page <= 1" @click="page--">上一页</button
        ><button id="dmNext" :disabled="page >= pages" @click="page++">下一页</button>
      </div>
    </div>
  </DialogFrame>
</template>
