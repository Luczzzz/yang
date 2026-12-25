# 共享后端 API 契约（server/）

实现位置：`server/`；入口 `node src/index.ts`；默认监听 `127.0.0.1:8787`，部署示例 `YM_PORT=3210`。
浏览器必须与 API 同源（由反向代理提供同源 HTTPS），会话使用同源 Cookie。

## 认证与安全

- 密码使用 Node.js `crypto.scrypt`（N=16384, r=8, p=1, 16 字节随机盐, 64 字节输出）存储，格式 `scrypt$N$r$p$saltBase64$hashBase64`。
- 登录：`POST /api/auth/login`，请求 `{ username, password }`。成功返回：

  ```json
  {
    "ok": true,
    "authenticated": true,
    "account": {
      "id": 1,
      "username": "admin-1",
      "displayName": "平台管理员",
      "role": "platform_admin",
      "staffId": "admin-1",
      "active": true,
      "createdAt": "…",
      "updatedAt": "…",
      "lastLoginAt": "…",
      "passwordChangedAt": "…"
    },
    "actor": { "id": "admin-1", "name": "平台管理员", "role": "platform_admin" },
    "csrfToken": "…",
    "expiresAt": "…"
  }
  ```

  同时设置两个 Cookie：
  - `ym_session`：`HttpOnly; SameSite=Lax; Secure; Path=/`（`Secure` 默认开启，仅本地 HTTP 联调可显式设 `YM_COOKIE_SECURE=false`）；
  - `ym_csrf`：可由前端 JS 读取（`SameSite=Lax; Secure; Path=/`），用于双提交校验。

- 会话：随机 256 位令牌，数据库只保存 SHA-256 哈希；默认 720 分钟过期（`YM_SESSION_TTL_MINUTES`）；账号停用或重置密码会撤销该账号全部会话；每次请求都重新检查账号 `active`。
- 防暴力尝试：按来源 IP 统计失败次数（默认 15 分钟窗口 `YM_LOGIN_WINDOW_MINUTES`，20 次阈值 `YM_LOGIN_IP_MAX_FAILURES`，锁定 `YM_LOGIN_LOCK_MINUTES`）；达到阈值返回 `429` 与 `Retry-After`，并带 `{ "error": "rate_limited", "retryAfterSeconds": … }`。不按用户名单独限速，避免已知用户名被恶意锁定。用户名不存在或账号停用也返回相同的 `401`，并消耗近似 scrypt 时间。
- 客户端来源地址：仅当 `YM_TRUST_PROXY=true` 且连接来源属于 `YM_TRUSTED_PROXIES`（默认本机回环 `127.0.0.1,::1,::ffff:127.0.0.1`）时，才读取反向代理覆盖的 `X-Real-IP` / `X-Forwarded-For`；否则使用 TCP 来源地址。nginx 必须用 `$remote_addr` 覆盖这些头。
- CSRF：所有已认证写请求（`POST /api/business/commands`、`POST /api/auth/logout`、账号管理写接口）必须同时满足：
  - 请求头 `X-CSRF-Token` 与 `ym_csrf` Cookie 相等；
  - 该值的 SHA-256 与当前会话中保存的 `csrf_hash` 相等。
  校验失败返回 `403 { "error": "csrf_failed", … }`。`GET /api/auth/me` 会在 Cookie 缺失/不匹配时轮换 CSRF 令牌并返回新的 `csrfToken`。
