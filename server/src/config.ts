import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export type SameSite = 'Lax' | 'Strict'

export type Config = {
  env: 'development' | 'production' | 'test'
  host: string
  port: number
  timezone: string
  db: {
    host: string
    port: number
    user: string
    password: string
    database: string
    connectionLimit: number
    sslCa?: string
    allowPublicKeyRetrieval: boolean
  }
  cookies: {
    sessionName: string
    csrfName: string
    secure: boolean
    sameSite: SameSite
    sessionTtlMinutes: number
  }
  allowedOrigins: string[]
  trustProxy: boolean
  trustedProxies: string[]
  login: {
    ipMaxFailures: number
    windowMinutes: number
    lockMinutes: number
  }
  backupDir: string
  bodyLimitBytes: number
}

function bool(value: string | undefined, fallback: boolean) {
  if (value === undefined || value === '') return fallback
  if (['1', 'true', 'yes', 'on'].includes(value.toLowerCase())) return true
  if (['0', 'false', 'no', 'off'].includes(value.toLowerCase())) return false
  return fallback
}

function int(value: string | undefined, fallback: number, min: number, max: number) {
  if (!value) return fallback
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`配置值无效：${value}`)
  }
  return parsed
}

function required(env: NodeJS.ProcessEnv, name: string) {
  const value = env[name]
  if (!value) throw new Error(`缺少必需环境变量：${name}`)
  return value
}

function databaseName(value: string) {
  if (!/^[A-Za-z0-9_]{1,64}$/.test(value)) throw new Error('数据库名称只能包含字母、数字和下划线')
  return value
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const nodeEnv = env.NODE_ENV === 'production' ? 'production' : env.NODE_ENV === 'test' ? 'test' : 'development'
  const sameSite: SameSite = env.YM_COOKIE_SAMESITE === 'Strict' ? 'Strict' : 'Lax'
  const timezone = env.YM_TIMEZONE || 'Asia/Shanghai'
  // 安全默认：Secure Cookie 始终开启；仅本地 HTTP 联调时显式设置 YM_COOKIE_SECURE=false。
  const secureDefault = true
  return {
    env: nodeEnv,
    host: env.YM_HOST || '127.0.0.1',
    port: int(env.YM_PORT, 8787, 1, 65535),
    timezone,
    db: {
      host: env.YM_DB_HOST || '127.0.0.1',
      port: int(env.YM_DB_PORT, 3306, 1, 65535),
      user: required(env, 'YM_DB_USER'),
      password: env.YM_DB_PASSWORD ?? '',
      database: databaseName(env.YM_DB_NAME || 'yangguang_mumiao'),
      connectionLimit: int(env.YM_DB_POOL_SIZE, 10, 1, 50),
      ...(env.YM_DB_SSL_CA?.trim() ? { sslCa: env.YM_DB_SSL_CA.trim() } : {}),
      // 仅显式开关时允许非 TLS 的 caching_sha2_password RSA 公钥获取；不要作为生产默认。
      allowPublicKeyRetrieval: bool(env.YM_DB_ALLOW_PUBLIC_KEY_RETRIEVAL, false)
    },
    cookies: {
      sessionName: env.YM_COOKIE_NAME || 'ym_session',
      csrfName: env.YM_CSRF_COOKIE || 'ym_csrf',
      secure: bool(env.YM_COOKIE_SECURE, secureDefault),
      sameSite,
      sessionTtlMinutes: int(env.YM_SESSION_TTL_MINUTES, 720, 5, 60 * 24 * 14)
    },
    allowedOrigins: (env.YM_ALLOWED_ORIGINS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    // 仅当请求来自可信代理（默认本机回环）时才信任反向代理覆盖的客户端地址头。
    trustProxy: bool(env.YM_TRUST_PROXY, false),
    trustedProxies: (env.YM_TRUSTED_PROXIES || '127.0.0.1,::1,::ffff:127.0.0.1')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    login: {
      ipMaxFailures: int(env.YM_LOGIN_IP_MAX_FAILURES, 20, 1, 500),
      windowMinutes: int(env.YM_LOGIN_WINDOW_MINUTES, 15, 1, 1440),
      lockMinutes: int(env.YM_LOGIN_LOCK_MINUTES, 15, 1, 1440)
    },
    backupDir: env.YM_BACKUP_DIR || fileURLToPath(new URL('../backups/', import.meta.url)),
    bodyLimitBytes: int(env.YM_BODY_LIMIT_BYTES, 2 * 1024 * 1024, 1024, 20 * 1024 * 1024)
  }
}

export function applyTimezone(config: Config) {
  try {
    Intl.DateTimeFormat('zh-CN', { timeZone: config.timezone }).format(new Date())
  } catch {
    throw new Error(`无效时区：${config.timezone}`)
  }
  process.env.TZ = config.timezone
}

export function loadLocalEnv() {
  const file = fileURLToPath(new URL('../.env', import.meta.url))
  if (existsSync(file)) {
    process.loadEnvFile(file)
  }
}
