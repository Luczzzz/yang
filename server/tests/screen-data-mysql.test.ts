import test from 'node:test'
import assert from 'node:assert/strict'
import { loadConfig, loadLocalEnv } from '../src/config.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { createPool } from '../src/db/pool.ts'
import { executeCommand, getBootstrap, seedBusinessData } from '../src/business/service.ts'
import { getScreenOverview } from '../src/screen/service.ts'
import type { Actor } from '../src/domain/workflow.ts'

// Explicit opt-in, and never permits targeting the application database.
test('MySQL：基础数据跨连接持久化，冲突及整批错误不写入', { skip: !process.env.YM_TEST_DB_NAME }, async () => {
  const name = process.env.YM_TEST_DB_NAME!
  assert.match(name, /^yang_test_[a-z0-9_]+$/)
  loadLocalEnv()
  const config = loadConfig({ ...process.env, YM_DB_NAME: name })
  await runMigrations(config)
  const pool = createPool(config)
  const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
  try {
    await seedBusinessData(pool)
    const before = await getBootstrap(pool, config, admin)
    const saved = await executeCommand(pool, config, admin, { name: 'importScreenData', expectedRevision: before.revision, args: { input: {
      fileName: 'integration.xlsx', rows: [{ key: 'basic.student', value: 4321 }]
    } } })
    const otherPool = createPool(config)
    try {
      const read = await getBootstrap(otherPool, config, admin)
      assert.equal(read.screenData.values['basic.student'], 4321)
      assert.equal(read.screenData.batches.at(-1)?.fileName, 'integration.xlsx')
      assert.equal((await getScreenOverview(otherPool)).manualData!.values['basic.student'], 4321)
      await assert.rejects(() => executeCommand(otherPool, config, admin, { name: 'saveScreenData', expectedRevision: before.revision, args: { input: { rows: [{ key: 'basic.student', value: 999 }] } } }), /其他用户修改/)
      await assert.rejects(() => executeCommand(otherPool, config, admin, { name: 'importScreenData', expectedRevision: saved.revision, args: { input: { rows: [{ key: 'basic.student', value: 999 }, { key: 'crime.total', value: 5 }] } } }), /不可人工维护/)
      const unchanged = await getBootstrap(otherPool, config, admin)
      assert.equal(unchanged.screenData.values['basic.student'], 4321)
      assert.equal(unchanged.revision, saved.revision)
    } finally { await otherPool.end() }
  } finally { await pool.end() }
})