- 同源校验：非安全方法若带有 `Origin` 头，必须与请求 `Host` 相同或 ∈ `YM_ALLOWED_ORIGINS`，否则 `403 origin_mismatch`。
- 响应头包含 `Cache-Control: no-store`、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: no-referrer`、`Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`。
- 请求体：默认上限 2 MiB（`YM_BODY_LIMIT_BYTES`）；有请求体时只接受 `application/json`。
- 错误统一格式：`{ "error": "<code>", "message": "…", …附加字段 }`。

## 数据管理扩展

基础数据维护、三类导入、screenData / manualData 字段及迁移部署要求见 [数据管理与导入中心](data-management.md)。这些命令沿用以下会话、CSRF 和 revision 规则。

## 接口

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/health` | 否 | 数据库连通性；返回 `{ ok: true, time }` |
| POST | `/api/auth/login` | 否 | 登录并设置 Cookie |
| POST | `/api/auth/logout` | 会话 + CSRF | 撤销会话并清除 Cookie；无有效会话时也返回 `{ ok: true }` 并清理 Cookie |
| GET | `/api/auth/me` | 会话 | 当前账号、actor、CSRF 令牌与会话过期时间；未登录 `401` |
| GET | `/api/business/bootstrap` | 会话 | 业务共享投影，见下 |
| POST | `/api/business/commands` | 会话 + CSRF | 具名业务命令，见下 |
| POST | `/api/business/questionnaire-import/preview` | 平台管理员会话 + CSRF | 问卷作答导入预览与逐行校验（不写入） |
| GET | `/api/screen/overview` | 会话 | 大屏共享指标投影 |
| GET | `/api/screen/alerts` | 会话 | 大屏共享预警流水投影 |
| GET | `/api/admin/accounts` | 平台管理员会话 | 测试账号列表（不含密码哈希） |
| POST | `/api/admin/accounts` | 平台管理员会话 + CSRF | 为人员目录中已有人员创建登录账号 |
| PATCH | `/api/admin/accounts/:id` | 平台管理员会话 + CSRF | 启停账号 `{ active: boolean }`；停用即撤销会话 |
| POST | `/api/admin/accounts/:id/reset-password` | 平台管理员会话 + CSRF | 重置密码 `{ password }`；撤销该账号全部会话；别名 `/password` |

### `GET /api/business/bootstrap`

返回契约字段（精确）：

```json
{
  "actor": { "id": "unit-1", "name": "单位管理员", "role": "unit_admin", "unit": "县公安局" },
  "data": [],
  "alerts": [],
  "tasks": [],
  "notifications": [],
  "staff": [],
  "questionnaires": { "versions": [], "rounds": [], "responses": [], "batches": [] },
  "revision": 12
}
```

- `actor` 来自会话账号，不接受客户端提供身份；`actor.id` 等于人员目录 `staffId`。
- `data`（重点人员/宣教活动/走访记录）、`alerts` 与 `questionnaires` 仅平台管理员可见；非平台角色返回 `[]` 或问卷四项空数组。
- `questionnaires` 包含问卷版本 `versions`、轮次 `rounds`、作答记录 `responses`（含已作废）与导入批次 `batches`（含错误行报告）；问卷不作评分、风险判定或自动生成预警。
- `tasks`、`notifications` 按服务端领域规则做角色/单位/责任人范围过滤；非平台任务的 `alertId`、来源预警、越权历史与跨单位人员字段被隐藏。
- `staff`：平台管理员看到全部人员目录；其他角色只看到本单位人员与平台管理员。
- 业务数据未初始化返回 `503 not_initialized`。

### `POST /api/business/commands`

请求：

```json
{ "name": "assignTask", "args": { "taskId": "RW-1001", "input": { "assigneeId": "person-1" } }, "expectedRevision": 12 }
```

- `expectedRevision` 必填非负整数，必须等于当前业务 revision；不一致返回 `409`：

  ```json
  { "error": "revision_conflict", "message": "数据已被其他用户修改，请刷新后重试", "currentRevision": 13 }
  ```

- 服务端在单个 MySQL 事务内 `SELECT … FOR UPDATE` 锁定 revision、重新加载快照、校验角色/范围/领域不变量、写入并 `revision + 1`；失败整体回滚。
- 操作者、时间、角色、范围均由服务端决定；`now` 类客户端参数会被忽略。
- 成功返回 `{ ok: true, command, actor, data, alerts, tasks, notifications, staff, questionnaires, revision }`（与 bootstrap 同形，前端可直接应用；`resetDemoData` 额外返回 `backupCreated: true`）。

