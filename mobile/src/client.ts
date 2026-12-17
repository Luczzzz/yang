import type { Actor, TaskView } from '../../server/src/domain/workflow.ts'

export type FormKind = 'submitResponse' | 'requestExtension' | 'addFollowUp'
export type Draft = { explanation?: string; result?: string; reason?: string; proposedDueDate?: string; note?: string }
export type Projection = { actor: Actor; tasks: TaskView[]; revision: number }
type SavedForm = { taskId: string; kind: FormKind; draft: Draft; revision: number; uncertain?: boolean; verifiedRevision?: number }
export type MobileState = {
  actor: Actor | null; tasks: TaskView[]; revision: number; ready: boolean;
  busy: boolean; syncing: boolean; loaded: boolean; message: string; error: string;
  storageWarning: string; form: SavedForm | null
}
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>
type Options = { fetch: typeof fetch; storage: StoragePort; changed?: () => void }

class RequestError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

const permission = {
  submitResponse: 'canSubmitResponse', requestExtension: 'canRequestExtension', addFollowUp: 'canAddFollowUp'
} as const

export function canUseForm(task: TaskView | undefined, kind: FormKind): boolean {
  return Boolean(task?.permissions[permission[kind]])
}

export function validateDraft(kind: FormKind, draft: Draft, task: TaskView): string {
  if (kind === 'submitResponse') {
    if (!draft.explanation?.trim()) return '请填写任务办理说明'
    if (!['已完成', '无法完成', '不适用'].includes(draft.result ?? '')) return '请选择任务办理结果'
    if (draft.result !== '已完成' && !draft.reason?.trim()) return '无法完成或不适用时，请填写原因'
  } else if (kind === 'requestExtension') {
    if (!draft.reason?.trim()) return '请填写延期原因'
    if (!draft.proposedDueDate || !Number.isFinite(parseTime(draft.proposedDueDate))) return '请选择申请截止时间'
    if (parseTime(draft.proposedDueDate) <= parseTime(task.dueDate)) return '申请截止时间须晚于当前截止时间'
  } else if (!draft.note?.trim()) return '请填写后续进展'
  return ''
}

export function parseTime(value: string): number { return new Date(value.replace(' ', 'T')).getTime() }

