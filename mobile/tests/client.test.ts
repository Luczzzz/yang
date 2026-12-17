import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canUseForm, createMobileClient, validateDraft } from '../src/client.ts'
import type { Actor, TaskView } from '../../server/src/domain/workflow.ts'

const actor: Actor = { id: 'person-1', name: '责任人', role: 'responsible', unit: '县公安局' }
const task = {
  id: 'RW-1', title: '核实情况', requirements: '联系并反馈', unit: '县公安局',
  dueDate: '2026-04-10 18:00', state: '办理中', responses: [], requests: [], followUps: [], history: [],
  permissions: { canSubmitResponse: true, canRequestExtension: true, canAddFollowUp: false }
} as unknown as TaskView
const projection = (revision = 1, tasks = [task]) => ({ actor, tasks, revision })
function memoryStorage() {
  const data = new Map<string, string>()
  return {
    get length() { return data.size }, key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) }
  }
}

test('反馈、延期与追加跟进校验必填项并保留既有业务规则', () => {
  assert.equal(validateDraft('submitResponse', { result: '已完成' }, task), '请填写任务办理说明')
  assert.equal(validateDraft('submitResponse', { explanation: '核实完毕', result: '无法完成' }, task), '无法完成或不适用时，请填写原因')
  assert.equal(validateDraft('submitResponse', { explanation: '核实完毕', result: '已完成' }, task), '')
  assert.equal(validateDraft('requestExtension', { reason: '仍在核实', proposedDueDate: '2026-04-10T17:00' }, task), '申请截止时间须晚于当前截止时间')
  assert.equal(validateDraft('requestExtension', { reason: '仍在核实', proposedDueDate: '2026-04-12T17:00' }, task), '')
  assert.equal(validateDraft('addFollowUp', { note: ' ' }, task), '请填写后续进展')
})

test('责任人恢复会话后查看任务，并通过具名命令提交反馈进入待审核', async () => {
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url, init) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') return Response.json(projection())
    assert.equal(url, '/api/business/commands')
    assert.equal(new Headers(init?.headers).get('X-CSRF-Token'), 'csrf')
    assert.deepEqual(JSON.parse(String(init?.body)), {
      name: 'submitResponse', args: { taskId: 'RW-1', input: { explanation: '已联系核实', result: '已完成' } }, expectedRevision: 1
    })
    return Response.json(projection(2, [{ ...task, state: '待审核', permissions: { ...task.permissions, canSubmitResponse: false } }]))
  } })
  await client.restore()
  assert.equal(client.state.actor?.id, 'person-1')
  client.openForm('RW-1', 'submitResponse')
  client.saveDraft({ explanation: '已联系核实', result: '已完成' })
  assert.equal(await client.submit(), true)
  assert.equal(client.state.tasks[0].state, '待审核')
  assert.equal(client.state.form, null)
})

test('误刷新后恢复草稿，不同账号隔离，主动退出清除当前账号草稿', async () => {
  const storage = memoryStorage()
  let currentActor = actor
  const fetcher: typeof fetch = async (url) => Response.json(url === '/api/auth/me'
    ? { actor: currentActor, csrfToken: 'csrf' }
    : url === '/api/auth/logout' ? { ok: true } : { ...projection(), actor: currentActor })
  const first = createMobileClient({ storage, fetch: fetcher })
  await first.restore(); first.openForm('RW-1', 'submitResponse')
  first.saveDraft({ explanation: '未提交的办理说明', result: '已完成' })
  const refreshed = createMobileClient({ storage, fetch: fetcher })
  await refreshed.restore(); refreshed.openForm('RW-1', 'submitResponse')
  assert.equal(refreshed.state.form?.draft.explanation, '未提交的办理说明')
  currentActor = { ...actor, id: 'person-2' }
  const other = createMobileClient({ storage, fetch: fetcher })
  await other.restore(); other.openForm('RW-1', 'submitResponse')
  assert.equal(other.state.form?.draft.explanation, undefined)
  currentActor = actor
  await refreshed.logout()
  const again = createMobileClient({ storage, fetch: fetcher })
  await again.restore(); again.openForm('RW-1', 'submitResponse')
  assert.equal(again.state.form?.draft.explanation, undefined)
})

