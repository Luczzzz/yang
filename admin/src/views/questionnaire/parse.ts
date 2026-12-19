import * as XLSX from 'xlsx'
import type {
  QuestionnaireImportRow,
  QuestionnaireQuestion,
  QuestionnaireVersion
} from '@/business/questionnaire'

function pad2(value: number) {
  return String(value).padStart(2, '0')
}

export function formatDateTime(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(
    date.getHours()
  )}:${pad2(date.getMinutes())}`
}

export function cellText(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return formatDateTime(value)
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value.trim()
  return ''
}

export function normalizeFilledAtCell(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return formatDateTime(value)
  const text = cellText(value)
  if (!text) return ''
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(text)) return text
  const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text)
  if (!match) return text
  return `${match[1]}-${pad2(Number(match[2]))}-${pad2(Number(match[3]))} ${pad2(
    Number(match[4])
  )}:${match[5]}`
}

export async function readWorkbookRows(
  file: File,
  preferredSheet?: string,
  options: { requireSheet?: boolean } = {}
): Promise<unknown[][]> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  if (preferredSheet && options.requireSheet && !workbook.SheetNames.includes(preferredSheet)) {
    throw new Error(`表格缺少工作表“${preferredSheet}”`)
  }
  const sheetName =
    preferredSheet && workbook.SheetNames.includes(preferredSheet)
      ? preferredSheet
      : workbook.SheetNames[0]
  if (!sheetName) throw new Error('表格中没有工作表')
  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
    header: 1,
    raw: true,
    defval: '',
    blankrows: true
  })
  return rows
}

export type QuestionBankParse = {
  questions: QuestionnaireQuestion[]
  issues: string[]
}

export function parseQuestionBankRows(rows: unknown[][]): QuestionBankParse {
  const headerRowIndex = rows.findIndex((row) => {
    const cells = (row ?? []).map(cellText)
    return (
      cells.includes('题号') &&
      cells.includes('类型') &&
      cells.includes('标题') &&
      cells.some((cell) => /^选项\d+$/.test(cell))
    )
  })
  if (headerRowIndex < 0) throw new Error('题本缺少表头：需包含“题号、类型、标题、选项1…”')
  const headers = rows[headerRowIndex].map(cellText)
  const numberCol = headers.indexOf('题号')
  const typeCol = headers.indexOf('类型')
  const titleCol = headers.indexOf('标题')
  const optionCols = headers
    .map((header, index) => ({ header, index }))
    .filter(({ header }) => /^选项\d+$/.test(header))
    .sort((a, b) => Number(a.header.slice(2)) - Number(b.header.slice(2)))
    .map(({ index }) => index)
  const questions: QuestionnaireQuestion[] = []
  const issues: string[] = []
  for (let index = headerRowIndex + 1; index < rows.length; index++) {
    const row = rows[index] ?? []
    if (row.every((value) => !cellText(value))) continue
    const numberText = cellText(row[numberCol])
    const typeText = cellText(row[typeCol])
    const title = cellText(row[titleCol]).replace(/\s+/g, ' ')
    const options = optionCols.map((col) => cellText(row[col])).filter(Boolean)
    if (!/^\d+$/.test(numberText)) {
      // 题本中的分节说明行由“题干”占位且题目文本落在标题列；它不是数据题目。
      const sectionHeading = (typeText === '题干' || numberText === '题干') && options.length === 0
      if (!sectionHeading && (typeText || title || options.length > 0)) {
        issues.push(`第 ${index + 1} 行：题号应为正整数`)
      }
      continue
    }
    if (Number(numberText) < 1) {
      issues.push(`第 ${index + 1} 行：题号应为正整数`)
      continue
    }
    const number = Number(numberText)
    const rowIssues: string[] = []
    if (typeText !== '单' && typeText !== '单选')
      rowIssues.push(`第 ${index + 1} 行：仅支持单选题（类型“单”）`)
    if (!title) rowIssues.push(`第 ${index + 1} 行：缺少题干`)
    if (options.length < 2) rowIssues.push(`第 ${index + 1} 行：至少需要两个选项`)
    if (options.length > 12) rowIssues.push(`第 ${index + 1} 行：选项不能超过 12 个`)
    if (new Set(options).size !== options.length) rowIssues.push(`第 ${index + 1} 行：选项重复`)
    if (rowIssues.length > 0) {
      issues.push(...rowIssues)
      continue
    }
    if (questions.some((question) => question.number === number)) {
      issues.push(`题号 ${number} 重复`)
      continue
    }
    questions.push({ number, type: '单', title, options })
  }
  if (questions.length === 0) issues.push('未找到有效题目')
  for (let number = 1; number <= questions.length; number++) {
    if (!questions.some((question) => question.number === number)) {
      issues.push('题号应从 1 开始连续编号')
      break
    }
  }
  questions.sort((a, b) => a.number - b.number)
  return { questions, issues: [...new Set(issues)] }
}

export function parseResponseRows(
  rows: unknown[][],
  version: QuestionnaireVersion
): QuestionnaireImportRow[] {
  const headerRowIndex = rows.findIndex((row) => {
    const cells = (row ?? []).map(cellText)
    return cells.includes('身份证号') && cells.includes('填写时间')
  })
  if (headerRowIndex < 0) {
    throw new Error('结果表缺少表头：需包含“身份证号”“填写时间”及题目列')
  }
  const headers = rows[headerRowIndex].map(cellText)
  const idCol = headers.indexOf('身份证号')
  const timeCol = headers.indexOf('填写时间')
  const questionCols = version.questions.map((question) => {
    const keys = [`Q${question.number}`, `第${question.number}题`]
    const col = headers.findIndex((header) => keys.includes(header))
    if (col < 0) throw new Error(`结果表缺少题目列：${keys[0]}`)
    return { question, col }
  })
  const parsed: QuestionnaireImportRow[] = []
  for (let index = headerRowIndex + 1; index < rows.length; index++) {
    const row = rows[index] ?? []
    if (row.every((value) => !cellText(value))) continue
    const answers: Record<string, string> = {}
    for (const { question, col } of questionCols) {
      const value = cellText(row[col])
      if (value) answers[String(question.number)] = value
    }
    parsed.push({
      rowNumber: index + 1,
      nationalId: cellText(row[idCol]),
      filledAt: normalizeFilledAtCell(row[timeCol]),
      answers
    })
  }
  return parsed
}

export function buildResponseTemplateWorkbook(version: QuestionnaireVersion) {
  const headers = [
    '身份证号',
    '填写时间',
    ...version.questions.map((question) => `Q${question.number}`)
  ]
  const answerSheet = XLSX.utils.aoa_to_sheet([headers])
  answerSheet['!cols'] = headers.map((_, index) => ({
    wch: index === 0 ? 24 : index === 1 ? 18 : 10
  }))
  const guideRows: unknown[][] = [
    ['填写说明'],
    [`问卷：${version.name}（第 ${version.version} 版）`],
    ['1. 每行填写一名重点人员的一份问卷结果（逐题答案）；身份证号必须匹配启用中的重点人员档案。'],
    ['2. 填写时间格式：YYYY-MM-DD HH:mm；答案请填写选项原文，不要填写选项序号。'],
    ['3. 每题须填写一个选项原文；身份证号列请保持文本格式。'],
    [],
    ['题号', '题干', '选项'],
    ...version.questions.map((question) => [
      String(question.number),
      question.title,
      question.options.join(' / ')
    ])
  ]
  const guideSheet = XLSX.utils.aoa_to_sheet(guideRows)
  guideSheet['!cols'] = [{ wch: 8 }, { wch: 70 }, { wch: 40 }]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, answerSheet, '结果表')
  XLSX.utils.book_append_sheet(workbook, guideSheet, '说明')
  return workbook
}

export function downloadResponseTemplate(version: QuestionnaireVersion) {
  const workbook = buildResponseTemplateWorkbook(version)
  XLSX.writeFile(workbook, `${version.name}-第${version.version}版-问卷结果模板.xlsx`)
}
