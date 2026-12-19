import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Config } from '../config.ts'
import type { Database } from '../domain/model.ts'
import type { QuestionnaireState } from '../domain/questionnaire.ts'
import { validateDatabase } from './repository.ts'

export const BUSINESS_BACKUP_FORMAT = 'yangguang-mumiao-business-backup-v1'

export type BusinessBackup = {
  format: typeof BUSINESS_BACKUP_FORMAT
  exportedAt: string
  revision: number
  next: number
  rows: Database['rows']
  workflow: NonNullable<Database['workflow']>
  questionnaire?: QuestionnaireState
  screenData?: Database['screenData']
}

export function businessBackupPayload(db: Database, revision: number): BusinessBackup {
  return {
    format: BUSINESS_BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    revision,
    next: db.next,
    rows: db.rows,
    workflow: db.workflow ?? { alerts: [], tasks: [], notifications: [], staff: [] },
    ...(db.screenData ? { screenData: db.screenData } : {}),
    ...(db.questionnaire ? { questionnaire: db.questionnaire } : {})
  }
}

export async function writeBusinessBackup(
  config: Config,
  db: Database,
  revision: number,
  prefix: 'reset' | 'manual' = 'manual'
): Promise<string> {
  await mkdir(config.backupDir, { recursive: true, mode: 0o700 })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = `business-${prefix}-${stamp}-r${revision}.json`
  const target = join(config.backupDir, filename)
  const temp = `${target}.tmp`
  const payload = JSON.stringify(businessBackupPayload(db, revision), null, 2)
  await writeFile(temp, payload, { encoding: 'utf8', mode: 0o600 })
  await chmod(temp, 0o600)
  await rename(temp, target)
  return target
}

export async function readBusinessBackup(path: string): Promise<BusinessBackup> {
  const raw = await readFile(path, 'utf8')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('备份文件不是有效的 JSON')
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('备份文件格式错误')
  const backup = parsed as Partial<BusinessBackup>
  if (backup.format !== BUSINESS_BACKUP_FORMAT) throw new Error('备份文件格式版本不匹配')
  const next = backup.next
  if (typeof next !== 'number' || !Number.isSafeInteger(next) || !Array.isArray(backup.rows)) {
    throw new Error('备份业务记录格式错误')
  }
  const workflow = backup.workflow
  if (
    !workflow ||
    !Array.isArray(workflow.alerts) ||
    !Array.isArray(workflow.tasks) ||
    !Array.isArray(workflow.notifications) ||
    !Array.isArray(workflow.staff)
  ) {
    throw new Error('备份工作流数据格式错误')
  }
  const db: Database = {
    next,
    rows: backup.rows,
    workflow: {
      alerts: workflow.alerts,
      tasks: workflow.tasks,
      notifications: workflow.notifications,
      staff: workflow.staff
    },
    ...(backup.screenData ? { screenData: backup.screenData } : {}),
    ...(backup.questionnaire ? { questionnaire: backup.questionnaire } : {})
  }
  validateDatabase(db)
  return {
    format: BUSINESS_BACKUP_FORMAT,
    exportedAt: typeof backup.exportedAt === 'string' ? backup.exportedAt : new Date().toISOString(),
    revision: typeof backup.revision === 'number' ? backup.revision : 0,
    next: db.next,
    rows: db.rows,
    workflow: db.workflow!,
    ...(db.screenData ? { screenData: db.screenData } : {}),
    ...(db.questionnaire ? { questionnaire: db.questionnaire } : {})
  }
}