test('退出时网络不可用会明确失败，保留会话和草稿供重试', async () => {
  const storage = memoryStorage()
  let online = true
  const client = createMobileClient({ storage, fetch: async (url) => {
    if (url === '/api/auth/me') {
      if (!online) throw new TypeError('network')
      return Response.json({ actor, csrfToken: 'csrf' })
    }
    return Response.json(projection())
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse')
  client.saveDraft({ explanation: '保留内容', result: '已完成' })
  online = false; await client.logout()
  assert.equal(client.state.actor?.id, 'person-1')
  assert.match(client.state.error, /退出失败/)
  online = true; await client.logout()
  assert.equal(client.state.actor, null)
  assert.equal(storage.length, 0)
})

test('轮询成功不会清除提交、冲突或校验提示', async () => {
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    return Response.json(projection())
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse')
  assert.equal(await client.submit(), false)
  assert.equal(client.state.error, '请填写任务办理说明')
  await client.refresh()
  assert.equal(client.state.error, '请填写任务办理说明')
})

test('首次访问未登录时显示普通登录页而不是会话过期警告', async () => {
  const client = createMobileClient({ storage: memoryStorage(), fetch: async () => Response.json({}, { status: 401 }) })
  await client.restore()
  assert.equal(client.state.actor, null)
  assert.equal(client.state.error, '')
})

test('过期会话只有存在同一账号的非空草稿时才提示草稿已保留', async () => {
  const storage = memoryStorage()
  const actorPrefix = 'ym-mobile-draft:person-1:'
  storage.setItem('ym-mobile-last-actor', 'person-1')
  storage.setItem(`${actorPrefix}RW-empty:submitResponse`, JSON.stringify({ draft: {} }))
  const client = createMobileClient({ storage, fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    return Response.json(projection())
  } })
  await client.restore()
  client.openForm('RW-1', 'submitResponse')
  client.saveDraft({ explanation: '本账号可恢复内容' })
  const expired = createMobileClient({ storage, fetch: async () => Response.json({}, { status: 401 }) })
  await expired.restore()
  assert.match(expired.state.error, /未提交内容已保留/)
  const emptyOnlyStorage = memoryStorage()
  emptyOnlyStorage.setItem('ym-mobile-last-actor', 'person-1')
  emptyOnlyStorage.setItem('ym-mobile-draft:person-1:RW-1:submitResponse', JSON.stringify({ draft: { explanation: '   ' } }))
  const emptyOnly = createMobileClient({ storage: emptyOnlyStorage, fetch: async () => Response.json({}, { status: 401 }) })
  await emptyOnly.restore()
  assert.doesNotMatch(emptyOnly.state.error, /未提交内容已保留/)
  const otherStorage = memoryStorage()
  otherStorage.setItem('ym-mobile-last-actor', 'person-1')
  otherStorage.setItem('ym-mobile-draft:person-2:RW-2:submitResponse', JSON.stringify({ draft: { explanation: '他人内容' } }))
  const other = createMobileClient({ storage: otherStorage, fetch: async () => Response.json({}, { status: 401 }) })
  await other.restore()
  assert.doesNotMatch(other.state.error, /未提交内容已保留/)
})

test('输入修复当前字段后，校验提示同步更新', async () => {
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    return Response.json(projection())
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse')
  assert.equal(await client.submit(), false)
  assert.equal(client.state.error, '请填写任务办理说明')
  client.saveDraft({ explanation: '已联系核实' })
  assert.equal(client.state.error, '请选择任务办理结果')
})

test('成功刷新清除先前的网络错误提示', async () => {
  let online = false
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') {
      if (!online) throw new TypeError('offline')
      return Response.json(projection(2))
    }
    return Response.json({})
  } })
  await client.restore()
  assert.match(client.state.error, /无法刷新任务/)
  online = true; await client.refresh()
  assert.equal(client.state.error, '')
})

