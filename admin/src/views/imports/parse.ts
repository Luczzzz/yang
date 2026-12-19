import * as XLSX from 'xlsx'
import { previewScreenRows, screenFields } from '@/business/screen-data'

export const SCREEN_DATA_SHEET = '基础数据'
export const SCREEN_DATA_HEADERS = ['项目编号', '项目名称', '数值'] as const

export type ScreenDataRow = { key: string; value: unknown; rowNumber?: number }

const editableFieldKeys = new Set(screenFields.map((field) => field.key))

function cellText(value: unknown) {
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value.trim()
  return ''
}

function normalizeScreenCell(value: unknown): unknown {
  if (typeof value === 'number') return value
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return ''
    if (/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(text)) return Number(text)
    return text
  }
  return value
}

function isBlankScreenValue(value: unknown) {
  return value === '' || value === undefined || value === null
}

export type ParsedScreenData = {
  rows: ScreenDataRow[]
  preview: ReturnType<typeof previewScreenRows>
}

export function parseScreenDataRows(rows: unknown[][]): ParsedScreenData {
  const headerIndex = rows.findIndex((row) => {
    const cells = (row ?? []).map(cellText)
    return SCREEN_DATA_HEADERS.every((header) => cells.includes(header))
  })
  if (headerIndex < 0) {
    throw new Error('基础数据表缺少表头：需包含“项目编号、项目名称、数值”')
  }
  const headers = rows[headerIndex].map(cellText)
  const keyCol = headers.indexOf('项目编号')
  const valueCol = headers.indexOf('数值')
  const dataRows: ScreenDataRow[] = []
  let hasContentRow = false
  for (let index = headerIndex + 1; index < rows.length; index++) {
    const row = rows[index] ?? []
    if (row.every((value) => !cellText(value))) continue
    hasContentRow = true
    const key = cellText(row[keyCol])
    const value = normalizeScreenCell(row[valueCol])
    if (editableFieldKeys.has(key) && isBlankScreenValue(value)) continue
    dataRows.push({ key, value, rowNumber: index + 1 })
  }
  if (dataRows.length === 0) {
    if (hasContentRow) {
      throw new Error('基础数据表没有数据行：有效项目数值均留空，留空表示不更新，请至少填写一个项目的数值')
    }
    throw new Error('基础数据表没有数据行')
  }
  return { rows: dataRows, preview: previewScreenRows(dataRows) }
}

export function buildScreenDataWorkbook(values: Record<string, number> = {}) {
  const rows: unknown[][] = [
    [...SCREEN_DATA_HEADERS],
    ...screenFields.map((field) => {
      const value = values[field.key]
      return [
        field.key,
        field.label,
        typeof value === 'number' && Number.isFinite(value) ? value : ''
      ]
    })
  ]
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!cols'] = [{ wch: 44 }, { wch: 36 }, { wch: 14 }]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, SCREEN_DATA_SHEET)
  return workbook
}

export function downloadScreenDataTemplate(values: Record<string, number> = {}) {
  XLSX.writeFile(buildScreenDataWorkbook(values), '大屏基础数据.xlsx')
}

export async function readScreenDataWorkbook(file: File): Promise<unknown[][]> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  if (!workbook.SheetNames.includes(SCREEN_DATA_SHEET)) {
    throw new Error(`表格缺少工作表“${SCREEN_DATA_SHEET}”`)
  }
  return XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[SCREEN_DATA_SHEET], {
    header: 1,
    raw: true,
    defval: '',
    blankrows: true
  })
}
