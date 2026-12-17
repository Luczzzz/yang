import type { IncomingMessage, ServerResponse } from 'node:http'
import { AppError } from '../errors.ts'

export function sendJson(
  res: ServerResponse,
  status: number,
  payload: unknown,
  headers: Record<string, string | string[]> = {}
) {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Length', Buffer.byteLength(body))
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
  if (res.req?.method === 'HEAD') {
    res.end()
  } else {
    res.end(body)
  }
}

export function applySecurityHeaders(res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Cache-Control', 'no-store')
}

export async function readJsonBody(req: IncomingMessage, limitBytes: number): Promise<unknown> {
  const contentType = req.headers['content-type']
  const lengthHeader = req.headers['content-length']
  if (lengthHeader && Number(lengthHeader) > limitBytes) {
    throw new AppError(413, 'payload_too_large', '请求体过大')
  }
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > limitBytes) {
      throw new AppError(413, 'payload_too_large', '请求体过大')
    }
    chunks.push(buffer)
  }
  if (total === 0) return undefined
  if (contentType && !contentType.toLowerCase().includes('application/json')) {
    throw new AppError(415, 'unsupported_media_type', '仅支持 application/json 请求体')
  }
  const text = Buffer.concat(chunks).toString('utf8')
  try {
    return JSON.parse(text)
  } catch {
    throw new AppError(400, 'invalid_json', '请求体不是有效的 JSON')
  }
}

export function headerText(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name]
  if (Array.isArray(value)) return value[0]
  return value
}
