import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import {
  ApiError,
  fetchBootstrapApi,
  normalizeBootstrap,
  sendCommandApi
} from '../api/business'
import type {
  BusinessBootstrap,
  BusinessCommandMap,
  BusinessCommandName,
  Revision
} from '../api/business'
import type { Entry, Person } from './model'
import type { ScreenDataState } from './screen-data'
import { emptyScreenData } from './screen-data'
import type { QuestionnaireState } from './questionnaire'
import { emptyQuestionnaire } from './questionnaire'
import type {
  Actor,
  AlertView,
  NotificationView,
  StaffMember,
  TaskView
} from './workflow'
import { useAuthStore } from '../store/modules/auth'

const POLL_INTERVAL = 10000
const EMPTY_ACTOR: Actor = { id: '', name: '', role: 'responsible' }

function asBootstrap(value: unknown): BusinessBootstrap | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, any>
  if (
    record.actor &&
    Array.isArray(record.data) &&
    Array.isArray(record.alerts) &&
    Array.isArray(record.tasks) &&
    'revision' in record
  ) {
    try {
      return normalizeBootstrap(record)
    } catch {
      return null
    }
  }
  return null
}

function actorKeyOf(actor: Actor | null | undefined): string {
  if (!actor) return ''
  return `${actor.id}|${actor.role}|${actor.unit ?? ''}`
}

