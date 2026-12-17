import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { AppError } from '../src/errors.ts'
import { assertSameOrigin, verifyCsrf } from '../src/http/auth.ts'
import type { HttpContext } from '../src/http/auth.ts'
import { readJsonBody } from '../src/http/io.ts'
import { handleScreenAlerts, handleScreenOverview } from '../src/http/routes/screen.ts'
import { sha256Hex } from '../src/auth/tokens.ts'
import { testConfig } from './helpers.ts'

function fakeContext(headers: Record<string, string> = {}, origin?: string): HttpContext {
  const all: Record<string, string> = { ...headers, ...(origin ? { origin } : {}) }
  return {
    req: { headers: all } as unknown as HttpContext['req'],
    res: {} as HttpContext['res'],
    config: testConfig(),
    pool: {} as HttpContext['pool'],
    url: new URL('https://example.test/api/business/commands'),
    ip: '127.0.0.1'
  }
}

test('unsafe requests reject cross-origin Origin but allow same host and configured origins', () => {
  assert.doesNotThrow(() => assertSameOrigin(fakeContext({ host: 'demo.example.test' })))
  assert.doesNotThrow(() =>
    assertSameOrigin(fakeContext({ host: 'demo.example.test' }, 'https://demo.example.test'))
  )
  assert.throws(
    () => assertSameOrigin(fakeContext({ host: 'demo.example.test' }, 'https://evil.example')),
    (error: unknown) => error instanceof AppError && error.status === 403 && error.code === 'origin_mismatch'
  )
  const allowedCtx = fakeContext({ host: 'internal:3210' }, 'https://public.example.test')
  allowedCtx.config = testConfig({ YM_ALLOWED_ORIGINS: 'https://public.example.test' })
  assert.doesNotThrow(() => assertSameOrigin(allowedCtx))
})

test('CSRF requires matching header, cookie and session hash', () => {
  const config = testConfig()
  const token = 'csrf-token-value'
  const session = {
    tokenHash: 'a'.repeat(64),
    csrfHash: sha256Hex(token),
    expiresAt: new Date(Date.now() + 60_000),
    account: {} as never,
    actor: {} as never
  }
  const valid = fakeContext({
    cookie: `${config.cookies.csrfName}=${token}`,
    'x-csrf-token': token
  })
  assert.doesNotThrow(() => verifyCsrf(valid, session))
  assert.throws(
    () => verifyCsrf(fakeContext({ cookie: `${config.cookies.csrfName}=${token}` }), session),
    (error: unknown) => error instanceof AppError && error.code === 'csrf_failed'
  )
  assert.throws(
    () =>
      verifyCsrf(
        fakeContext({
          cookie: `${config.cookies.csrfName}=${token}`,
          'x-csrf-token': 'other-token'
        }),
        session
      ),
    (error: unknown) => error instanceof AppError && error.code === 'csrf_failed'
  )
  assert.throws(
    () =>
      verifyCsrf(
        fakeContext({ cookie: `${config.cookies.csrfName}=wrong`, 'x-csrf-token': 'wrong' }),
        session
      ),
    (error: unknown) => error instanceof AppError && error.code === 'csrf_failed'
  )
})

test('screen endpoints require an authenticated session', async () => {
  const ctx = fakeContext({})
  await assert.rejects(
    () => handleScreenOverview(ctx),
    (error: unknown) => error instanceof AppError && error.status === 401
  )
  await assert.rejects(
    () => handleScreenAlerts(ctx),
    (error: unknown) => error instanceof AppError && error.status === 401
  )
})

test('JSON body reader enforces content type and size limit', async () => {
  const make = (body: string, contentType = 'application/json') => {
    const stream = Readable.from([Buffer.from(body)]) as unknown as HttpContext['req']
    stream.headers = { 'content-type': contentType }
    return stream
  }
  assert.deepEqual(await readJsonBody(make('{"a":1}'), 1024), { a: 1 })
  await assert.rejects(
    () => readJsonBody(make('{"a":1}', 'text/plain'), 1024),
    (error: unknown) => error instanceof AppError && error.status === 415
  )
  await assert.rejects(
    () => readJsonBody(make('{"a":"' + 'x'.repeat(200) + '"}'), 50),
    (error: unknown) => error instanceof AppError && error.status === 413
  )
  await assert.rejects(
    () => readJsonBody(make('not-json'), 1024),
    (error: unknown) => error instanceof AppError && error.status === 400
  )
})
