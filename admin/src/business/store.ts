import { defineStore } from 'pinia'
import { ref, shallowRef, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { repository } from './repository'
import type { Database, Entry, Person } from './model'
import { actorFromStaff, emptyWorkflow, staffDirectory, workflow } from './workflow'
import type { Actor, AlertView, NotificationView, StaffMember, TaskView } from './workflow'

const actorStorageKey = 'yangguang-mumiao:admin:actor:v1'

function emptyDatabase(): Database {
  return { next: 1, rows: [], workflow: emptyWorkflow() }
}

function readSavedActor(): string | null {
  try {
    return window.localStorage.getItem(actorStorageKey)
  } catch {
    return null
  }
}

function saveActor(id: string) {
  try {
    window.localStorage.setItem(actorStorageKey, id)
  } catch {
    // 本地演示模式忽略存储失败
  }
}

export const useBusiness = defineStore('business', () => {
  const database = shallowRef<Database>(emptyDatabase())
  const failure = ref(false)
  const resetCount = ref(0)
  const actorId = ref('admin-1')
  const repo = repository(window.localStorage)
  try {
    database.value = repo.load()
  } catch {
    failure.value = true
    database.value = emptyDatabase()
  }

  const staff = computed<StaffMember[]>(() => staffDirectory(database.value))
  const actor = computed<Actor>(() => {
    const members = staff.value
    const member =
      members.find((item) => item.id === actorId.value) ??
      members.find((item) => item.role === 'platform_admin') ??
      members[0]
    return member
      ? actorFromStaff(member)
      : { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
  })
  const isPlatform = computed(() => actor.value.role === 'platform_admin')
  const canViewRecords = computed(() => isPlatform.value)
  const canManageRecords = computed(() => isPlatform.value)
  watch(
    staff,
    (members) => {
      if (members.length === 0) return
      if (!members.some((item) => item.id === actorId.value)) {
        actorId.value = members.find((item) => item.role === 'platform_admin')?.id ?? members[0].id
      }
    },
    { immediate: true }
  )
  const savedActor = readSavedActor()
  if (savedActor && staff.value.some((item) => item.id === savedActor)) {
    actorId.value = savedActor
  }

  const data = computed<Entry[]>(() => (isPlatform.value ? database.value.rows : []))
  const people = computed(() => data.value.filter((r): r is Person => r.kind === 'person'))
  const byId = computed(() => new Map(people.value.map((p) => [p.id, p])))
  const staffById = computed(() => new Map(staff.value.map((item) => [item.id, item])))

  function scoped<T>(read: () => T, fallback: T): T {
    if (failure.value) return fallback
    try {
      return read()
    } catch {
      return fallback
    }
  }

  const flow = computed(() => workflow(database.value, actor.value))
  const alerts = computed<AlertView[]>(() => scoped(() => flow.value.listAlertViews(), []))
  const tasks = computed<TaskView[]>(() => scoped(() => flow.value.listTaskViews(), []))
  const notifications = computed<NotificationView[]>(() =>
    scoped(() => flow.value.listNotifications(), [])
  )

  function selectActor(id: string) {
    const member = staff.value.find((item) => item.id === id)
    if (!member) return false
    actorId.value = member.id
    saveActor(member.id)
    return true
  }

  function persist(change: (db: Database, actor: Actor) => void) {
    try {
      database.value = repo.change((db) => change(db, actor.value))
      failure.value = false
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

  function commit(change: (db: Database, actor: Actor) => void) {
    if (!isPlatform.value) {
      ElMessage.error('仅平台管理员可以维护重点人员、宣教活动与走访记录')
      return false
    }
    return persist(change)
  }

  function runWorkflow(
    change: (current: ReturnType<typeof workflow>, db: Database, actor: Actor) => void
  ) {
    return persist((db, current) => change(workflow(db, current), db, current))
  }

  function reset() {
    try {
      database.value = repo.reset()
      failure.value = false
      resetCount.value++
      ElMessage.success('已恢复初始演示数据')
    } catch {
      ElMessage.error('恢复失败，请检查浏览器存储空间与权限')
    }
  }

  return {
    database,
    data,
    people,
    byId,
    staff,
    staffById,
    actor,
    actorId,
    isPlatform,
    canViewRecords,
    canManageRecords,
    alerts,
    tasks,
    notifications,
    failure,
    resetCount,
    selectActor,
    commit,
    runWorkflow,
    reset
  }
})