test('退出时服务器已撤销会话，清理草稿且不显示会话失效警告', async () => {
  const storage = memoryStorage()
  const client = createMobileClient({ storage, fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') return Response.json(projection())
    return Response.json({}, { status: 401 })
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse'); client.saveDraft({ explanation: '草稿', result: '已完成' })
  await client.logout()
  assert.equal(client.state.actor, null)
  assert.equal(storage.length, 0)
})

test('并行刷新共用同一请求，编辑表单 revision 不被轮询推进', async () => {
  let releaseRefresh: (() => void) | undefined
  let bootstraps = 0
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') {
      if (++bootstraps === 1) return Response.json(projection(1))
      await new Promise<void>(resolve => { releaseRefresh = resolve })
      return Response.json(projection(2))
    }
    return Response.json(projection())
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse')
  const baseline = client.state.form?.revision
  const first = client.refresh(true)
  while (!releaseRefresh) await new Promise(resolve => setTimeout(resolve, 0))
  const second = client.refresh(true)
  releaseRefresh()
  await Promise.all([first, second])
  assert.equal(bootstraps, 2)
  assert.equal(client.state.revision, 2)
  assert.equal(client.state.form?.revision, baseline)
})

test('不确定提交核对时等待旧刷新并发起新的任务读取', async () => {
  let releaseOld: (() => void) | undefined
  let reads = 0, commands = 0
  const completed = { ...task, state: '已办结', permissions: { ...task.permissions, canAddFollowUp: true } } as TaskView
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') {
      reads++
      if (reads === 2) { await new Promise<void>(resolve => { releaseOld = resolve }); return Response.json(projection(1)) }
      return Response.json(projection(2, [{ ...completed, followUps: [{ id: 'GJ-1', note: '已保存', at: '2026-04-08 12:00', operator: actor }] }]))
    }
    commands++
    throw new TypeError('response lost')
  } })
  await client.restore(); client.openForm('RW-1', 'addFollowUp'); client.saveDraft({ note: '已保存' })
  const oldRefresh = client.refresh()
  while (!releaseOld) await new Promise(resolve => setTimeout(resolve, 0))
  const submit = client.submit()
  while (!client.state.busy) await new Promise(resolve => setTimeout(resolve, 0))
  releaseOld(); await Promise.all([oldRefresh, submit])
  assert.equal(reads, 3)
  assert.equal(client.state.tasks[0].followUps[0].note, '已保存')
  assert.equal(client.state.form?.verifiedRevision, 2)
  assert.equal(client.state.form?.uncertain, true)
  assert.equal(commands, 1)
})

test('结果不明时丢弃旧轮询结果，且核实失败时继续禁止重试', async () => {
  let releaseOld: (() => void) | undefined
  let reads = 0, writeAttempted = false, commands = 0
  const completed = { ...task, state: '已办结', permissions: { ...task.permissions, canAddFollowUp: true } } as TaskView
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') {
      reads++
      if (reads === 1) return Response.json(projection(1, [completed]))
      if (reads === 2) { await new Promise<void>(resolve => { releaseOld = resolve }); return Response.json(projection(1, [completed])) }
      return Response.json({ message: 'offline' }, { status: 503 })
    }
    writeAttempted = true; commands++
    throw new TypeError('response lost')
  } })
  await client.restore(); client.openForm('RW-1', 'addFollowUp'); client.saveDraft({ note: '可能已提交' })
  const stale = client.refresh()
  while (!releaseOld) await new Promise(resolve => setTimeout(resolve, 0))
  const submit = client.submit()
  while (!writeAttempted) await new Promise(resolve => setTimeout(resolve, 0))
  releaseOld(); await Promise.all([stale, submit])
  assert.equal(reads, 3)
  assert.equal(client.state.form?.verifiedRevision, undefined)
  assert.equal(client.state.form?.uncertain, true)
  assert.equal(commands, 1)
  assert.match(client.state.error, /暂停重复提交/)
})

test('浏览器拒绝访问 localStorage 时界面仍可更新并提示临时存储不可用', async () => {
  const storage = {
    get length(): number { throw new Error('blocked') },
    key: () => null, getItem: () => null, setItem: () => { throw new Error('blocked') }, removeItem: () => {}
  }
  const client = createMobileClient({ storage, fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    return Response.json(projection())
  } })
  await client.restore()
  client.openForm('RW-1', 'submitResponse')
  client.saveDraft({ explanation: '仍然可以继续填写' })
  assert.equal(client.state.form?.draft.explanation, '仍然可以继续填写')
  assert.match(client.state.storageWarning, /无法临时保存/)
  assert.deepEqual(client.savedDrafts(), [])
})

test('草稿列表可发现无权访问任务的残留内容并清除', async () => {
  const storage = memoryStorage()
  const client = createMobileClient({ storage, fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    return Response.json(projection())
  } })
  await client.restore()
  storage.setItem('ym-mobile-draft:person-1:RW-old:submitResponse', JSON.stringify({ draft: { explanation: '留存' } }))
  assert.deepEqual(client.savedDrafts(), [{ taskId: 'RW-old', kind: 'submitResponse' }])
  client.discardSavedDraft('RW-old', 'submitResponse')
  assert.deepEqual(client.savedDrafts(), [])
})