#### 命令与固定契约

`args` 中带 `input` 的命令也容忍把 input 字段平铺在 `args` 中；但契约以表中 `input` 嵌套形式为准。

| 命令 | 契约 args | 允许角色 / 说明 |
| --- | --- | --- |
| `saveRecord`（别名 `save`、`saveEntry`） | `{ input: Entry }`；兼容 `{ row: Entry }` 或直接 Entry | 平台管理员；维护重点人员、宣教活动、走访记录 |
| `toggleOrDelete`（别名 `toggleRecord`、`deleteRecord`） | `{ id }` | 平台管理员；停用/启用重点人员或删除活动/走访 |
| `registerAlert` | `{ input: RegisterAlertInput }` | 平台管理员；登记预警（来源、维度、等级、触发时间/地点、可选人员） |
| `verifyIdentity` | `{ alertId, personId }` | 平台管理员；关联启用中的重点人员 |
| `markIdentityUnconfirmed` | `{ alertId, reason }` | 平台管理员 |
| `reopenIdentityVerification` | `{ alertId }` | 平台管理员 |
| `evaluateAlert` | `{ alertId, input: EvaluateAlertInput }` | 平台管理员；`无需形成任务` 需说明；`形成任务` 至少 1 项任务 |
| `reassessAlert` | `{ alertId, input: ReassessAlertInput }` | 平台管理员；重新评估并按任务决定是否撤销 |
| `addTask` | `{ alertId, input: TaskInput, reason }` | 平台管理员；补建任务 |
| `correctAlertRisk` | `{ alertId, input: { category?, level?, reason } }` | 平台管理员 |
| `mergeAlerts` | `{ mainAlertId, input: MergeAlertsInput }` | 平台管理员；已有任务的预警不可合并 |
| `reverseMerge` | `{ mainAlertId, input: ReverseMergeInput }` | 平台管理员；涉及任务须逐项指定归属 |
| `recordSourceChange` | `{ alertId, input: SourceChangeInput }` | 平台管理员 |
| `decideSourceChange` | `{ alertId, changeId, input: DecideSourceChangeInput }` | 平台管理员 |
| `assignTask` | `{ taskId, input: AssignTaskInput }` | 本单位分管单位管理员；单位无管理员时平台管理员可代指派并填原因 |
| `reassignTask` | `{ taskId, input: ReassignTaskInput }` | 本单位分管单位管理员；平台代改派规则同上 |
| `changeTaskUnit` | `{ taskId, input: ChangeTaskUnitInput }` | 平台管理员 |
| `submitResponse` | `{ taskId, input: SubmitResponseInput }` | 仅该任务责任人；任务须办理中 |
| `reviewTask` | `{ taskId, input: ReviewTaskInput }` | 本单位分管单位管理员（无管理员时平台管理员） |
| `requestExtension` | `{ taskId, input: RequestExtensionInput }` | 责任人（本人任务）或本单位管理员 |
| `decideExtension` | `{ taskId, requestId, input: DecideRequestInput }` | 平台管理员 |
| `requestCancellation` | `{ taskId, input: RequestCancellationInput }` | 本单位分管单位管理员 |
| `cancelTask` | `{ taskId, input: CancelTaskInput }` | 平台管理员 |
| `decideCancellation` | `{ taskId, requestId, input: DecideRequestInput }` | 平台管理员 |
| `addFollowUp` | `{ taskId, input: FollowUpInput }` | 已办结任务的经手人员（按领域规则） |
| `createRelatedTask` | `{ sourceTaskId, input: RelatedTaskInput }`；兼容 `{ taskId, input }` | 平台管理员；仅已办结/已撤销任务 |
| `runDueReminders` | `{ config: ReminderConfig }` | 平台管理员；按服务器时间生成临期/逾期提醒（无后台定时任务，须显式调用） |
| `registerQuestionnaireVersion` | `{ input: { name, questions } }` | 平台管理员；登记问卷版本，题目仅支持单选题且题号从 1 连续编号，不覆盖历史版本 |
| `createQuestionnaireRound` | `{ input: { name, versionId } }` | 平台管理员；以创建时全部启用中的重点人员为应填名单 |
| `adjustQuestionnaireRoundRoster` | `{ roundId, input: { addPersonIds?, removePersonIds?, reason } }` | 平台管理员；明确调整某轮次应填名单并留痕，只可加入启用中人员 |
| `importQuestionnaireResponses` | `{ input: { roundId, fileName?, rows: QuestionnaireImportRow[] } }` | 平台管理员；只导入有效行，保留跳过/错误行报告；无有效行时拒绝 |
| `voidQuestionnaireResponse` | `{ responseId, input: { reason } }` | 平台管理员；填写理由后作废，保留历史且不计完成、不阻止重导 |
| `resetDemoData`（别名 `reset`、`resetBusiness`） | `{ confirm: true }` | 平台管理员；先写业务备份，再重置业务演示数据；账号与会话保留 |

