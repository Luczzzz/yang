import { applyTimezone, loadConfig, loadLocalEnv } from '../src/config.ts'
import { ensureDatabase, runMigrations } from '../src/db/migrate.ts'

try {
  loadLocalEnv()
  const config = loadConfig()
  applyTimezone(config)
  await ensureDatabase(config)
  await runMigrations(config)
  process.stdout.write(`数据库迁移完成：${config.db.host}:${config.db.port}/${config.db.database}\n`)
  process.exit(0)
} catch (error) {
  process.stderr.write(`迁移失败：${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
}
