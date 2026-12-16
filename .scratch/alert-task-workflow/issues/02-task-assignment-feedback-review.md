# 02: 逐级派发任务并完成反馈审核

**What to build:** 分管单位管理员可以接收待分派任务并指派责任人；责任人办理后提交反馈，管理员审核通过使任务办结，或退回要求补充。完整反馈和审核历史可追溯。

**Blocked by:** 01 核实预警并评估创建任务

**Status:** resolved

- [x] 新任务初始为待分派；分管单位管理员指派责任人后进入办理中。
- [x] 单位没有管理员时，平台管理员可代为指派，并记录操作原因。
- [x] 责任人提交办理说明和结果后，任务进入待审核。
- [x] 分管单位管理员审核通过后任务进入已办结；退回时必须有审核意见，任务回到办理中。
- [x] 允许多轮反馈和退回，逐轮保留提交内容、操作人、时间和审核意见。
- [x] “无法完成”或“不适用”的反馈必须说明原因，且仍需单位管理员审核。
- [x] 通过业务工作流入口测试角色允许/拒绝的操作、状态变化和完整反馈周期，并验证记录持久化。

## Comments

- 2026-12-16：已认领，在 `feat/alert-task-02` 上基于集成提交 `f6a98c7` 开展实现。


## Answer

已实现并合并到集成分支 `feat/alert-task-workflow`（合并提交 `ab014f7`，实现分支 `feat/alert-task-02` 提交 `3c4a5e2`）：

- 演示人员目录 `demoStaff`（`workflow.ts`）提供真实平台管理员、单位管理员、责任人身份；`seed`/重置写入 `workflow.staff` 与 `workflow.notifications`。县妇联、团县委无单位管理员，用于验证平台代为指派；不是由操作者传入布尔值判断。
- `assignTask(taskId, { assigneeId, reason }, now)`：仅待分派任务可指派；本单位管理员限本单位；平台管理员仅在单位无管理员时凭原因代为指派；责任人必须是本单位 `responsible` 演示身份。
- `submitResponse(taskId, { explanation, result, reason }, now)`：仅任务责任人可提交；办理中→待审核；`无法完成`/`不适用`必须填写原因。
- `reviewTask(taskId, { decision, comment }, now)`：本单位管理员审核（单位无管理员时平台管理员可代为审核）；通过→已办结，退回必须填写审核意见且回到办理中；支持多轮反馈/退回并保留 `responses[].review` 与 `history`。
- `history` 追加记录创建、指派、提交、审核；`notifications` 记录分派、待审核、重新提交、退回、办结通知，接收人均校验为真实演示身份。
- `getTask` 提供角色范围读取；`validateWorkflow` 校验人员、任务办理人、反馈/审核、历史和通知数据。
- 测试：`cd admin && npm test`，20/20 通过。
