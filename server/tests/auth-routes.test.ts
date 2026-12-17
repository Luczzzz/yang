import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { AppError } from '../src/errors.ts'
import { sha256Hex } from '../src/auth/tokens.ts'
import { hashPassword } from '../src/auth/password.ts'
import type { HttpContext } from '../src/http/auth.ts'
import { handleLogin, handleLogout, handleMe } from '../src/http/routes/auth.ts'
import { testConfig } from './helpers.ts'

type QueryCall = { sql: string; params: unknown[] }

type SessionFixture = {
  token_hash: string
  csrf_hash: string
  expires_at: Date
  last_seen_at: Date
  account_id: number
  username: string
  display_name: string
  role: 'platform_admin' | 'unit_admin' | 'responsible'
  unit: string | null
  staff_id: string
  password_hash: string
  active: number
  created_at: Date
  updated_at: Date
  last_login_at: Date | null
  password_changed_at: Date | null
}

type FakePoolState = {
  sessions: SessionFixture[]
  account: SessionFixture | null
  queries: QueryCall[]
}

function fakePool(state: FakePoolState): HttpContext['pool'] {
  const query = async (sql: string, params: unknown[] = []) => {
    state.queries.push({ sql, params })
    if (/FROM sessions s\s+JOIN accounts a/i.test(sql)) {
      const tokenHash = params[0]
      const found = state.sessions.find((row) => row.token_hash === tokenHash)
      return [found ? [found] : []]
    }
    if (/FROM accounts WHERE username = \?/i.test(sql)) {
      const username = params[0]
      return [state.account && state.account.username === username ? [state.account] : []]
    }
    if (/FROM login_attempts/i.test(sql)) {
      return [[{ total: 0, first_at: null }]]
    }
    return [{ affectedRows: 1, insertId: 1 }]
  }
  return { query } as unknown as HttpContext['pool']
}

function makeRes(method = 'POST') {
  const headers = new Map<string, unknown>()
  let body = ''
  const res = {
    statusCode: 200,
    headersSent: false,
    req: { method },
    setHeader(name: string, value: unknown) {
      headers.set(name.toLowerCase(), value)
    },
    end(chunk?: string) {
      if (chunk) body = chunk
      res.headersSent = true
    }
  }
  return {
    res: res as unknown as HttpContext['res'],
    headers,
    get body() {
      return body
    }
  }
}

function makeContext(options: {
  method?: string
  headers?: Record<string, string>
  body?: string
  state: FakePoolState
}) {
  const config = testConfig()
  const resWrap = makeRes(options.method ?? 'GET')
  const reqHeaders: Record<string, string> = {
    ...(options.headers ?? {})
  }
  if (options.body !== undefined) reqHeaders['content-type'] = 'application/json'
  const req = Readable.from(
    options.body === undefined ? [] : [Buffer.from(options.body)]
  ) as unknown as HttpContext['req']
  req.headers = reqHeaders
  req.method = options.method ?? 'GET'
  const ctx: HttpContext = {
    req,
    res: resWrap.res,
    config,
    pool: fakePool(options.state),
    url: new URL('https://demo.example.test/api/auth/login'),
    ip: '203.0.113.10'
  }
  return { ctx, res: resWrap, config }
}

function serializedCookieValue(cookie: string, name: string): string | null {
  const prefix = `${name}=`
  const first = cookie.split(';')[0]?.trim() ?? ''
  return first.startsWith(prefix) ? first.slice(prefix.length) : null
}

function baseSession(overrides: Partial<SessionFixture> = {}): SessionFixture {
  const now = new Date()
  return {
    token_hash: sha256Hex('session-token-value-0123456789abcdef'),
    csrf_hash: sha256Hex('csrf-token-value'),
    expires_at: new Date(now.getTime() + 3600_000),
    last_seen_at: now,
    account_id: 1,
    username: 'admin-1',
    display_name: '平台管理员',
    role: 'platform_admin',
    unit: null,
    staff_id: 'admin-1',
    password_hash: 'unused',
    active: 1,
    created_at: now,
    updated_at: now,
    last_login_at: null,
    password_changed_at: null,
    ...overrides
  }
}

const SESSION_TOKEN = 'session-token-value-0123456789abcdef'
const CSRF_TOKEN = 'csrf-token-value'

test('logout without a session clears both cookies and does not touch sessions', async () => {
  const state: FakePoolState = { sessions: [], account: null, queries: [] }
  const { ctx, res, config } = makeContext({
    method: 'POST',
    headers: { host: 'demo.example.test' },
    state
  })
  await handleLogout(ctx)
  const cookies = res.headers.get('set-cookie') as string[]
  assert.equal(cookies.length, 2)
  assert.match(cookies[0], new RegExp(`^${config.cookies.sessionName}=;`))
  assert.match(cookies[0], /Max-Age=0/)
  assert.match(cookies[1], new RegExp(`^${config.cookies.csrfName}=;`))
  assert.equal(state.queries.some((call) => /revoked_at/i.test(call.sql)), false)
  assert.deepEqual(JSON.parse(res.body), { ok: true })
})

