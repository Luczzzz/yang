import { categories, levels } from './model.ts'
import type { Database } from './model.ts'
import { isRecord, nonEmpty, roles, timeMs, validTime } from './workflow-shared.ts'
import type { Operator, Role } from './workflow.ts'

const identityStatuses = ['待核实', '待评估', '身份无法确认'] as const
const evaluationOutcomes = ['无需形成任务', '形成任务'] as const
const taskStates = ['待分派', '办理中', '待审核', '已办结', '已撤销'] as const
const verificationActions = ['登记预警', '关联人员', '身份无法确认', '重新打开核实'] as const
export const responseResults = ['已完成', '无法完成', '不适用'] as const
export const reviewDecisions = ['通过', '退回'] as const
const taskHistoryActions = [
  '创建任务',
  '指派责任人',
  '提交反馈',
  '审核通过',
  '审核退回',
  '改派责任人',
  '调整归属单位',
  '申请延期',
  '批准延期',
  '拒绝延期',
  '申请撤销',
  '撤销任务',
  '拒绝撤销',
  '追加跟进',
  '创建关联任务',
  '调整预警归属'
] as const
const notificationTypes = [
  '任务分派',
  '任务待审核',
  '重新提交反馈',
  '任务退回',
  '任务办结',
  '任务改派',
  '任务归属调整',
  '延期申请',
  '任务延期',
  '延期拒绝',
  '撤销申请',
  '任务撤销',
  '撤销拒绝',
  '任务临期提醒',
  '任务逾期提醒',
  '来源记录更正',
  '来源记录撤回'
] as const
const requestTypes = ['延期', '撤销'] as const
const requestStatuses = ['待处理', '已批准', '已拒绝'] as const
export const requestDecisions = ['批准', '拒绝'] as const
const mergeActions = ['合并预警', '撤销合并'] as const
export const sourceChangeTypes = ['更正', '撤回'] as const
export const sourceChangeDecisions = ['维持现有预警与任务', '重新评估预警', '调整关联任务'] as const

function validOperator(value: unknown): value is Operator {
  return (
    isRecord(value) &&
    nonEmpty(value.id) &&
    nonEmpty(value.name) &&
    roles.includes(value.role as Role)
  )
}

