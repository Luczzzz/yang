import type { Database } from './model'
import { validate } from './model'
import { seed } from './seed'
import { validateWorkflow } from './workflow'
import { validateQuestionnaire } from './questionnaire'

const key = 'yangguang-mumiao:admin:v3'
export function repository(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  let snapshot: string | null
  function validateDatabase(db: Database) {
    if (!Number.isSafeInteger(db.next) || !Array.isArray(db.rows)) throw Error('数据格式错误')
    for (const row of db.rows as Array<{ kind?: string } & Record<string, unknown>>) {
      if (row.kind !== 'person' && row.kind !== 'activity' && row.kind !== 'visit')
        throw Error('仅支持重点人员、宣教活动和走访记录')
      validate(
        row as unknown as import('./model').Entry,
        db,
        row as unknown as import('./model').Entry
      )
    }
    validateWorkflow(db)
    validateQuestionnaire(db)
  }
  function commit(data: Database) {
    validateDatabase(data)
    const serialized = JSON.stringify(data)
    storage.setItem(key, serialized)
    snapshot = serialized
    return data
  }
  function load(): Database {
    snapshot = storage.getItem(key)
    if (snapshot === null) return commit(seed())
    const db: Database = JSON.parse(snapshot)
    validateDatabase(db)
    return db
  }
  function change(mutator: (db: Database) => void) {
    if (!snapshot || storage.getItem(key) !== snapshot)
      throw Error('本地数据已变化，请刷新页面后重试')
    const db: Database = JSON.parse(snapshot)
    mutator(db)
    return commit(db)
  }
  return { load, change, reset: () => commit(seed()) }
}
