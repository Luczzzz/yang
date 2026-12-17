import { readFileSync } from 'node:fs'
import mysql from 'mysql2/promise'
import type { ConnectionOptions } from 'mysql2'
import type { Config } from '../config.ts'

export type DbPool = mysql.Pool
export type DbConnection = mysql.PoolConnection

/**
 * 构造 mysql2 连接选项。
 * - 设置 YM_DB_SSL_CA 时强制使用 TLS 校验服务端（rejectUnauthorized: true，最低 TLS 1.2），
 *   解决 MySQL 8.4 默认 caching_sha2_password 在非 TLS 连接上索取 RSA 公钥的问题。
 * - YM_DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true 仅作为无 TLS 的本地联调显式开关，生产不使用。
 */
export function mysqlConnectionOptions(config: Config): ConnectionOptions {
  const options: ConnectionOptions = {
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    charset: 'utf8mb4',
    timezone: 'Z'
  }
  if (config.db.sslCa) {
    let ca: Buffer
    try {
      ca = readFileSync(config.db.sslCa)
    } catch (error) {
      throw new Error(
        `无法读取 YM_DB_SSL_CA 指定的 CA 文件（${config.db.sslCa}）：${
          error instanceof Error ? error.message : String(error)
        }`
      )
    }
    options.ssl = {
      ca,
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2'
    }
  }
  if (config.db.allowPublicKeyRetrieval) {
    options.allowPublicKeyRetrieval = true
  }
  return options
}

export function createPool(config: Config): DbPool {
  return mysql.createPool({
    ...mysqlConnectionOptions(config),
    database: config.db.database,
    waitForConnections: true,
    connectionLimit: config.db.connectionLimit,
    queueLimit: 0,
    multipleStatements: false
  })
}

export async function withTransaction<T>(
  pool: DbPool,
  fn: (conn: DbConnection) => Promise<T>
): Promise<T> {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (error) {
    try {
      await conn.rollback()
    } catch {
      // 忽略回滚失败，保留原始错误
    }
    throw error
  } finally {
    conn.release()
  }
}

export async function withReadSnapshot<T>(
  pool: DbPool,
  fn: (conn: DbConnection) => Promise<T>
): Promise<T> {
  const conn = await pool.getConnection()
  try {
    await conn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    await conn.query('START TRANSACTION READ ONLY')
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (error) {
    try {
      await conn.rollback()
    } catch {
      // 忽略回滚失败
    }
    throw error
  } finally {
    conn.release()
  }
}