export function validateWorkflow(db: Database) {
  if (db.workflow === undefined) return
  const state: any = db.workflow
  if (!isRecord(state) || !Array.isArray(state.alerts) || !Array.isArray(state.tasks))
    throw Error('业务流程数据格式错误')
  const alertIds = new Set<string>()
  const taskIds = new Set<string>()
  const taskMap = new Map<string, any>()
  const sources = new Set<string>()
  const staffIds = new Set<string>()
  const staffById = new Map<string, any>()

  if (state.staff !== undefined) {
    if (!Array.isArray(state.staff)) throw Error('业务人员数据格式错误')
    for (const member of state.staff) {
      if (!isRecord(member)) throw Error('业务人员记录格式错误')
      if (!nonEmpty(member.id) || staffIds.has(member.id)) throw Error('业务人员编号格式错误')
      if (!nonEmpty(member.name)) throw Error('业务人员姓名格式错误')
      if (!roles.includes(member.role)) throw Error('业务人员角色格式错误')
      if (member.unit !== undefined && typeof member.unit !== 'string')
        throw Error('业务人员单位格式错误')
      if (member.role !== 'platform_admin' && !nonEmpty(member.unit))
        throw Error('业务人员缺少所属单位')
      staffIds.add(member.id)
      staffById.set(member.id, member)
    }
  }

  for (const task of state.tasks) {
    if (!isRecord(task)) throw Error('任务记录格式错误')
    if (!nonEmpty(task.id) || taskIds.has(task.id)) throw Error('任务编号格式错误')
    taskIds.add(task.id)
    taskMap.set(task.id, task)
    if (!nonEmpty(task.alertId)) throw Error('任务缺少所属预警')
    if (!nonEmpty(task.title)) throw Error('任务缺少标题')
    if (!nonEmpty(task.requirements)) throw Error('任务缺少办理要求')
    if (!nonEmpty(task.unit)) throw Error('任务缺少分管单位')
    if (!nonEmpty(task.dueDate) || !validTime(task.dueDate)) throw Error('任务截止时间格式错误')
    if (!taskStates.includes(task.state)) throw Error('任务状态格式错误')
    if (!nonEmpty(task.createdAt) || !nonEmpty(task.updatedAt)) throw Error('任务时间格式错误')
    if ('assigneeId' in task) {
      if (task.assigneeId !== null && !nonEmpty(task.assigneeId)) throw Error('任务责任人格式错误')
      if (task.assigneeId !== null) {
        if (state.staff !== undefined) {
          const member = staffById.get(task.assigneeId)
          if (!member) throw Error('任务责任人不存在')
          if (member.role !== 'responsible' || member.unit !== task.unit)
            throw Error('任务责任人不是本单位责任人')
        }
      }
      if (task.state === '待分派' && task.assigneeId !== null)
        throw Error('待分派任务不应指定责任人')
      if (task.state !== '待分派' && task.state !== '已撤销' && !task.assigneeId)
        throw Error('进行中的任务缺少责任人')
    }
    const responseIds = new Set<string>()
    if ('responses' in task) {
      if (!Array.isArray(task.responses)) throw Error('任务反馈格式错误')
      for (const response of task.responses) {
        if (!isRecord(response)) throw Error('任务反馈格式错误')
        if (!nonEmpty(response.id) || responseIds.has(response.id))
          throw Error('任务反馈编号格式错误')
        responseIds.add(response.id)
        if (!nonEmpty(response.at) || !validTime(response.at)) throw Error('任务反馈时间格式错误')
        if (!validOperator(response.operator)) throw Error('任务反馈操作人格式错误')
        if (!nonEmpty(response.explanation)) throw Error('任务反馈缺少办理说明')
        if (!responseResults.includes(response.result)) throw Error('任务反馈结果格式错误')
        if (response.result !== '已完成' && !nonEmpty(response.reason))
          throw Error('无法完成或不适用反馈缺少原因')
        if (response.review !== undefined) {
          if (!isRecord(response.review)) throw Error('任务审核记录格式错误')
          if (!nonEmpty(response.review.at) || !validTime(response.review.at))
            throw Error('任务审核时间格式错误')
          if (!validOperator(response.review.operator)) throw Error('任务审核操作人格式错误')
          if (!reviewDecisions.includes(response.review.decision))
            throw Error('任务审核结论格式错误')
          if (response.review.decision === '退回' && !nonEmpty(response.review.comment))
            throw Error('审核退回缺少审核意见')
        }
      }
      if (task.state === '待审核') {
        const last = task.responses.at(-1)
        if (!last || last.review) throw Error('待审核任务缺少待审核反馈')
      }
      if (task.state === '已办结') {
        const last = task.responses.at(-1)
        if (!last || last.review?.decision !== '通过') throw Error('已办结任务反馈状态格式错误')
      }
      if (task.state === '办理中') {
        const last = task.responses.at(-1)
        if (last && !last.review) throw Error('办理中任务不应存在未审核反馈')
      }
    }
    if ('followUps' in task) {
      if (!Array.isArray(task.followUps)) throw Error('任务追加跟进格式错误')
      const followUpIds = new Set<string>()
      for (const followUp of task.followUps) {
        if (!isRecord(followUp)) throw Error('任务追加跟进格式错误')
        if (!nonEmpty(followUp.id) || followUpIds.has(followUp.id))
          throw Error('任务追加跟进编号格式错误')
        followUpIds.add(followUp.id)
        if (!nonEmpty(followUp.at) || !validTime(followUp.at))
          throw Error('任务追加跟进时间格式错误')
        if (!validOperator(followUp.operator)) throw Error('任务追加跟进操作人格式错误')
        if (!nonEmpty(followUp.note)) throw Error('任务追加跟进缺少内容')
      }
      if (task.followUps.length > 0 && task.state !== '已办结')
        throw Error('仅已办结任务可以存在追加跟进')
    }
    if (task.relatedTaskId !== undefined) {
      if (!nonEmpty(task.relatedTaskId) || task.relatedTaskId === task.id)
        throw Error('关联任务编号格式错误')
    }
    const requestIds = new Set<string>()
    if ('requests' in task) {
      if (!Array.isArray(task.requests)) throw Error('任务变更申请格式错误')
      const pendingTypes = new Set<string>()
      for (const request of task.requests) {
        if (!isRecord(request)) throw Error('任务变更申请格式错误')
        if (!nonEmpty(request.id) || requestIds.has(request.id))
          throw Error('任务变更申请编号格式错误')
        requestIds.add(request.id)
        if (!requestTypes.includes(request.type)) throw Error('任务变更申请类型格式错误')
        if (!nonEmpty(request.at) || !validTime(request.at)) throw Error('任务变更申请时间格式错误')
        if (!validOperator(request.operator)) throw Error('任务变更申请操作人格式错误')
        if (!nonEmpty(request.reason)) throw Error('任务变更申请缺少原因')
        if (!requestStatuses.includes(request.status)) throw Error('任务变更申请状态格式错误')
        if (request.type === '延期') {
          if (!nonEmpty(request.proposedDueDate) || !validTime(request.proposedDueDate))
            throw Error('延期申请缺少有效截止时间')
        }
        if (request.status === '待处理') {
          if (request.decision !== undefined) throw Error('待处理申请不应存在处理结论')
          if (pendingTypes.has(request.type)) throw Error('存在重复的待处理申请')
          pendingTypes.add(request.type)
        } else {
          const decision = request.decision
          if (!isRecord(decision)) throw Error('任务变更申请缺少处理结论')
          if (!nonEmpty(decision.at) || !validTime(decision.at))
            throw Error('任务变更申请处理时间格式错误')
          if (!validOperator(decision.operator)) throw Error('任务变更申请处理人格式错误')
          if (!requestDecisions.includes(decision.decision))
            throw Error('任务变更申请处理结论格式错误')
          if (!nonEmpty(decision.reason)) throw Error('任务变更申请处理缺少原因')
        }
      }
    }
    if ('history' in task) {
      if (!Array.isArray(task.history)) throw Error('任务办理记录格式错误')
      const historyIds = new Set<string>()
      for (const record of task.history) {
        if (!isRecord(record)) throw Error('任务办理记录格式错误')
        if (!nonEmpty(record.id) || historyIds.has(record.id))
          throw Error('任务办理记录编号格式错误')
        historyIds.add(record.id)
        if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('任务办理记录时间格式错误')
        if (!validOperator(record.operator)) throw Error('任务办理记录操作人格式错误')
        if (!taskHistoryActions.includes(record.action)) throw Error('任务办理动作格式错误')
        if (
          (record.action === '指派责任人' || record.action === '改派责任人') &&
          !nonEmpty(record.toAssigneeId)
        )
          throw Error('指派记录缺少责任人')
        if (record.action === '改派责任人') {
          if (!nonEmpty(record.fromAssigneeId)) throw Error('改派记录缺少原责任人')
          if (!nonEmpty(record.reason)) throw Error('改派记录缺少原因')
        }
        if (record.action === '调整归属单位') {
          if (!nonEmpty(record.fromUnit) || !nonEmpty(record.toUnit))
            throw Error('归属调整记录缺少单位')
          if (!nonEmpty(record.reason)) throw Error('归属调整记录缺少原因')
        }
        if (record.onBehalf === true && !nonEmpty(record.reason)) throw Error('代为指派缺少原因')
        if (record.action === '撤销任务' && !nonEmpty(record.reason))
          throw Error('撤销任务缺少原因')
        if (record.action === '调整预警归属') {
          if (!nonEmpty(record.fromAlertId) || !nonEmpty(record.toAlertId))
            throw Error('调整预警归属记录缺少预警')
          if (record.fromAlertId === record.toAlertId && !nonEmpty(record.reason))
            throw Error('留在主预警缺少原因')
          if (
            Array.isArray(state.alerts) &&
            !state.alerts.some((item: any) => isRecord(item) && item.id === record.fromAlertId)
          )
            throw Error('任务归属调整的原预警不存在')
          if (
            Array.isArray(state.alerts) &&
            !state.alerts.some((item: any) => isRecord(item) && item.id === record.toAlertId)
          )
            throw Error('任务归属调整的目标预警不存在')
        }
        if (
          ['提交反馈', '审核通过', '审核退回'].includes(record.action) &&
          !nonEmpty(record.responseId)
        )
          throw Error('任务办理记录缺少反馈编号')
        if (record.responseId !== undefined && !responseIds.has(record.responseId))
          throw Error('任务办理记录关联的反馈不存在')
        if (record.requestId !== undefined && !requestIds.has(record.requestId))
          throw Error('任务办理记录关联的申请不存在')
        if (['申请延期', '批准延期', '拒绝延期'].includes(record.action)) {
          if (!nonEmpty(record.reason)) throw Error('延期办理记录缺少原因')
          if (!nonEmpty(record.requestId)) throw Error('延期办理记录缺少申请编号')
          if (record.action === '批准延期') {
            if (
              !nonEmpty(record.beforeDueDate) ||
              !validTime(record.beforeDueDate) ||
              !nonEmpty(record.afterDueDate) ||
              !validTime(record.afterDueDate)
            )
              throw Error('延期办理记录缺少截止时间')
            if (timeMs(record.afterDueDate) <= timeMs(record.beforeDueDate))
              throw Error('延期办理记录截止时间未延长')
          }
        }
        if (['申请撤销', '撤销任务', '拒绝撤销'].includes(record.action)) {
          if (!nonEmpty(record.reason)) throw Error('撤销办理记录缺少原因')
          if (['申请撤销', '拒绝撤销'].includes(record.action) && !nonEmpty(record.requestId))
            throw Error('撤销办理记录缺少申请编号')
        }
        if (record.action === '追加跟进' && !nonEmpty(record.note))
          throw Error('追加跟进记录缺少内容')
        if (record.action === '创建关联任务') {
          if (!nonEmpty(record.relatedTaskId)) throw Error('关联任务记录缺少关联任务')
          if (!nonEmpty(record.reason)) throw Error('关联任务记录缺少原因')
        }
        if (record.relatedTaskId !== undefined && !nonEmpty(record.relatedTaskId))
          throw Error('任务办理记录关联任务格式错误')
      }
    }
  }

  for (const task of state.tasks) {
    if (task.relatedTaskId !== undefined && !taskMap.has(task.relatedTaskId))
      throw Error('关联任务不存在')
    if (Array.isArray(task.history)) {
      for (const record of task.history) {
        if (
          isRecord(record) &&
          record.relatedTaskId !== undefined &&
          !taskMap.has(record.relatedTaskId)
        )
          throw Error('关联任务不存在')
      }
    }
  }

  for (const alert of state.alerts) {
    if (!isRecord(alert)) throw Error('预警记录格式错误')
    if (!nonEmpty(alert.id) || alertIds.has(alert.id)) throw Error('预警编号格式错误')
    alertIds.add(alert.id)
    if (
      !isRecord(alert.source) ||
      !nonEmpty(alert.source.department) ||
      !nonEmpty(alert.source.recordId)
    )
      throw Error('预警缺少来源信息')
    const sourceKey = `${alert.source.department}\u0000${alert.source.recordId}`
    if (sources.has(sourceKey)) throw Error('来源记录重复形成预警')
    sources.add(sourceKey)
    if (!categories.includes(alert.category)) throw Error('预警业务维度格式错误')
    if (!levels.includes(alert.level)) throw Error('预警风险等级格式错误')
    if (!nonEmpty(alert.time) || !validTime(alert.time)) throw Error('预警触发时间格式错误')
    if (typeof alert.place !== 'string') throw Error('预警触发地点格式错误')
    if (alert.personId !== null && typeof alert.personId !== 'string')
      throw Error('预警人员格式错误')
    if (
      alert.personId !== null &&
      !db.rows.some((row) => row.id === alert.personId && row.kind === 'person')
    )
      throw Error('预警关联人员不存在')
    if (!identityStatuses.includes(alert.identityStatus)) throw Error('预警核实状态格式错误')
    if (!Array.isArray(alert.verificationHistory)) throw Error('预警核实历史格式错误')
    for (const record of alert.verificationHistory) {
      if (!isRecord(record)) throw Error('预警核实历史格式错误')
      if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('核实时间格式错误')
      if (!validOperator(record.operator)) throw Error('核实操作人格式错误')
      if (!verificationActions.includes(record.action)) throw Error('核实动作格式错误')
      if (record.action === '关联人员' && !nonEmpty(record.personId))
        throw Error('核实记录缺少关联人员')
      if (record.action === '身份无法确认' && !nonEmpty(record.reason))
        throw Error('身份无法确认缺少说明')
    }
    if (!Array.isArray(alert.evaluations)) throw Error('预警评估历史格式错误')
    for (const record of alert.evaluations) {
      if (!isRecord(record)) throw Error('预警评估历史格式错误')
      if (!evaluationOutcomes.includes(record.outcome)) throw Error('评估结论格式错误')
      if (typeof record.explanation !== 'string') throw Error('评估说明格式错误')
      if (!validOperator(record.operator)) throw Error('评估操作人格式错误')
      if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('评估时间格式错误')
      if (!Array.isArray(record.taskIds)) throw Error('评估关联任务格式错误')
      if (record.outcome === '无需形成任务') {
        if (!nonEmpty(record.explanation)) throw Error('无需形成任务缺少说明')
        if (record.taskIds.length > 0) throw Error('无需形成任务不能关联任务')
      } else if (record.taskIds.length < 1) throw Error('形成任务评估至少关联一项任务')
      for (const taskId of record.taskIds) {
        if (!nonEmpty(taskId)) throw Error('评估关联任务格式错误')
        const task = taskMap.get(taskId)
        if (!task) throw Error('评估关联的任务不存在')
        if (task.alertId !== alert.id) {
          const moved =
            Array.isArray(task.history) &&
            task.history.some(
              (item: any) =>
                item.action === '调整预警归属' &&
                item.fromAlertId === alert.id &&
                item.toAlertId === task.alertId
            )
          if (!moved) throw Error('评估关联的任务不存在')
        }
      }
    }
    if (!Array.isArray(alert.corrections)) throw Error('预警更正历史格式错误')
    for (const record of alert.corrections) {
      if (!isRecord(record)) throw Error('预警更正历史格式错误')
      if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('更正时间格式错误')
      if (!validOperator(record.operator)) throw Error('更正操作人格式错误')
      if (!nonEmpty(record.reason)) throw Error('更正记录缺少原因')
      if (!isRecord(record.before) || !isRecord(record.after)) throw Error('更正前后值格式错误')
      if (
        !categories.includes(record.before.category) ||
        !levels.includes(record.before.level) ||
        !categories.includes(record.after.category) ||
        !levels.includes(record.after.level)
      )
        throw Error('更正前后值格式错误')
      if (
        record.before.category === record.after.category &&
        record.before.level === record.after.level
      )
        throw Error('更正记录未发生变化')
    }
    if (alert.mergedAlertIds !== undefined) {
      if (!Array.isArray(alert.mergedAlertIds)) throw Error('预警合并关系格式错误')
      const seen = new Set<string>()
      for (const id of alert.mergedAlertIds) {
        if (!nonEmpty(id) || seen.has(id)) throw Error('预警合并关系格式错误')
        seen.add(id)
      }
    }
    if (alert.mergedIntoAlertId !== undefined) {
      if (alert.mergedIntoAlertId !== null && !nonEmpty(alert.mergedIntoAlertId))
        throw Error('预警合并关系格式错误')
    }
    if (alert.needsReevaluation !== undefined && typeof alert.needsReevaluation !== 'boolean')
      throw Error('预警重新评估标记格式错误')
    if (alert.mergeHistory !== undefined) {
      if (!Array.isArray(alert.mergeHistory)) throw Error('预警合并历史格式错误')
      const historyIds = new Set<string>()
      for (const record of alert.mergeHistory) {
        if (!isRecord(record)) throw Error('预警合并历史格式错误')
        if (!nonEmpty(record.id) || historyIds.has(record.id))
          throw Error('预警合并历史编号格式错误')
        historyIds.add(record.id)
        if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('合并时间格式错误')
        if (!validOperator(record.operator)) throw Error('合并操作人格式错误')
        if (!mergeActions.includes(record.action)) throw Error('合并动作格式错误')
        if (!nonEmpty(record.mainAlertId)) throw Error('合并关系缺少主预警')
        if (!Array.isArray(record.mergedAlertIds) || record.mergedAlertIds.length === 0)
          throw Error('合并关系缺少被合并预警')
        for (const id of record.mergedAlertIds) {
          if (!nonEmpty(id)) throw Error('合并关系格式错误')
        }
        if (record.reason !== undefined && typeof record.reason !== 'string')
          throw Error('合并原因格式错误')
        if (record.taskAssignments !== undefined) {
          if (!Array.isArray(record.taskAssignments)) throw Error('合并任务归属格式错误')
          const assignedTasks = new Set<string>()
          for (const decision of record.taskAssignments) {
            if (!isRecord(decision)) throw Error('合并任务归属格式错误')
            if (!nonEmpty(decision.taskId) || assignedTasks.has(decision.taskId))
              throw Error('合并任务归属格式错误')
            assignedTasks.add(decision.taskId)
            if (!taskMap.has(decision.taskId)) throw Error('合并历史关联的任务不存在')
            if (
              !nonEmpty(decision.alertId) ||
              (decision.alertId !== record.mainAlertId &&
                !record.mergedAlertIds.includes(decision.alertId))
            )
              throw Error('合并任务归属格式错误')
            if (decision.reason !== undefined && typeof decision.reason !== 'string')
              throw Error('合并任务归属原因格式错误')
            if (decision.alertId === record.mainAlertId && !nonEmpty(decision.reason))
              throw Error('留在主预警的任务缺少原因')
          }
        }
      }
    }
    if (alert.sourceChanges !== undefined) {
      if (!Array.isArray(alert.sourceChanges)) throw Error('来源数据变更历史格式错误')
      const changeIds = new Set<string>()
      for (const record of alert.sourceChanges) {
        if (!isRecord(record)) throw Error('来源数据变更历史格式错误')
        if (!nonEmpty(record.id) || changeIds.has(record.id))
          throw Error('来源数据变更编号格式错误')
        changeIds.add(record.id)
        if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('来源数据变更时间格式错误')
        if (!validOperator(record.operator)) throw Error('来源数据变更操作人格式错误')
        if (!sourceChangeTypes.includes(record.type)) throw Error('来源数据变更类型格式错误')
        if (!nonEmpty(record.description)) throw Error('来源数据变更缺少说明')
        if (record.reason !== undefined && typeof record.reason !== 'string')
          throw Error('来源数据变更原因格式错误')
        if (record.decision !== undefined) {
          const decision = record.decision
          if (!isRecord(decision)) throw Error('来源数据变更处理决定格式错误')
          if (!nonEmpty(decision.at) || !validTime(decision.at))
            throw Error('来源数据变更处理时间格式错误')
          if (!validOperator(decision.operator)) throw Error('来源数据变更处理人格式错误')
          if (!sourceChangeDecisions.includes(decision.decision))
            throw Error('来源数据变更处理决定格式错误')
          if (decision.note !== undefined && !nonEmpty(decision.note))
            throw Error('来源数据变更处理说明格式错误')
        }
      }
    }
    if (!nonEmpty(alert.createdAt) || !nonEmpty(alert.updatedAt)) throw Error('预警时间格式错误')
    if (alert.identityStatus === '待评估') {
      if (!nonEmpty(alert.personId)) throw Error('待评估预警缺少关联人员')
    } else {
      if (alert.personId !== null) throw Error('未核实预警不应关联人员')
      if (alert.evaluations.length > 0) throw Error('未核实预警不应存在评估记录')
    }
  }

  const alertMap = new Map<string, any>()
  for (const alert of state.alerts) alertMap.set(alert.id, alert)

  for (const alert of state.alerts) {
    const mergedIds: string[] = Array.isArray(alert.mergedAlertIds) ? alert.mergedAlertIds : []
    const parentId = alert.mergedIntoAlertId ?? null
    if (parentId && mergedIds.length > 0) throw Error('预警合并关系格式错误')
    for (const id of mergedIds) {
      if (!alertIds.has(id)) throw Error('合并的预警不存在')
      const child = alertMap.get(id)
      if (child.mergedIntoAlertId !== alert.id) throw Error('预警合并关系不一致')
    }
    if (parentId) {
      if (!alertIds.has(parentId)) throw Error('合并的主预警不存在')
      const parent = alertMap.get(parentId)
      if (!Array.isArray(parent.mergedAlertIds) || !parent.mergedAlertIds.includes(alert.id))
        throw Error('预警合并关系不一致')
    }
    if (Array.isArray(alert.mergeHistory)) {
      for (const record of alert.mergeHistory) {
        if (!alertIds.has(record.mainAlertId)) throw Error('合并历史关联的主预警不存在')
        for (const id of record.mergedAlertIds) {
          if (!alertIds.has(id)) throw Error('合并历史关联的预警不存在')
        }
        if (record.mergedAlertIds.includes(record.mainAlertId)) throw Error('合并关系格式错误')
        if (alert.id !== record.mainAlertId && !record.mergedAlertIds.includes(alert.id))
          throw Error('合并历史与预警关系不一致')
      }
    }
  }

  for (const task of state.tasks) {
    if (!alertIds.has(task.alertId)) throw Error('任务关联的预警不存在')
    if (alertMap.get(task.alertId).mergedIntoAlertId) throw Error('已合并的预警不能关联任务')
    if (Array.isArray(task.history)) {
      for (const record of task.history) {
        if (record.action !== '调整预警归属') continue
        if (!alertIds.has(record.fromAlertId)) throw Error('任务归属调整的原预警不存在')
        if (!alertIds.has(record.toAlertId)) throw Error('任务归属调整的目标预警不存在')
      }
    }
  }

  if (state.notifications !== undefined) {
    if (!Array.isArray(state.notifications)) throw Error('通知数据格式错误')
    const notificationIds = new Set<string>()
    for (const record of state.notifications) {
      if (!isRecord(record)) throw Error('通知记录格式错误')
      if (!nonEmpty(record.id) || notificationIds.has(record.id)) throw Error('通知编号格式错误')
      notificationIds.add(record.id)
      if (!nonEmpty(record.at) || !validTime(record.at)) throw Error('通知时间格式错误')
      if (!notificationTypes.includes(record.type)) throw Error('通知类型格式错误')
      if (!Array.isArray(record.recipientIds) || record.recipientIds.length === 0)
        throw Error('通知缺少接收人')
      for (const recipientId of record.recipientIds) {
        if (!nonEmpty(recipientId)) throw Error('通知接收人格式错误')
        if (state.staff !== undefined && !staffIds.has(recipientId)) throw Error('通知接收人不存在')
      }
      if (!nonEmpty(record.message)) throw Error('通知内容格式错误')
      if (record.taskId !== undefined && !taskMap.has(record.taskId))
        throw Error('通知关联的任务不存在')
      if (record.alertId !== undefined && !alertIds.has(record.alertId))
        throw Error('通知关联的预警不存在')
      if (record.dueDate !== undefined) {
        if (!nonEmpty(record.dueDate) || !validTime(record.dueDate))
          throw Error('通知关联的截止时间格式错误')
      }
      if (record.channel !== undefined && !nonEmpty(record.channel)) throw Error('通知渠道格式错误')
    }
  }
}