test('恢复较旧草稿使用当前 revision，且未成功刷新不能确认不确定提交', async () => {
  const storage = memoryStorage()
  storage.setItem('ym-mobile-draft:person-1:RW-1:submitResponse', JSON.stringify({
    taskId: 'RW-1', kind: 'submitResponse', draft: { explanation: '保留输入', result: '已完成' }, revision: 1, uncertain: true
  }))
  let calls = 0
  const client = createMobileClient({ storage, fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') { calls++; return Response.json(projection(2)) }
    return Response.json({ message: 'offline' }, { status: 503 })
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse')
  assert.equal(client.state.form?.revision, 2)
  assert.equal(client.state.form?.uncertain, true)
  client.confirmUncertainReviewed()
  assert.equal(client.state.form?.uncertain, true)
  assert.equal(calls, 1)
})

test('冲突后保留输入，刷新任务状态并只允许用户主动重试', async () => {
  let revision = 1
  let commands = 0
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url, init) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') return Response.json(projection(revision))
    commands++
    const body = JSON.parse(String(init?.body))
    if (commands === 1) { revision = 2; return Response.json({ message: '数据已变化' }, { status: 409 }) }
    assert.equal(body.expectedRevision, 2)
    return Response.json(projection(3))
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse')
  client.saveDraft({ explanation: '保留说明', result: '已完成' })
  assert.equal(await client.submit(), false)
  assert.equal(client.state.form?.draft.explanation, '保留说明')
  assert.equal(client.state.revision, 2)
  assert.equal(commands, 1)
  assert.equal(await client.submit(), true)
})

test('会话失效保留草稿，重新登录后恢复，提交期间阻止重复操作', async () => {
  let expired = true
  let commands = 0
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me' || url === '/api/auth/login') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') return Response.json(projection())
    commands++
    await new Promise(resolve => setTimeout(resolve, 5))
    return expired ? Response.json({}, { status: 401 }) : Response.json(projection(2))
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse')
  client.saveDraft({ explanation: '登录失效仍保留', result: '已完成' })
  const pending = client.submit()
  assert.equal(await client.submit(), false)
  assert.equal(await pending, false)
  assert.equal(commands, 1)
  assert.equal(client.state.actor, null)
  expired = false
  await client.login('person-1', 'password')
  client.openForm('RW-1', 'submitResponse')
  assert.equal(client.state.form?.draft.explanation, '登录失效仍保留')
})

test('任务被改派或撤销后，拒绝打开或提交旧责任人的表单', async () => {
  let taskState = { ...task, state: '办理中', assigneeId: 'person-1', permissions: { ...task.permissions } } as TaskView
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') return Response.json(projection(1, [taskState]))
    return Response.json({ ...projection(2, [{ ...taskState, state: '已撤销', permissions: { ...taskState.permissions, canSubmitResponse: false } }]), ok: true })
  } })
  await client.restore(); client.openForm('RW-1', 'submitResponse')
  assert.ok(client.state.form)
  taskState = { ...taskState, state: '已撤销', permissions: { ...taskState.permissions, canSubmitResponse: false } } as TaskView
  await client.refresh()
  assert.equal(await client.submit(), false)
  assert.equal(client.state.form?.taskId, 'RW-1')
  assert.equal(canUseForm(client.state.tasks[0], 'submitResponse'), false)
})

test('追加跟进响应丢失后先核实记录，禁止盲目重提造成重复', async () => {
  const completed = { ...task, state: '已办结', permissions: { ...task.permissions, canAddFollowUp: true } } as TaskView
  let committed = false
  let commands = 0
  const client = createMobileClient({ storage: memoryStorage(), fetch: async (url) => {
    if (url === '/api/auth/me') return Response.json({ actor, csrfToken: 'csrf' })
    if (url === '/api/business/bootstrap') return Response.json(projection(committed ? 2 : 1, [{
      ...completed, followUps: committed ? [{ id: 'GJ-1', note: '再次电话联系', operator: actor, at: '2026-04-08 12:00' }] : []
    }]))
    commands++; committed = true
    throw new TypeError('connection lost')
  } })
  await client.restore(); client.openForm('RW-1', 'addFollowUp'); client.saveDraft({ note: '再次电话联系' })
  assert.equal(await client.submit(), false)
  assert.equal(client.state.tasks[0].followUps.length, 1)
  await client.submit()
  assert.equal(commands, 1)
})
