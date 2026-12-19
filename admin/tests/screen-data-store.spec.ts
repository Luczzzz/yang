import assert from 'node:assert/strict'
import { test } from 'node:test'
import axios from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { emptyScreenData } from '../src/business/screen-data'

const adminActor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }

let handler: (config: any) => { data: unknown; status?: number } = () => ({ data: {} })

axios.defaults.adapter = async (config: any) => {
  const result = handler(config)
  return {
    data: result.data,
    status: result.status ?? 200,
    statusText: 'OK',
    headers: {},
    config
  }
}

function rawBootstrap(screenData: unknown, revision = 7) {
  return {
    actor: adminActor,
    data: [],
    alerts: [],
    tasks: [],
    notifications: [],
    staff: [],
    questionnaires: { versions: [], rounds: [], responses: [], batches: [] },
    screenData,
    revision
  }
}

test('store 应用、命令更新与清空基础数据状态', async () => {
  let commandBody: any = null
  const screenData = {
    values: { 'basic.totalWcn': 310000 },
    updatedAt: '2026-12-19 10:00',
    updatedBy: { id: 'admin-1', name: '平台管理员' },
    batches: []
  }
  const updatedScreenData = {
    values: { 'basic.totalWcn': 320000 },
    updatedAt: '2026-12-19 10:05',
    updatedBy: { id: 'admin-1', name: '平台管理员' },
    batches: [
      {
        id: 'DR-9',
        type: '基础数据',
        fileName: '基础数据.xlsx',
        importedAt: '2026-12-19 10:05',
        importedBy: { id: 'admin-1', name: '平台管理员' },
        totalRows: 1,
        importedCount: 1,
        skippedCount: 0,
        errorCount: 0
      }
    ]
  }
  handler = (config) => {
    if (config.url === '/api/business/bootstrap') {
      return { data: rawBootstrap(screenData) }
    }
    if (config.url === '/api/business/commands') {
      commandBody = JSON.parse(String(config.data ?? '{}'))
      return { data: rawBootstrap(updatedScreenData, 8) }
    }
    if (config.url === '/api/auth/logout') return { data: { ok: true } }
    return { data: {} }
  }

  setActivePinia(createPinia())
  const { useBusiness } = await import('../src/business/store')
  const { useAuthStore } = await import('../src/store/modules/auth')
  const auth = useAuthStore()
  auth.setActor(adminActor as any)
  const store = useBusiness()
  assert.deepEqual(store.screenData, emptyScreenData())

  await store.load()
  assert.deepEqual(store.screenData.values, { 'basic.totalWcn': 310000 })
  assert.equal(store.screenData.updatedAt, '2026-12-19 10:00')
  assert.equal(store.screenData.updatedBy?.id, 'admin-1')

  store.beginEdit()
  const saved = await store.runCommand('saveScreenData', {
    input: { rows: [{ key: 'basic.totalWcn', value: 320000 }] }
  })
  store.endEdit()
  assert.equal(saved, true)
  assert.equal(commandBody.name, 'saveScreenData')
  assert.deepEqual(commandBody.args, { input: { rows: [{ key: 'basic.totalWcn', value: 320000 }] } })
  assert.equal(commandBody.expectedRevision, 7)
  assert.deepEqual(store.screenData.values, { 'basic.totalWcn': 320000 })
  assert.equal(store.screenData.batches.length, 1)
  assert.equal(store.revision, 8)

  const imported = await store.runCommand(
    'importScreenData',
    { input: { rows: [{ key: 'basic.totalWcn', value: 330000 }], fileName: '基础数据.xlsx' } },
    { baseRevision: 8 }
  )
  assert.equal(imported, true)
  assert.equal(commandBody.name, 'importScreenData')
  assert.deepEqual(commandBody.args, {
    input: { rows: [{ key: 'basic.totalWcn', value: 330000 }], fileName: '基础数据.xlsx' }
  })
  assert.equal(commandBody.expectedRevision, 8)

  await store.logout()
  assert.deepEqual(store.screenData, emptyScreenData())
})
