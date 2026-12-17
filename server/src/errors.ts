export class AppError extends Error {
  status: number
  code: string
  details?: Record<string, unknown>

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function badRequest(message = '请求无效', code = 'bad_request') {
  return new AppError(400, code, message)
}

export function unauthorized(message = '请先登录', code = 'unauthenticated') {
  return new AppError(401, code, message)
}

export function forbidden(message = '无权执行该操作', code = 'forbidden') {
  return new AppError(403, code, message)
}

export function notFound(message = '资源不存在', code = 'not_found') {
  return new AppError(404, code, message)
}

export function conflict(message = '数据已被其他用户修改，请刷新后重试', code = 'conflict', currentRevision?: number) {
  return new AppError(409, code, message, currentRevision === undefined ? undefined : { currentRevision })
}

export function tooManyRequests(message = '尝试次数过多，请稍后再试', retryAfterSeconds = 900) {
  return new AppError(429, 'rate_limited', message, { retryAfterSeconds })
}
