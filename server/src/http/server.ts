import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { Config } from '../config.ts'
import { createPool } from '../db/pool.ts'
import type { DbPool } from '../db/pool.ts'
import { AppError, forbidden } from '../errors.ts'
import { clientIp } from '../auth/rate-limit.ts'
import { applySecurityHeaders, sendJson } from './io.ts'
import { assertSameOrigin, type HttpContext } from './auth.ts'
import { handleLogin, handleLogout, handleMe } from './routes/auth.ts'
import {
  handleBootstrap,
  handleCommands,
  handleQuestionnaireImportPreview
} from './routes/business.ts'
import { handleScreenAlerts, handleScreenOverview } from './routes/screen.ts'
import {
  handleCreateAccount,
  handleListAccounts,
  handleResetAccountPassword,
  handleUpdateAccount
} from './routes/admin.ts'

const unsafeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function methodNotAllowed(allow: string[]) {
  const error = new AppError(405, 'method_not_allowed', '请求方法不被允许')
  error.details = { allow }
  return error
}

function pathName(url: URL) {
  const path = url.pathname.replace(/\/+$/, '')
  return path === '' ? '/' : path
}

async function route(ctx: HttpContext) {
  const method = (ctx.req.method ?? 'GET').toUpperCase()
  const path = pathName(ctx.url)
  const isRead = method === 'GET' || method === 'HEAD'

  if (path === '/api/health') {
    if (!isRead) throw methodNotAllowed(['GET', 'HEAD'])
    try {
      await ctx.pool.query('SELECT 1')
    } catch {
      throw new AppError(503, 'db_unavailable', '数据库不可用')
    }
    sendJson(ctx.res, 200, { ok: true, time: new Date().toISOString() })
    return
  }

  if (path === '/api/auth/login') {
    if (method !== 'POST') throw methodNotAllowed(['POST'])
    await handleLogin(ctx)
    return
  }
  if (path === '/api/auth/logout') {
    if (method !== 'POST') throw methodNotAllowed(['POST'])
    await handleLogout(ctx)
    return
  }
  if (path === '/api/auth/me') {
    if (!isRead) throw methodNotAllowed(['GET'])
    await handleMe(ctx)
    return
  }
  if (path === '/api/business/bootstrap') {
    if (!isRead) throw methodNotAllowed(['GET'])
    await handleBootstrap(ctx)
    return
  }
  if (path === '/api/business/commands') {
    if (method !== 'POST') throw methodNotAllowed(['POST'])
    await handleCommands(ctx)
    return
  }
  if (path === '/api/business/questionnaire-import/preview') {
    if (method !== 'POST') throw methodNotAllowed(['POST'])
    await handleQuestionnaireImportPreview(ctx)
    return
  }
  if (path === '/api/screen/overview') {
    if (!isRead) throw methodNotAllowed(['GET'])
    await handleScreenOverview(ctx)
    return
  }
  if (path === '/api/screen/alerts') {
    if (!isRead) throw methodNotAllowed(['GET'])
    await handleScreenAlerts(ctx)
    return
  }
  if (path === '/api/admin/accounts') {
    if (isRead) {
      await handleListAccounts(ctx)
      return
    }
    if (method === 'POST') {
      await handleCreateAccount(ctx)
      return
    }
    throw methodNotAllowed(['GET', 'POST'])
  }
  const resetMatch = path.match(/^\/api\/admin\/accounts\/([^/]+)\/(?:reset-password|password)$/)
  if (resetMatch) {
    if (method !== 'POST') throw methodNotAllowed(['POST'])
    await handleResetAccountPassword(ctx, resetMatch[1])
    return
  }
  const accountMatch = path.match(/^\/api\/admin\/accounts\/([^/]+)$/)
  if (accountMatch) {
    if (method !== 'PATCH') throw methodNotAllowed(['PATCH'])
    await handleUpdateAccount(ctx, accountMatch[1])
    return
  }
  throw new AppError(404, 'not_found', '接口不存在')
}

function errorPayload(error: AppError) {
  return {
    error: error.code,
    message: error.message,
    ...(error.details ?? {})
  }
}

export type ApiServer = {
  server: Server
  pool: DbPool
  close: () => Promise<void>
}

export function createApiServer(config: Config): ApiServer {
  const pool = createPool(config)
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const started = Date.now()
    const url = new URL(req.url ?? '/', 'http://internal.invalid')
    const ctx: HttpContext = {
      req,
      res,
      config,
      pool,
      url,
      ip: clientIp(req.headers, req.socket.remoteAddress, config)
    }
    applySecurityHeaders(res)
    const finish = () => {
      const method = (req.method ?? 'GET').toUpperCase()
      const duration = Date.now() - started
      // 不记录请求体、Cookie、密码或查询参数
      process.stdout.write(
        `${new Date().toISOString()} ${method} ${pathName(url)} ${res.statusCode} ${duration}ms\n`
      )
    }
    const run = async () => {
      const method = (req.method ?? 'GET').toUpperCase()
      if (unsafeMethods.has(method)) assertSameOrigin(ctx)
      await route(ctx)
    }
    run()
      .catch((error: unknown) => {
        const mapped =
          error instanceof AppError
            ? error
            : new AppError(500, 'internal_error', '服务器内部错误')
        if (!(error instanceof AppError)) {
          process.stderr.write(
            `${new Date().toISOString()} ERROR ${req.method} ${pathName(url)}: ${
              error instanceof Error ? error.message : String(error)
            }\n`
          )
        }
        if (res.headersSent) {
          res.destroy()
          return
        }
        const headers: Record<string, string> = {}
        if (mapped.status === 429 && typeof mapped.details?.retryAfterSeconds === 'number') {
          headers['Retry-After'] = String(mapped.details.retryAfterSeconds)
        }
        if (
          mapped.status === 405 &&
          Array.isArray(mapped.details?.allow) &&
          mapped.details.allow.length > 0
        ) {
          headers.Allow = (mapped.details.allow as string[]).join(', ')
        }
        sendJson(res, mapped.status, errorPayload(mapped), headers)
      })
      .finally(finish)
  })
  server.headersTimeout = 15000
  server.requestTimeout = 30000
  server.keepAliveTimeout = 5000

  return {
    server,
    pool,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
      await pool.end()
    }
  }
}

export { forbidden }
