export const roles = ['platform_admin', 'unit_admin', 'responsible'] as const
export type Role = (typeof roles)[number]

export function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null
}

export function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function validTime(value: string) {
  return Boolean(value) && Number.isFinite(new Date(value.replace(' ', 'T')).getTime())
}

export function timeMs(value: string) {
  return new Date(value.replace(' ', 'T')).getTime()
}