export function createMobileClient(options: Options) {
  const state: MobileState = {
    actor: null, tasks: [], revision: 0, ready: false, busy: false, syncing: false,
    loaded: false, message: '', error: '', storageWarning: '', form: null
  }
  let csrf = ''
  let generation = 0
  let dataVersion = 0
  let refreshPromise: Promise<boolean> | null = null
  const notify = () => options.changed?.()
  const draftPrefix = (id: string) => `ym-mobile-draft:${encodeURIComponent(id)}:`
  const actorStorageKey = 'ym-mobile-last-actor'
  const draftKey = (actorId: string, taskId: string, kind: FormKind) => `${draftPrefix(actorId)}${encodeURIComponent(taskId)}:${kind}`
  const storageTry = <T>(action: () => T): T | undefined => {
    try { return action() } catch { state.storageWarning = '浏览器无法临时保存内容，请保持当前页面打开'; return undefined }
  }
  function hasNonEmptyDraft(draft: Draft | undefined): boolean {
    return Object.values(draft ?? {}).some(value => typeof value === 'string' && value.trim())
  }
  function hasSavedDraft(actorId: string): boolean {
    const prefix = draftPrefix(actorId)
    return storageTry(() => {
      for (let i = 0; i < options.storage.length; i++) {
        const key = options.storage.key(i)
        if (!key?.startsWith(prefix)) continue
        try {
          const saved = JSON.parse(options.storage.getItem(key) || '{}') as SavedForm
          if (hasNonEmptyDraft(saved.draft)) return true
        } catch { /* 损坏草稿不算可恢复内容 */ }
      }
      return false
    }) ?? false
  }
  function persist() {
    if (!state.actor || !state.form) return
    const { taskId, kind } = state.form
    storageTry(() => options.storage.setItem(draftKey(state.actor!.id, taskId, kind), JSON.stringify(state.form)))
  }
  async function request<T>(url: string, body?: unknown): Promise<T> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)
    try {
      const response = await options.fetch(url, {
        signal: controller.signal, method: body === undefined ? 'GET' : 'POST',
        credentials: 'same-origin', cache: 'no-store',
        headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      })
      const data = await response.json()
      if (!response.ok) throw new RequestError(response.status, data.message || ({
        401: '账号或密码错误，或登录状态已失效', 403: '当前操作未获授权，请刷新后重试',
        429: '登录尝试过于频繁，请稍后再试'
      }[response.status] ?? '请求失败，请稍后重试'))
      if (typeof data.csrfToken === 'string') csrf = data.csrfToken
      return data as T
    } finally { clearTimeout(timer) }
  }
  function apply(data: Projection) {
    state.actor = data.actor; state.tasks = data.tasks; state.revision = data.revision
    if (data.actor.role === 'responsible') storageTry(() => options.storage.setItem(actorStorageKey, data.actor.id))
    state.loaded = true; dataVersion++
  }
  function expire(message?: string, knownActorId?: string) {
    persist()
    const actorId = knownActorId || (state.actor?.role === 'responsible'
      ? state.actor.id
      : storageTry(() => options.storage.getItem(actorStorageKey) || ''))
    const draftsExist = Boolean(actorId && hasSavedDraft(actorId))
    generation++; dataVersion++
    state.actor = null; state.tasks = []; state.form = null; state.loaded = false; csrf = ''
    state.error = message ?? (draftsExist ? '登录状态已失效，请重新登录；未提交内容已保留' : '登录状态已失效，请重新登录')
  }
  function refresh(force = false, requireFresh = false): Promise<boolean> {
    if (!state.actor || state.actor.role !== 'responsible' || (state.busy && !force)) return Promise.resolve(false)
    if (refreshPromise) {
      if (!requireFresh) return refreshPromise
      if (state.form?.uncertain) {
        state.form.verifiedRevision = undefined
        persist()
      }
      dataVersion++
      const staleRead = refreshPromise
      return staleRead.then(() => refresh(force))
    }
    const epoch = generation, version = dataVersion, owner = state.actor.id
    state.syncing = true; notify()
    let pending: Promise<boolean>
    pending = (async () => {
      try {
        const data = await request<Projection>('/api/business/bootstrap')
        if (epoch !== generation || version !== dataVersion) return false
        if (data.actor.id !== owner || data.actor.role !== 'responsible') { expire('账号已在其他页面切换，请重新登录'); return false }
        apply(data)
        if (state.error === '无法刷新任务，请检查网络后重试；当前显示上次读取的内容') state.error = ''
        if (state.form?.uncertain) {
          state.form.verifiedRevision = data.revision
          persist()
        }
        return true
      } catch (error) {
        if (epoch !== generation) return false
        if (error instanceof RequestError && error.status === 401) expire()
        else state.error = '无法刷新任务，请检查网络后重试；当前显示上次读取的内容'
        return false
      } finally {
        state.syncing = false
        queueMicrotask(() => { if (refreshPromise === pending) refreshPromise = null })
        notify()
      }
    })()
    refreshPromise = pending
    return pending
  }
  async function restore() {
    if (state.busy) return
    const epoch = ++generation
    state.busy = true; state.error = ''; notify()
    try {
      const data = await request<{ actor: Actor }>('/api/auth/me')
      if (epoch !== generation) return
      state.actor = data.actor
      if (data.actor.role === 'responsible') {
        storageTry(() => options.storage.setItem(actorStorageKey, data.actor.id))
        await refresh(true)
      }
    } catch (error) {
      if (epoch !== generation) return
      if (error instanceof RequestError && error.status === 401) {
        const lastActor = storageTry(() => options.storage.getItem(actorStorageKey) || '')
        expire(lastActor ? undefined : '', lastActor || undefined)
      } else state.error = '无法连接服务，请检查网络后重试'
    } finally { state.ready = true; state.busy = false; notify() }
  }
  async function login(username: string, password: string) {
    if (state.busy) return false
    state.busy = true; state.error = ''; state.message = ''; const epoch = ++generation; notify()
    try {
      const data = await request<{ actor: Actor }>('/api/auth/login', { username, password })
      if (epoch !== generation) return false
      state.actor = data.actor; state.form = null; state.tasks = []; state.loaded = false
      if (data.actor.role === 'responsible') {
        storageTry(() => options.storage.setItem(actorStorageKey, data.actor.id))
        await refresh(true)
      }
      return true
    } catch (error) {
      state.error = error instanceof RequestError ? error.message : '网络异常，请检查连接后重新登录'
      return false
    } finally { state.ready = true; state.busy = false; notify() }
  }
  function openForm(taskId: string, kind: FormKind) {
    if (state.busy || !state.actor || state.actor.role !== 'responsible') return
    const task = state.tasks.find(item => item.id === taskId)
    if (!task || !canUseForm(task, kind)) return
    const raw = storageTry(() => options.storage.getItem(draftKey(state.actor!.id, taskId, kind)))
    let saved: Partial<SavedForm> = {}
    try { saved = JSON.parse(raw || '{}') ?? {} } catch { /* 损坏草稿从空表单开始 */ }
    const draft: Draft = {}
    for (const key of ['explanation', 'result', 'reason', 'proposedDueDate', 'note'] as const) {
      if (typeof saved.draft?.[key] === 'string') draft[key] = saved.draft[key]
    }
    state.form = { taskId, kind, draft, revision: state.revision, uncertain: saved.uncertain === true, verifiedRevision: undefined }
    state.error = ''; state.message = hasNonEmptyDraft(draft) ? '已恢复未提交内容，请核对后提交' : ''; notify()
  }
  function saveDraft(draft: Draft) {
    if (!state.form || !state.actor || state.busy) return
    const task = state.tasks.find(item => item.id === state.form?.taskId)
    const previousValidation = task ? validateDraft(state.form.kind, state.form.draft, task) : ''
    state.form.draft = { ...draft }
    if (task && previousValidation && state.error === previousValidation) state.error = validateDraft(state.form.kind, draft, task)
    if (state.error === '网络异常，尚未提交，请检查连接后重试') state.error = ''
    persist(); notify()
  }
  function closeForm() {
    if (state.busy) return
    persist()
    state.form = null
    state.error = ''
    notify()
  }
  function confirmUncertainReviewed() {
    if (!state.actor || !state.form || !state.form.uncertain || state.busy) return
    if (state.form.verifiedRevision !== state.revision) {
      state.error = '请先成功刷新任务与办理记录，再确认是否重试'
      notify()
      return
    }
    state.form.uncertain = false
    state.form.revision = state.revision
    persist()
    state.error = '已核对最新任务状态，可在确认允许操作后重新提交'
    notify()
  }
  function savedDrafts(): Array<{ taskId: string; kind: FormKind }> {
    if (!state.actor) return []
    const actorId = state.actor.id
    return storageTry(() => {
      const prefix = draftPrefix(actorId)
      const drafts: Array<{ taskId: string; kind: FormKind }> = []
      for (let i = 0; i < options.storage.length; i++) {
        const key = options.storage.key(i)
        if (!key?.startsWith(prefix)) continue
        const suffix = key.slice(prefix.length)
        const split = suffix.lastIndexOf(':')
        if (split < 0) continue
        const kind = suffix.slice(split + 1) as FormKind
        if (!['submitResponse', 'requestExtension', 'addFollowUp'].includes(kind)) continue
        try {
          const saved = JSON.parse(options.storage.getItem(key) || '{}') as SavedForm
          if (hasNonEmptyDraft(saved.draft)) drafts.push({ taskId: decodeURIComponent(suffix.slice(0, split)), kind })
        } catch { /* 略过损坏草稿 */ }
      }
      return drafts
    }) ?? []
  }
  function savedDraftKinds(taskId: string): FormKind[] {
    if (!state.actor) return []
    const kinds: FormKind[] = []
    for (const kind of ['submitResponse', 'requestExtension', 'addFollowUp'] as const) {
      const raw = storageTry(() => options.storage.getItem(draftKey(state.actor!.id, taskId, kind)))
      if (!raw) continue
      try {
        const saved = JSON.parse(raw) as SavedForm
        if (hasNonEmptyDraft(saved.draft)) kinds.push(kind)
      } catch { /* 略过损坏草稿 */ }
    }
    return kinds
  }
  function discardDraft() {
    if (!state.actor || !state.form || state.busy) return
    storageTry(() => options.storage.removeItem(draftKey(state.actor!.id, state.form!.taskId, state.form!.kind)))
    state.form = null; state.error = ''; notify()
  }
  function discardSavedDraft(taskId: string, kind: FormKind) {
    if (!state.actor || state.busy) return
    storageTry(() => options.storage.removeItem(draftKey(state.actor!.id, taskId, kind)))
    notify()
  }
  async function logout() {
    if (state.busy) return
    state.busy = true; state.error = ''; notify()
    try {
      const owner = state.actor?.id
      const data = await request<{ actor: Actor }>('/api/auth/me')
      if (data.actor.id !== owner) {
        if (owner) storageTry(() => {
          options.storage.removeItem(actorStorageKey)
          for (let i = options.storage.length - 1; i >= 0; i--) {
            const key = options.storage.key(i)
            if (key?.startsWith(draftPrefix(owner))) options.storage.removeItem(key)
          }
        })
        state.form = null
        expire('账号已切换，请重新登录')
        return
      }
      await request('/api/auth/logout', {})
      if (owner) storageTry(() => {
        options.storage.removeItem(actorStorageKey)
        for (let i = options.storage.length - 1; i >= 0; i--) {
          const key = options.storage.key(i)
          if (key?.startsWith(draftPrefix(owner))) options.storage.removeItem(key)
        }
      })
      generation++; dataVersion++; state.actor = null; state.tasks = []; state.form = null
      state.loaded = false; state.message = ''; csrf = ''
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        const owner = state.actor?.id
        if (owner) storageTry(() => {
          options.storage.removeItem(actorStorageKey)
          for (let i = options.storage.length - 1; i >= 0; i--) {
            const key = options.storage.key(i)
            if (key?.startsWith(draftPrefix(owner))) options.storage.removeItem(key)
          }
        })
        generation++; dataVersion++; state.actor = null; state.tasks = []; state.form = null
        state.loaded = false; state.message = ''; state.error = ''; csrf = ''
      } else state.error = '退出失败，请检查网络后重试'
    } finally { state.busy = false; notify() }
  }
  function inputFor(kind: FormKind, draft: Draft) {
    if (kind === 'addFollowUp') return { note: draft.note?.trim() }
    if (kind === 'requestExtension') return { reason: draft.reason?.trim(), proposedDueDate: draft.proposedDueDate?.replace('T', ' ') }
    return { explanation: draft.explanation?.trim(), result: draft.result, ...(draft.result === '已完成' ? {} : { reason: draft.reason?.trim() }) }
  }
  async function submit() {
    if (!state.form || !state.actor || state.busy) return false
    if (state.form.uncertain) { state.error = '上次提交结果尚未确认，请先核对最新办理记录；不要重复提交'; notify(); return false }
    const task = state.tasks.find(item => item.id === state.form!.taskId)
    if (!task || !canUseForm(task, state.form.kind)) { state.error = '任务状态或权限已变化，当前无法提交'; notify(); return false }
    const validation = validateDraft(state.form.kind, state.form.draft, task)
    if (validation) { state.error = validation; notify(); return false }
    const owner = state.actor.id, epoch = generation, form = state.form
    state.busy = true; state.error = ''; state.message = ''; notify()
    let sent = false
    try {
      // Cookie 可在其他页面被切换。发送写请求前核对身份，并刷新 CSRF。
      const me = await request<{ actor: Actor }>('/api/auth/me')
      if (epoch !== generation) return false
      if (me.actor.id !== owner || me.actor.role !== 'responsible') { expire('账号已在其他页面切换，请重新登录'); return false }
      form.uncertain = true; persist(); sent = true
      const data = await request<Projection>('/api/business/commands', {
        name: form.kind, args: { taskId: form.taskId, input: inputFor(form.kind, form.draft) }, expectedRevision: form.revision
      })
      if (epoch !== generation) return false
      if (data.actor.id !== owner) { expire('账号已切换，请重新登录'); return false }
      apply(data)
      storageTry(() => options.storage.removeItem(draftKey(owner, form.taskId, form.kind)))
      state.form = null; state.message = form.kind === 'submitResponse' ? '反馈已提交，等待审核' : form.kind === 'requestExtension' ? '延期申请已提交，等待审批' : '追加跟进已提交'
      return true
    } catch (error) {
      if (epoch !== generation) return false
      if (error instanceof RequestError) {
        form.uncertain = false; persist()
        if (error.status === 401) { expire(); return false }
        if (error.status === 409) {
          if (await refresh(true)) {
            form.revision = state.revision
            if (!canUseForm(state.tasks.find(item => item.id === form.taskId), form.kind)) form.uncertain = false
          }
          persist(); state.error = '任务数据已更新，已保留输入。请核对最新任务后再次提交'
        } else state.error = error.message
      } else if (sent) {
        await refresh(true, true)
        state.error = '网络异常，提交结果未确认。请查看最新办理记录；已保留输入并暂停重复提交'
      } else state.error = '网络异常，尚未提交，请检查连接后重试'
      return false
    } finally { state.busy = false; notify() }
  }
  return { state, restore, login, refresh, openForm, saveDraft, closeForm, discardDraft, discardSavedDraft, savedDrafts, savedDraftKinds, confirmUncertainReviewed, submit, logout }
}
