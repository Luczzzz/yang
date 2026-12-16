import type {
  AlertIdentityStatus,
  EvaluationOutcome,
  TaskHistoryView,
  TaskState
} from '@/business/workflow'

export function taskStateType(
  state: TaskState
): 'info' | 'primary' | 'warning' | 'success' | 'danger' {
  switch (state) {
    case '待分派':
      return 'info'
    case '办理中':
      return 'primary'
    case '待审核':
      return 'warning'
    case '已办结':
      return 'success'
    case '已撤销':
      return 'danger'
  }
}

export function identityType(status: AlertIdentityStatus): 'warning' | 'primary' | 'info' {
  if (status === '待评估') return 'primary'
  if (status === '身份无法确认') return 'info'
  return 'warning'
}

export function evaluationType(outcome: EvaluationOutcome): 'success' | 'primary' {
  return outcome === '无需形成任务' ? 'success' : 'primary'
}

export function isOverdueTask(task: { state: TaskState; dueDate: string }, now = Date.now()) {
  if (task.state === '已办结' || task.state === '已撤销') return false
  return new Date(task.dueDate.replace(' ', 'T')).getTime() < now
}

export function historyDetail(record: TaskHistoryView) {
  const lines: string[] = []
  if (record.toAssigneeName || record.toAssigneeId) {
    const names = [record.fromAssigneeName || record.fromAssigneeId]
      .filter(Boolean)
      .concat(record.toAssigneeName || record.toAssigneeId || '')
    lines.push(`责任人：${names.join(' → ')}`)
  }
  if (record.fromUnit || record.toUnit) {
    lines.push(`分管单位：${record.fromUnit ?? '—'} → ${record.toUnit ?? '—'}`)
  }
  if (record.beforeDueDate || record.afterDueDate) {
    lines.push(`截止时间：${record.beforeDueDate ?? '—'} → ${record.afterDueDate ?? '—'}`)
  }
  if (record.fromAlertId || record.toAlertId) {
    lines.push(`预警归属：${record.fromAlertId ?? '—'} → ${record.toAlertId ?? '—'}`)
  }
  if (record.onBehalf) lines.push('平台管理员代为指派')
  if (record.note) lines.push(record.note)
  if (record.comment) lines.push(`审核意见：${record.comment}`)
  if (record.reason) lines.push(`原因：${record.reason}`)
  if (record.relatedTaskId) lines.push(`关联任务：${record.relatedTaskId}`)
  return lines
}
