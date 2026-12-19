import { applyTimezone, loadConfig, loadLocalEnv } from '../src/config.ts'
import { createPool, withTransaction } from '../src/db/pool.ts'
import { loadSnapshot, persistSnapshot } from '../src/business/repository.ts'
import { readBusinessBackup } from '../src/business/backup.ts'

function fileArg() {
  const index = process.argv.indexOf('--file')
  const value = index >= 0 ? process.argv[index + 1] : undefined
  if (!value) throw new Error('用法：node scripts/restore-business.ts --file <业务备份 JSON>')
  return value
}

async function main() {
  loadLocalEnv()
  const config = loadConfig()
  applyTimezone(config)
  const path = fileArg()
  const backup = await readBusinessBackup(path)
  const pool = createPool(config)
  try {
    const revision = await withTransaction(pool, async (conn) => {
      const { meta } = await loadSnapshot(conn, { forUpdate: true })
      const nextRevision = meta.initialized ? meta.revision + 1 : 1
      const db = {
        next: backup.next,
        rows: backup.rows,
        workflow: {
          alerts: backup.workflow.alerts,
          tasks: backup.workflow.tasks,
          notifications: backup.workflow.notifications,
          staff: backup.workflow.staff
        },
        ...(backup.screenData ? { screenData: backup.screenData } : {}),
        ...(backup.questionnaire ? { questionnaire: backup.questionnaire } : {})
      }
      await persistSnapshot(conn, db, { revision: nextRevision, initialized: true })
      return nextRevision
    })
    process.stdout.write(`业务数据已从备份恢复：${path}（新 revision ${revision}）；账号和会话未受影响\n`)
  } finally {
    await pool.end()
  }
}

main().catch((error) => {
  process.stderr.write(`恢复失败：${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
