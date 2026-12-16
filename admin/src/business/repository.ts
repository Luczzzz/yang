import type { Database } from './model'
import { validate } from './model'
import { seed } from './seed'
import { validateWorkflow } from './workflow'

const key = 'yangguang-mumiao:admin:v1'
export function repository(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  let snapshot: string | null
  function validateDatabase(db: Database) {
    if (!Number.isSafeInteger(db.next) || !Array.isArray(db.rows)) throw Error('数据格式错误')
    for (const row of db.rows) {
      validate(row, db, row)
      if (row.kind === 'alert' && !Array.isArray(row.logs)) throw Error('处置记录格式错误')
    }
    validateWorkflow(db)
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
