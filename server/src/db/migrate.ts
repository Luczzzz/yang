import { createConnection } from 'mysql2/promise'
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { Config } from '../config.ts'
import { createPool, mysqlConnectionOptions } from './pool.ts'
import type { DbPool } from './pool.ts'

const defaultMigrationsDir = fileURLToPath(new URL('../../migrations/', import.meta.url))

export function migrationStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.replace(/--.*$/gm, '').trim().length > 0)
}

export async function ensureDatabase(config: Config) {
  const conn = await createConnection({
    ...mysqlConnectionOptions(config),
    multipleStatements: false
  })
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${config.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    )
  } catch (error) {
    // 账号没有 CREATE DATABASE 权限时，若目标数据库已由管理员创建则继续。
    const fallback = await createConnection({
      ...mysqlConnectionOptions(config),
      database: config.db.database
    })
    try {
      await fallback.query('SELECT 1')
    } finally {
      await fallback.end()
    }
    const code = (error as { code?: string }).code
    if (code !== 'ER_DBACCESS_DENIED_ERROR' && code !== 'ER_ACCESS_DENIED_ERROR') throw error
  } finally {
    await conn.end()
  }
}

export async function runMigrations(
  config: Config,
  options: { pool?: DbPool; migrationsDir?: string } = {}
) {
  const dir = options.migrationsDir ?? defaultMigrationsDir
  const ownsPool = !options.pool
  const pool = options.pool ?? createPool(config)
  const files = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort()
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(128) NOT NULL,
        applied_at DATETIME(3) NOT NULL,
        PRIMARY KEY (version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)
    for (const file of files) {
      const [rows] = await pool.query('SELECT version FROM schema_migrations WHERE version = ?', [file])
      if (Array.isArray(rows) && rows.length > 0) continue
      const sql = await readFile(`${dir}/${file}`, 'utf8')
      const conn = await pool.getConnection()
      try {
        for (const statement of migrationStatements(sql)) {
          await conn.query(statement)
        }
        await conn.query('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [file, new Date()])
      } finally {
        conn.release()
      }
    }
  } finally {
    if (ownsPool) await pool.end()
  }
}
