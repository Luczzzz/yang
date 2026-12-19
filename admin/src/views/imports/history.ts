import type { ScreenImportBatch } from '@/business/screen-data'
import type { ImportIssue, QuestionnaireImportBatch } from '@/business/questionnaire'

export type UnifiedImportType = '基础数据' | '问卷模板' | '问卷结果'

export type UnifiedImportRow = {
  key: string
  id: string
  type: UnifiedImportType
  fileName: string
  importedAt: string
  importedBy: { id: string; name: string }
  totalRows: number
  importedCount: number
  skippedCount: number
  errorCount: number
  versionId?: string
  roundId?: string
  errors: ImportIssue[]
  origin: 'screen' | 'questionnaire'
}

export function mergeImportHistory(
  screenBatches: ScreenImportBatch[],
  questionnaireBatches: QuestionnaireImportBatch[]
): UnifiedImportRow[] {
  const rows: UnifiedImportRow[] = [
    ...screenBatches.map((batch): UnifiedImportRow => {
      const row: UnifiedImportRow = {
        key: `screen:${batch.id}`,
        id: batch.id,
        type: batch.type,
        fileName: batch.fileName,
        importedAt: batch.importedAt,
        importedBy: batch.importedBy,
        totalRows: batch.totalRows,
        importedCount: batch.importedCount,
        skippedCount: batch.skippedCount,
        errorCount: batch.errorCount,
        errors: [],
        origin: 'screen'
      }
      if (batch.versionId) row.versionId = batch.versionId
      return row
    }),
    ...questionnaireBatches.map(
      (batch): UnifiedImportRow => ({
        key: `questionnaire:${batch.id}`,
        id: batch.id,
        type: '问卷结果',
        fileName: batch.fileName,
        importedAt: batch.importedAt,
        importedBy: batch.importedBy,
        totalRows: batch.totalRows,
        importedCount: batch.importedCount,
        skippedCount: batch.skippedCount,
        errorCount: batch.errorCount,
        versionId: batch.versionId,
        roundId: batch.roundId,
        errors: batch.errors ?? [],
        origin: 'questionnaire'
      })
    )
  ]
  return rows.sort(
    (a, b) => b.importedAt.localeCompare(a.importedAt) || b.id.localeCompare(a.id)
  )
}
