import { defineStore } from 'pinia'
import { ref, shallowRef, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { repository } from './repository'
import type { Database, Entry, Person } from './model'

export const useBusiness = defineStore('business', () => {
  const data = shallowRef<Entry[]>([])
  const failure = ref(false)
  const resetCount = ref(0)
  const people = computed(() => data.value.filter((r): r is Person => r.kind === 'person'))
  const byId = computed(() => new Map(people.value.map((p) => [p.id, p])))
  const repo = repository(window.localStorage)
  try {
    data.value = repo.load().rows
  } catch {
    failure.value = true
  }
  function commit(change: (db: Database) => void) {
    try {
      data.value = repo.change(change).rows
      return true
    } catch (e) {
      ElMessage.error(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : '保存失败，请检查浏览器存储空间与权限'
      )
      return false
    }
  }
  function reset() {
    try {
      data.value = repo.reset().rows
      failure.value = false
      resetCount.value++
      ElMessage.success('已恢复初始演示数据')
    } catch {
      ElMessage.error('恢复失败，请检查浏览器存储空间与权限')
    }
  }
  return { data, people, byId, failure, resetCount, commit, reset }
})