### `POST /api/business/questionnaire-import/preview`

请求体：

```json
{ "roundId": "LC-1001", "rows": [{ "rowNumber": 2, "nationalId": "331124201400100000", "filledAt": "2026-10-01 09:00", "answers": { "1": "从不", "2": "偶尔" } }] }
```

- `rows` 由前端解析 `.xlsx` 后提交；`rowNumber` 为表格行号（缺省按 `index + 2`），`answers` 以题号字符串为键、选项原文为值。
- 仅平台管理员可调用；不写业务数据、不增加 revision。
- 返回 `{ roundId, versionId, rows: [{ row, nationalId, filledAt, personId?, personName?, status, message }], summary: { total, importable, skipped, errors } }`，`status` 为 `可导入`、`跳过` 或 `错误`。
- 校验规则：身份证号去除首尾空格并统一末位 `x/X` 后必须匹配唯一且启用中的重点人员；填写时间须为 `YYYY-MM-DD HH:mm`；每题必答且答案为该版本选项原文、不得包含未定义题目；以“身份证号＋版本＋填写时间”识别重复：完全重复跳过，答案不同为冲突错误，同标识已归入其他轮次为错误。
- 错误与跳过不阻塞同批有效行；确认导入通过 `importQuestionnaireResponses` 命令执行并由服务端重新校验。
- 后台将 `.xlsx` 中的题目列 `Q1`～`Q{n}` 与选项原文解析为结构化行；Excel 日期单元格会被规范化为 `YYYY-MM-DD HH:mm` 后再提交。

领域权限与不变量判定的错误映射：权限/范围错误 `403`，不存在的实体 `404`，其余领域校验错误 `400`，未知命令 `400 unknown_command`。

### 大屏接口

两个接口均要求已登录会话（任意角色）；未登录返回 `401`，前端应按既有降级逻辑回退到明确标注的演示数据或引导登录。认证与同源 Cookie 与后台共用。

`GET /api/screen/overview` 返回（字段名对齐 `src/api/screen.js` 的 `normalizeOverview`）：

```json
{
  "generatedAt": "2026-04-06T03:00:00.000Z",
  "revision": 12,
  "source": "shared-business-data",
  "demo": true,
  "demoNotice": { "required": true, "reason": "…", "metrics": ["…"], "categories": ["…"] },
  "people": {
    "total": 20,
    "active": 20,
    "all": 20,
    "inactive": 0,
    "byTag": { "防性侵": 6, "防犯罪": 5, "防自杀": 5, "其他": 4 },
    "byCare": { "重点关注": 0, "跟进中": 0, "在册管控": 0, "已化解": 0 },
    "byUnit": { "县公安局": 4 }
  },
  "activities": {
    "count": 12,
    "participants": 1000,
    "byCategory": { "防性侵": { "count": 4, "participants": 300 } }
  },
  "visits": {
    "count": 12,
    "distinctPersons": 12,
    "byCategory": { "防性侵": 4, "防犯罪": 4, "防自杀": 4, "其他": 0 },
    "byMethod": { "上门入户": 4, "电话回访": 4, "视频连线": 4 },
    "byOutcome": { "情况正常": 4, "存在异常": 4, "重点关注": 4 }
  },
  "alerts": {
    "total": 13,
    "lastHour": 0,
    "last7Days": 5,
    "pending": 5,
    "byCategory": {},
    "byLevel": {},
    "byIdentityStatus": {},
    "evaluatedNoTask": 0,
    "evaluatedWithTask": 0,
    "needsReevaluation": 0,
    "mergedMain": 0,
    "mergedIntoOther": 0
  },
  "tasks": { "total": 8, "byState": {}, "overdue": 0 },
  "demoMetrics": ["basic.student", "…"]
}
```