test('logout with a valid session requires CSRF and only revokes when it matches', async () => {
  const blockedState: FakePoolState = {
    sessions: [baseSession()],
    account: null,
    queries: []
  }
  const blocked = makeContext({
    method: 'POST',
    headers: { cookie: `ym_session=${SESSION_TOKEN}`, host: 'demo.example.test' },
    state: blockedState
  })
  await assert.rejects(
    () => handleLogout(blocked.ctx),
    (error: unknown) => error instanceof AppError && error.status === 403 && error.code === 'csrf_failed'
  )
  assert.equal(
    blockedState.queries.some((call) => /SET revoked_at/i.test(call.sql)),
    false
  )

  const allowedState: FakePoolState = {
    sessions: [baseSession()],
    account: null,
    queries: []
  }
  const allowed = makeContext({
    method: 'POST',
    headers: {
      cookie: `ym_session=${SESSION_TOKEN}; ym_csrf=${CSRF_TOKEN}`,
      'x-csrf-token': CSRF_TOKEN,
      host: 'demo.example.test'
    },
    state: allowedState
  })
  await handleLogout(allowed.ctx)
  const revoke = allowedState.queries.find((call) => /SET revoked_at/i.test(call.sql))
  assert.ok(revoke, 'logout should revoke the session row')
  assert.equal(revoke!.params[1], sha256Hex(SESSION_TOKEN))
  const cookies = allowed.res.headers.get('set-cookie') as string[]
  assert.equal(cookies.length, 2)
  assert.deepEqual(JSON.parse(allowed.res.body), { ok: true })
})

test('/api/auth/me rotates the CSRF cookie when missing and returns it', async () => {
  const state: FakePoolState = { sessions: [baseSession()], account: null, queries: [] }
  const { ctx, res } = makeContext({
    method: 'GET',
    headers: { cookie: `ym_session=${SESSION_TOKEN}` },
    state
  })
  await handleMe(ctx)
  const payload = JSON.parse(res.body)
  assert.equal(payload.authenticated, true)
  assert.equal(payload.actor.id, 'admin-1')
  assert.equal(typeof payload.csrfToken, 'string')
  assert.notEqual(payload.csrfToken, CSRF_TOKEN)
  const update = state.queries.find((call) => /SET csrf_hash = \?/i.test(call.sql))
  assert.ok(update, 'missing CSRF cookie should rotate the stored csrf_hash')
  assert.equal(update!.params[0], sha256Hex(payload.csrfToken))
  const cookies = res.headers.get('set-cookie') as string[]
  assert.equal(cookies.length, 1)
  assert.equal(
    serializedCookieValue(cookies[0], 'ym_csrf'),
    payload.csrfToken
  )
  assert.doesNotMatch(cookies[0], /HttpOnly/)

  const matchedState: FakePoolState = {
    sessions: [baseSession({ csrf_hash: sha256Hex(CSRF_TOKEN) })],
    account: null,
    queries: []
  }
  const matched = makeContext({
    method: 'GET',
    headers: { cookie: `ym_session=${SESSION_TOKEN}; ym_csrf=${CSRF_TOKEN}` },
    state: matchedState
  })
  await handleMe(matched.ctx)
  assert.equal(matchedState.queries.some((call) => /SET csrf_hash/i.test(call.sql)), false)
  assert.equal(matched.res.headers.get('set-cookie'), undefined)
  assert.equal(JSON.parse(matched.res.body).csrfToken, CSRF_TOKEN)
})

test('login revokes an existing session cookie before issuing a new session', async () => {
  const password = 'Good-Passw0rd!2026'
  const passwordHash = await hashPassword(password)
  const oldSession = baseSession({
    token_hash: sha256Hex(SESSION_TOKEN),
    csrf_hash: sha256Hex(CSRF_TOKEN)
  })
  const state: FakePoolState = {
    sessions: [oldSession],
    account: baseSession({ password_hash: passwordHash, active: 1 }),
    queries: []
  }
  const { ctx, res } = makeContext({
    method: 'POST',
    headers: {
      cookie: `ym_session=${SESSION_TOKEN}; ym_csrf=${CSRF_TOKEN}`,
      host: 'demo.example.test'
    },
    body: JSON.stringify({ username: 'ADMIN-1', password }),
    state
  })
  await handleLogin(ctx)
  const payload = JSON.parse(res.body)
  assert.equal(payload.authenticated, true)
  assert.equal(payload.actor.id, 'admin-1')
  assert.equal(typeof payload.csrfToken, 'string')

  const insert = state.queries.findIndex((call) => /INSERT INTO sessions/i.test(call.sql))
  const revoke = state.queries.findIndex((call) => /SET revoked_at = \?/i.test(call.sql))
  assert.ok(revoke >= 0, 'existing session should be revoked on login')
  assert.ok(insert > revoke, 'new session is created after revoking the previous one')
  assert.equal(state.queries[revoke].params[1], sha256Hex(SESSION_TOKEN))

  const cookies = res.headers.get('set-cookie') as string[]
  assert.equal(cookies.length, 2)
  assert.match(cookies[0], /^ym_session=[A-Za-z0-9_-]{32,128};/)
  assert.match(cookies[0], /HttpOnly/)
  assert.match(cookies[0], /Secure/)
  assert.equal(serializedCookieValue(cookies[1], 'ym_csrf'), payload.csrfToken)
})

test('invalid login password is rejected without creating a session', async () => {
  const state: FakePoolState = {
    sessions: [],
    account: baseSession({ password_hash: await hashPassword('Correct-Passw0rd!2026'), active: 1 }),
    queries: []
  }
  const { ctx } = makeContext({
    method: 'POST',
    headers: { host: 'demo.example.test' },
    body: JSON.stringify({ username: 'admin-1', password: 'Wrong-Passw0rd!2026' }),
    state
  })
  await assert.rejects(
    () => handleLogin(ctx),
    (error: unknown) => error instanceof AppError && error.status === 401
  )
  assert.equal(state.queries.some((call) => /INSERT INTO sessions/i.test(call.sql)), false)
  assert.equal(
    state.queries.some((call) => /INSERT INTO login_attempts/i.test(call.sql)),
    true
  )
})
