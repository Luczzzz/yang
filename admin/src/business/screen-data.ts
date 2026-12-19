import {
  automaticScreenKeys,
  emptyScreenData,
  previewScreenRows,
  screenFields
} from '../../../shared/screen-data'
import type { ScreenDataState, ScreenField, ScreenImportBatch } from '../../../shared/screen-data'

export {
  automaticScreenKeys,
  emptyScreenData,
  previewScreenRows,
  screenFields
}
export type { ScreenDataState, ScreenField, ScreenImportBatch }

export type ScreenDataRowInput = { key: string; value: number }

export type ScreenFieldGroup = { group: string; fields: ScreenField[] }

export function groupScreenFields(fields: readonly ScreenField[] = screenFields): ScreenFieldGroup[] {
  const groups: ScreenFieldGroup[] = []
  for (const field of fields) {
    let bucket = groups.find((item) => item.group === field.group)
    if (!bucket) {
      bucket = { group: field.group, fields: [] }
      groups.push(bucket)
    }
    bucket.fields.push(field)
  }
  return groups
}

/** 大屏有效基础数据：目录默认值与管理员已保存值合并，只包含可人工维护字段。 */
export function effectiveScreenValues(state?: ScreenDataState): Record<string, number> {
  const values: Record<string, number> = {}
  for (const field of screenFields) {
    const saved = state?.values?.[field.key]
    values[field.key] = typeof saved === 'number' && Number.isFinite(saved) ? saved : field.value
  }
  return values
}

export function screenRowsFromValues(values: Record<string, number>): ScreenDataRowInput[] {
  return screenFields.map((field) => {
    const value = values[field.key]
    return {
      key: field.key,
      value: typeof value === 'number' && Number.isFinite(value) ? value : field.value
    }
  })
}

/** 只返回相对编辑基准发生变化的项目，避免保存时连带覆盖他人修改。 */
export function dirtyScreenRows(
  draft: Record<string, number | undefined>,
  base: Record<string, number>
): ScreenDataRowInput[] {
  return screenFields
    .filter((field) => draft[field.key] !== base[field.key])
    .map((field) => ({ key: field.key, value: draft[field.key] as number }))
}

/**
 * 外部刷新（含 409 冲突后的重新加载）时合并基准：
 * 用户未改动的项目跟随最新基准，用户已改动的草稿保持不变，避免未改字段变成待保存项。
 */
export function mergeScreenBaselineRefresh(
  draft: Record<string, number | undefined>,
  previousBase: Record<string, number>,
  nextBase: Record<string, number>
): { draft: Record<string, number | undefined>; base: Record<string, number> } {
  const nextDraft: Record<string, number | undefined> = { ...draft }
  for (const field of screenFields) {
    if (nextDraft[field.key] === previousBase[field.key]) {
      nextDraft[field.key] = nextBase[field.key]
    }
  }
  return { draft: nextDraft, base: { ...nextBase } }
}