口径：

- `people`：仅统计启用中的重点人员；`total`/`active` 为去重人数；`byTag` 按关注标签计数（一人多标签分别计入各标签）；`all`/`inactive` 供后台/大屏补充说明。
- `activities`：`count`=宣教活动场次，`participants`=覆盖人次（同一人参加两场计两人次）。
- `visits`：`count`=走访记录次数，`distinctPersons`=去重走访对象数，`byCategory` 为记录次数。
- `alerts`：`total` 为全部预警条数（含合并子预警）；`lastHour` 为触发时间在近 60 分钟内的条数；`last7Days` 为触发时间在近 7×24 小时内的条数；`pending` 为仍需处理的条数：尚未有评估结论（待核实/待评估/身份无法确认）、需重新评估，或已形成任务但关联任务存在待分派/办理中/待审核；已合并子预警、无需形成任务、关联任务全部办结/撤销不计入 `pending`。
- `demo: true` 表示共享投影本身仍为合成演示数据；`demoNotice.metrics` 列出无共享数据来源、继续使用静态演示数据的指标与历史趋势/地图坐标。
- 大屏接口不返回完整人员姓名、人员编号或来源部门/来源记录号。概览仅随平台管理员会话返回同一业务快照的脱敏重点人员、宣教活动及走访明细；其他角色只读汇总数值。

`GET /api/screen/alerts` 返回：

```json
{
  "generatedAt": "2026-04-06T03:00:00.000Z",
  "revision": 12,
  "source": "shared-business-data",
  "demo": true,
  "demoNotice": { "required": true, "reason": "…", "metrics": ["…"] },
  "total": 13,
  "lastHour": 0,
  "last7Days": 5,
  "pending": 5,
  "alerts": [
    {
      "id": "YJ-1001",
      "no": "YJ-1001",
      "time": "2026-04-06 02:57",
      "category": "防性侵",
      "level": "高风险",
      "place": "西屏商务酒店",
      "status": "处置中",
      "pending": true,
      "identityStatus": "待评估",
      "evaluationOutcome": "形成任务",
      "needsReevaluation": false,
      "merged": false,
      "mergedChildren": 0,
      "taskCount": 1,
      "taskStates": { "待分派": 0, "办理中": 1, "待审核": 0, "已办结": 0, "已撤销": 0 },
      "unit": "县公安局"
    }
  ]
}
```

`status` 取值：`待核实`、`待评估`、`身份无法确认`、`待重新评估`、`无需形成任务`、`处置中`、`已办结`、`已撤销`、`已合并`。`unit` 为关联任务的承办单位（不暴露来源部门）；预警没有对应任务时为空字符串。

### 账号管理（平台管理员）

- `GET /api/admin/accounts` → `{ "accounts": [PublicAccount] }`，不含 `passwordHash`。
- `POST /api/admin/accounts` `{ staffId, username, password }` → `201 { "account": PublicAccount }`；只能为当前人员目录中已有的人员创建账号；用户名需 3–64 位小写字母/数字/`. _ -`；密码至少 12 位且包含大小写字母、数字、符号中至少三类，不得与用户名相同。
- `PATCH /api/admin/accounts/:id` `{ active: boolean }` → `{ "account": PublicAccount }`；不能停用当前登录账号或最后一个启用的平台管理员；停用后撤销该账号全部会话。
- `POST /api/admin/accounts/:id/reset-password` `{ password }` → `{ "ok": true }`；撤销该账号全部会话（包括当前会话，需重新登录）。`/password` 为同义路径。