export const useBusiness = defineStore('business', () => {
  const auth = useAuthStore()

  const data = shallowRef<Entry[]>([])
  const staffRef = shallowRef<StaffMember[]>([])
  const alertsRef = shallowRef<AlertView[]>([])
  const tasksRef = shallowRef<TaskView[]>([])
  const notificationsRef = shallowRef<NotificationView[]>([])
  const questionnairesRef = shallowRef<QuestionnaireState>(emptyQuestionnaire())
  const screenDataRef = shallowRef<ScreenDataState>(emptyScreenData())
  const revision = ref<number | string>(0)
  const failure = ref(false)
  const loading = ref(false)
  const loaded = ref(false)
  const syncing = ref(false)
  const syncError = ref('')
  const lastSyncedAt = ref('')
  const resetCount = ref(0)
  const conflictCount = ref(0)
  const editing = ref(false)

  let pollTimer: ReturnType<typeof setInterval> | null = null
  let loadingPromise: Promise<boolean> | null = null
  let loadingOwner = ''
  let commandQueue: Promise<unknown> = Promise.resolve()
  // 会话世代：登出 / 会话失效时递增，用于丢弃旧会话的异步响应，避免复活身份。
  let sessionSeq = 0
  // 状态世代：每次应用新投影或清空状态时递增，用于丢弃被命令响应抢先的旧 bootstrap。
  let stateSeq = 0
  // 编辑会话：冻结轮询并固定命令基准 revision，避免轮询推进 revision 后静默覆盖他人改动。
  let editDepth = 0
  let editBaseRevision: Revision | null = null
  let pendingPoll = false

  const actor = computed<Actor>(() => auth.actor ?? EMPTY_ACTOR)
  const isPlatform = computed(() => actor.value.role === 'platform_admin')
  const canViewRecords = computed(() => isPlatform.value)
  const canManageRecords = computed(() => isPlatform.value)

  const staff = computed<StaffMember[]>(() => staffRef.value)
  const staffById = computed(() => new Map(staff.value.map((item) => [item.id, item])))
  const people = computed(() => data.value.filter((r): r is Person => r.kind === 'person'))
  const byId = computed(() => new Map(people.value.map((p) => [p.id, p])))
  const alerts = computed<AlertView[]>(() => alertsRef.value)
  const tasks = computed<TaskView[]>(() => tasksRef.value)
  const notifications = computed<NotificationView[]>(() => notificationsRef.value)
  const questionnaires = computed<QuestionnaireState>(() => questionnairesRef.value)
  const screenData = computed<ScreenDataState>(() => screenDataRef.value)

  function sessionKey() {
    return actorKeyOf(auth.actor)
  }

  function captureSession() {
    return { seq: sessionSeq, key: sessionKey() }
  }

  function isCurrentSession(captured: { seq: number; key: string }) {
    return captured.seq === sessionSeq && captured.key === sessionKey()
  }

  function invalidateSession() {
    sessionSeq++
    loadingPromise = null
    loadingOwner = ''
  }

  function applyBootstrap(bootstrap: BusinessBootstrap) {
    data.value = bootstrap.data
    alertsRef.value = bootstrap.alerts
    tasksRef.value = bootstrap.tasks
    notificationsRef.value = bootstrap.notifications
    staffRef.value = bootstrap.staff
    questionnairesRef.value = bootstrap.questionnaires
    screenDataRef.value = bootstrap.screenData
    revision.value = bootstrap.revision
    auth.setActor(bootstrap.actor)
    loaded.value = true
    failure.value = false
    syncError.value = ''
    lastSyncedAt.value = new Date().toLocaleString('zh-CN', { hour12: false })
    stateSeq++
    // 编辑期间轮询被冻结；命令成功或冲突刷新后的基准 revision 跟随最新投影。
    if (editDepth > 0) editBaseRevision = bootstrap.revision
  }

  function clearState() {
    data.value = []
    staffRef.value = []
    alertsRef.value = []
    tasksRef.value = []
    notificationsRef.value = []
    questionnairesRef.value = emptyQuestionnaire()
    screenDataRef.value = emptyScreenData()
    revision.value = 0
    loaded.value = false
    failure.value = false
    loading.value = false
    syncing.value = false
    syncError.value = ''
    lastSyncedAt.value = ''
    stateSeq++
  }

  function resetEditing() {
    editDepth = 0
    editBaseRevision = null
    pendingPoll = false
    editing.value = false
  }

  function stopPolling() {
    if (pollTimer !== null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  function startPolling() {
    if (typeof window === 'undefined') return
    stopPolling()
    pollTimer = setInterval(() => {
      if (!auth.isAuthenticated) return
      if (typeof document !== 'undefined' && document.hidden) return
      if (editDepth > 0) {
        // 编辑中冻结轮询，标记待刷新，编辑结束（endEdit）后补一次。
        pendingPoll = true
        return
      }
      void load({ silent: true })
    }, POLL_INTERVAL)
  }

  function beginEdit() {
    if (editDepth === 0) editBaseRevision = revision.value
    editDepth++
    editing.value = true
  }

  function endEdit() {
    if (editDepth === 0) return
    editDepth--
    if (editDepth > 0) return
    editBaseRevision = null
    editing.value = false
    if (pendingPoll && auth.isAuthenticated) {
      pendingPoll = false
      void load({ silent: true, force: true })
    }
  }

  function handleUnauthorized(message = '登录状态已失效，请重新登录') {
    stopPolling()
    invalidateSession()
    resetEditing()
    clearState()
    auth.expire()
    ElMessage.warning(message)
  }

  async function load(options: { silent?: boolean; force?: boolean } = {}): Promise<boolean> {
    if (!auth.isAuthenticated) return false
    const silent = Boolean(options.silent)
    if (editDepth > 0 && silent && !options.force) {
      pendingPoll = true
      return false
    }
    const owner = `${sessionSeq}:${sessionKey()}`
    if (loadingPromise && loadingOwner === owner) return loadingPromise
    if (loadingPromise && loadingOwner !== owner) loadingPromise = null
    const snapshot = { ...captureSession(), state: stateSeq }
    const ownerTag = owner
    const task = (async () => {
      if (silent) syncing.value = true
      else loading.value = true
      try {
        const bootstrap = await fetchBootstrapApi()
        // 旧会话响应（注销/切换账号）或已被更新命令响应覆盖的 bootstrap 一律丢弃。
        if (!isCurrentSession(snapshot) || snapshot.state !== stateSeq) return false
        if (editDepth > 0 && silent && !options.force) {
          pendingPoll = true
          return false
        }
        applyBootstrap(bootstrap)
        startPolling()
        return true
      } catch (error) {
        if (!isCurrentSession(snapshot)) return false
        if (error instanceof ApiError && error.status === 401) {
          handleUnauthorized()
          return false
        }
        if (snapshot.state !== stateSeq) return false
        const message = error instanceof Error ? error.message : '无法读取业务数据'
        syncError.value = message
        if (!loaded.value) failure.value = true
        if (!silent) ElMessage.error(message)
        if (auth.isAuthenticated) startPolling()
        return false
      } finally {
        if (isCurrentSession(snapshot)) {
          loading.value = false
          syncing.value = false
        }
      }
    })()
    loadingPromise = task
    loadingOwner = ownerTag
    try {
      return await task
    } finally {
      if (loadingPromise === task) {
        loadingPromise = null
        loadingOwner = ''
      }
    }
  }

  async function refresh(): Promise<boolean> {
    return load({ silent: true, force: true })
  }

  async function executeCommand<K extends BusinessCommandName>(
    name: K,
    args: BusinessCommandMap[K],
    options: { baseRevision?: Revision } = {}
  ): Promise<boolean> {
    if (!auth.isAuthenticated) {
      ElMessage.error('登录状态已失效，请重新登录')
      return false
    }
    const snapshot = captureSession()
    // 编辑会话内使用冻结的基准 revision（或调用方显式捕获的旧 revision），
    // 其他改动只会在服务端触发 409，不会被轮询悄悄推进后静默覆盖。
    const expectedRevision =
      options.baseRevision ??
      (editDepth > 0 && editBaseRevision !== null ? editBaseRevision : revision.value)
    try {
      const result = await sendCommandApi(name, args, expectedRevision)
      // 请求期间已注销或切换账号：丢弃响应，不能用旧 bootstrap 重建身份。
      if (!isCurrentSession(snapshot)) return false
      const bootstrap = asBootstrap(result)
      if (bootstrap) {
        applyBootstrap(bootstrap)
      } else {
        if (result && typeof result === 'object' && 'revision' in result) {
          const nextRevision = (result as { revision?: unknown }).revision
          if (typeof nextRevision === 'number' || typeof nextRevision === 'string') {
            revision.value = nextRevision
            if (editDepth > 0) editBaseRevision = nextRevision
          }
        }
        await load({ silent: true, force: true })
      }
      if (name === 'resetDemoData') resetCount.value++
      startPolling()
      return true
    } catch (error) {
      if (!isCurrentSession(snapshot)) return false
      if (error instanceof ApiError) {
        if (error.status === 401) {
          handleUnauthorized()
          return false
        }
        if (error.status === 409) {
          conflictCount.value++
          await load({ silent: true, force: true })
          ElMessage.warning({
            message: error.message || '数据已被其他用户更新，已刷新为最新数据，请确认后重试',
            duration: 5000,
            showClose: true
          })
          return false
        }
        const payload = error.payload as Record<string, unknown> | undefined
        if (payload?.error === 'unknown_command') {
          ElMessage.error('当前后台 API 版本不支持此操作。请同步更新后台与 API 服务后重试；本次修改未保存。')
        } else {
          ElMessage.error(error.message)
        }
        return false
      }
      ElMessage.error('网络异常，操作结果未确认，已尝试刷新最新数据')
      await load({ silent: true, force: true })
      return false
    }
  }

  function runCommand<K extends BusinessCommandName>(
    name: K,
    args: BusinessCommandMap[K],
    options: { baseRevision?: Revision } = {}
  ): Promise<boolean> {
    const enqueued = captureSession()
    const task = commandQueue.then(() => {
      // 队列中等待期间已注销/切换账号时不再以新会话发送旧操作。
      if (!isCurrentSession(enqueued)) return false
      return executeCommand(name, args, options)
    })
    commandQueue = task.catch(() => undefined)
    return task
  }

  async function logout(): Promise<void> {
    stopPolling()
    // 先使会话/在途请求失效并清空状态，避免注销期间返回的旧 bootstrap 重建身份。
    invalidateSession()
    resetEditing()
    clearState()
    await auth.logout()
  }

  return {
    data,
    people,
    byId,
    staff,
    staffById,
    actor,
    isPlatform,
    canViewRecords,
    canManageRecords,
    alerts,
    tasks,
    notifications,
    questionnaires,
    screenData,
    revision,
    failure,
    loading,
    loaded,
    syncing,
    syncError,
    lastSyncedAt,
    resetCount,
    conflictCount,
    editing,
    load,
    refresh,
    beginEdit,
    endEdit,
    runCommand,
    logout,
    startPolling,
    stopPolling
  }
})
