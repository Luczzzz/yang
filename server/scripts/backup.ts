import { applyTimezone, loadConfig, loadLocalEnv } from '../src/config.ts'
import { createPool } from '../src/db/pool.ts'
import { loadSnapshot } from '../src/business/repository.ts'
import { writeBusinessBackup } from '../src/business/backup.ts'

loadLocalEnv()
const config = loadConfig()
applyTimezone(config)
const pool = createPool(config)
try {
  const { db, meta } = await loadSnapshot(pool)
  if (!meta.initialized) throw new Error('业务数据尚未初始化')
  const path = await writeBusinessBackup(config, db, meta.revision, 'manual')
  process.stdout.write(`业务数据备份已写入：${path}（revision ${meta.revision}）\n`)
} finally {
  await pool.end()
}
process.exit(0)