## 当前覆盖范围与限制

已覆盖的领域动作：

- 认证：登录、注销、会话恢复、会话过期/撤销、账号启停、密码重置、登录限速、CSRF、同源校验。
- 业务记录：重点人员/宣教活动/走访记录的新增、编辑、启停/删除（平台管理员）。
- 预警工作流：登记、人员核实、身份无法确认、重新打开核实、评估（无需形成任务/形成任务）、补建任务、风险类别/等级更正、合并、撤销合并并逐项分配任务归属、重新评估及任务撤销决定、来源数据更正/撤回及处理决定。
- 任务工作流：指派、改派、调整归属单位、提交反馈、审核通过/退回、延期申请与决定、撤销申请与决定、直接撤销、追加跟进、创建关联任务、到期/逾期提醒生成。
- 问卷数据导入：问卷版本登记（初始版本为 MSSMHS 60 题虚拟演示）、轮次与应填名单、作答表格导入预览与批次导入、重复/冲突/错误行处理、作答作废与重导、重点人员作答历史；仅平台管理员可操作与查看，不评分、不生成预警。
- 共享数据：MySQL 事务 + 全局 revision 乐观并发；bootstrap 按角色/范围读投影；大屏概览与预警流水；重置前自动业务备份；业务备份/恢复脚本（含问卷状态）；账号与会话不随业务重置删除。
- 领域规则复用 `admin/src/business/` 的纯逻辑快照（`server/src/domain/`，来源提交 `27c942b`，仅调整导入扩展名，不复制 Vue/store 代码）。

未完成或刻意保留的边界（不伪称已覆盖）：

1. **前端接入**：`admin/` 已接入问卷版本、轮次、导入预览/确认与作答查看；大屏 `src/` 不展示问卷数据。`.xlsx` 解析与模板生成在后台浏览器端使用 `xlsx` 完成，服务端只接收结构化行并重新校验。
2. **大屏无来源指标**：全量未成年人底库、专题细分字段、历史趋势和地图坐标不在业务模型内，大屏 `demoNotice.metrics` 明确列出并继续使用合成演示数据；未把这些指标伪装成共享数据。
3. **到期提醒没有后台定时调度**：只有平台管理员显式执行 `runDueReminders` 命令；未实现服务端 cron/worker 自动生成提醒。
4. **持久化为演示规模实现**：每个命令在事务内 `DELETE` 并重写全部业务表（按 ordinal 保持顺序），便于保证一致性；数据量增大后需改为增量持久化。命令串行化依赖 `business_meta` 行锁与全局 revision；适合单机演示，不适合高并发生产写入。
5. **账号能力有限**：不开放注册；不支持自助改密、找回密码、多因素认证、账号角色/单位在线编辑；账号只能绑定人员目录中已有人员。未暴露 `listAssignableStaff`/`getCapabilities` 独立只读接口（可由 bootstrap 的 scoped `staff` 与任务 `permissions` 推导）。
6. **运维自动化**：重置前自动备份与手动业务备份脚本已实现；未内置定时全库备份调度，需按 `docs/server-operations.md` 配置 cron/`mysqldump`。未实现远程备份存储或备份保留策略。
7. **说明**：本地环境未安装 MySQL，验证为 TypeScript 类型检查 + 后端与后台领域单元测试（认证/权限投影/命令契约/问卷导入校验/备份恢复/题本与作答表解析）；尚未在真实 MySQL 上跑集成测试，部署执行 `002_questionnaire.sql` 迁移后需按运维文档验证。重点人员身份证号现为必填且全局唯一，应用层校验保证；迁移 `002_questionnaire.sql` 会为历史缺失或重复身份证号的演示人员补入唯一合成身份证号，确保严格校验不影响已有演示数据继续写入。
