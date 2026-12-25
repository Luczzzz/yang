# 阳光沐苗智能管控应用 · 共享演示环境（大屏 + 业务后台 + 手机端 + API）

> **共享演示环境已部署（非正式生产系统）。** 当前仓库对应一个面向受邀测试者的共享演示环境：全部数据为合成数据，**不得录入真实未成年人信息**；公网 IPv4 + 可信 IP HTTPS 访问，静态页与 API 同源（`/` 大屏、`/admin/` 后台、`/m/` 手机端责任人 H5、`/api/` 后端），另有共享 HTTP Basic 访客门保护静态页面。实际部署、续期与备份状态以 [deploy/README.md](deploy/README.md) 和 [docs/server-operations.md](docs/server-operations.md) 为准；真实业务上线与生产级验收仍待后续。手机端 `/m/` 已发布并完成在线冒烟检查。

仓库包含四个部分：

| 目录 | 内容 | 开发端口 | 构建产物 |
| --- | --- | --- | --- |
| 根目录 `src/` | Vue 3 可视化大屏（以 `阳光沐苗.html` 为对照稿） | 5173 | `dist/` |
| `admin/` | Vue 3 业务后台，复用免费版 Art Design Pro 脚手架 | 3006，基路径 `/admin/` | `admin/dist/` |
| `mobile/` | Vue 3 + Vite + TypeScript 手机端（责任人 H5），基路径 `/m/`、哈希路由 | 5174 | `mobile/dist/` |
| `server/` | Node.js 24 + TypeScript + MySQL 共享演示 API | 默认 `127.0.0.1:8787`，部署示例 `YM_PORT=3210` | 直接运行 TS，无需构建 |

共享演示架构为单源部署：`/` 提供大屏、`/admin/` 提供业务后台、`/m/` 提供手机端、`/api/` 反代到本机 API；API 使用共享 MySQL 保存账号、会话和唯一一份业务数据。认证、角色/单位/责任人范围、工作流规则和并发校验都在服务端执行，浏览器只提交具名命令与 `expectedRevision`。后台、大屏与手机端通过**同源 Cookie 会话**共享登录状态（手机端复用同一个 `ym_session` 与 CSRF Cookie，没有独立认证通道），不再使用浏览器本地身份切换，业务 localStorage 也不是数据真源（仅保留界面偏好，手机端另用浏览器本地存储保存未提交草稿）。

- 术语见 [GLOSSARY.md](GLOSSARY.md)；架构决策见 [docs/adr/0002-mysql-backed-shared-demo.md](docs/adr/0002-mysql-backed-shared-demo.md)。
- 手机端需求范围见 [.scratch/mobile-h5/spec.md](.scratch/mobile-h5/spec.md)。
- API 契约、命令清单与投影口径见 [docs/server-api.md](docs/server-api.md)。
- MySQL 初始化、环境变量、systemd、nginx 同源反代、备份与恢复见 [docs/server-operations.md](docs/server-operations.md)。
- 服务端目录说明见 [server/README.md](server/README.md)；服务器部署与回滚清单见 [deploy/README.md](deploy/README.md)。

## 安装与运行

环境要求：Node.js 24（`server/` 直接运行 TypeScript，需要 Node 原生类型剥离；大屏最低 22.12+）；MySQL 8.x 且只监听 `127.0.0.1`；后台推荐 Corepack + pnpm；生产由 nginx 提供同源 HTTPS。

### 1. 服务端 API 与 MySQL

```sh
cd server
npm ci --no-audit --no-fund
cp .env.example .env          # 填入本机 MySQL 账号/密码等；本地 HTTP 联调才设 YM_COOKIE_SECURE=false
node scripts/migrate.ts       # 可重复执行
node scripts/bootstrap.ts     # 空库写入合成种子 + 预置测试账号
node src/index.ts             # 默认 http://127.0.0.1:8787；部署设置 YM_PORT=3210
```

仓库根目录也提供快捷脚本：`npm run server:migrate`、`npm run server:bootstrap`、`npm run server:dev`、`npm run server:start`、`npm run server:typecheck`、`npm run server:test`。

生产部署使用 [deploy/yang.service](deploy/yang.service) 与 [deploy/nginx.yang.conf](deploy/nginx.yang.conf)，环境变量由 `/etc/yang/yang.env`（`0600`）注入。**真实凭据只通过服务器环境注入，不进入仓库、命令历史或日志。**

### 2. 管理后台

```sh
cd admin
corepack pnpm install --frozen-lockfile
corepack pnpm dev             # http://localhost:3006/admin/
corepack pnpm build           # vite build && vue-tsc --noEmit，输出 admin/dist/
```

后台使用哈希路由（`/#/login`、`/#/workbench` 等），基路径 `/admin/`。生产环境大屏链接默认为 `/`，开发环境为 `http://localhost:5173/`，可用 `VITE_SCREEN_URL` 覆盖（见 `admin/.env.development`、`admin/.env.production`）。大屏未登录时显示的「登录后查看共享数据」入口默认指向同源 `/admin/#/login?redirect=%2F`，登录成功后自动返回 `/` 大屏；后台与大屏分开部署时可用 `VITE_ADMIN_LOGIN_URL` 覆盖。

### 3. 大屏

```sh
npm ci
npm run dev                   # 默认 http://localhost:5173/
npm run build                 # 生成 dist/
npm run preview               # 本地检查构建产物
```

部署时将根目录 `dist/` 发布到 `/`，`admin/dist/` 发布到 `/admin/`，`mobile/dist/` 发布到 `/m/`，`/api/` 反代到 API。

### 4. 手机端（责任人 H5）

`mobile/` 是独立的 Vue 3 + Vite + TypeScript 应用，**基路径 `/m/`、哈希路由**，构建输出 `mobile/dist/`。使用 npm：

```sh
npm --prefix mobile ci         # 需要仓库内的 mobile/package-lock.json
npm --prefix mobile run dev    # http://127.0.0.1:5174/m/
npm --prefix mobile run build  # vue-tsc --noEmit && vite build，输出 mobile/dist/
npm --prefix mobile run typecheck
npm --prefix mobile test
```

`mobile/` 的浏览器端测试使用 Playwright；首次运行请先安装浏览器：`npm --prefix mobile exec -- playwright install chromium`。

- **固定入口与部署：** 线上入口为现有站点同源路径 `/m/`（`/m` 会 308 到 `/m/`），与后台、大屏、API 同属一个站点，沿用同一个 Basic 访客门。构建时把 `mobile/dist/` 的内容复制到服务器 `/var/www/yang/m/`（对应 `deploy/nginx.yang.conf` 中的 `/m/` 静态位置），无需修改 API 或数据库。具体构建/复制步骤与缓存策略见 [deploy/README.md](deploy/README.md)。
- **首版范围（责任人）：** 只做责任人的工作流程（登录、我的任务、任务详情、提交反馈、申请延期、追加跟进）；平台管理员和分管单位管理员仍用 `/admin/` 后台，手机端仅提示其使用后台。
- **草稿临时存储：** 反馈、延期申请、追加跟进尚未提交的内容按“账号 + 任务 + 表单类别”隔离保存在当前浏览器本地，不写入服务端；切换账号看不到彼此的草稿，提交成功或主动退出登录后清除对应内容。登录失效、误刷新或断网后，同一账号仍可恢复已填内容。
- **与后台共用 Cookie：** 手机端是静态应用，只调用同源 `/api/`，与后台共用同一个 `ym_session` 与 CSRF 会话，不新增登录通道也不开放注册或账号管理。
- **本地开发代理：** `mobile/` 的 Vite 开发服务器（5174）把 `/api` 默认代理到 `http://127.0.0.1:8787`，可通过 `YM_API_TARGET` 覆盖；`/admin` 默认代理到后台开发服务器 `http://127.0.0.1:3006`，可通过 `YM_ADMIN_TARGET` 覆盖。
- **线上部署：** 手机端 `/m/` 已发布到共享演示服务器，并完成 Nginx 配置检查、HTTPS + Basic 访客门、静态资源与 SPA 回退的在线冒烟检查；未修改 API、数据库或业务数据。完整记录见 [deploy/README.md](deploy/README.md)。

## API 代理与本地联调配置（已核实）

- **生产/部署**：[deploy/nginx.yang.conf](deploy/nginx.yang.conf) 把 `/`（大屏）、`/admin/`（后台）、`/m/`（手机端）作为静态站点，把 `/api/` 反代到 `http://127.0.0.1:3210`，保证同源。浏览器必须与 API 同源，Cookie 才会随请求发送。
- **手机端 Vite dev 代理**：`mobile/` 的开发服务器将 `/api` 默认代理到 `http://127.0.0.1:8787`（可用 `YM_API_TARGET` 覆盖），将 `/admin` 默认代理到后台开发服务器 `http://127.0.0.1:3006`（可用 `YM_ADMIN_TARGET` 覆盖）。因此手机端的 API 请求与管理员跳转均保持同源；本地 HTTP 联调仍需 `YM_COOKIE_SECURE=false`。
- **后台 Vite dev 代理**：`admin/vite.config.ts` 将 `/api` 默认代理到 `http://127.0.0.1:8787`，可通过 `YM_API_TARGET` 覆盖。启动本地 API 后即可在 `http://localhost:3006/admin/` 登录；独立本地 MySQL 的 Docker 配置及初始化步骤见 [server/README.md](server/README.md#使用独立的-docker-本地数据库)。根 `vite.config.js` 尚未配置 API 代理。
- 后台 HTTP 客户端（`admin/src/api/business.ts`）的 `baseURL` 取 `VITE_API_URL`，默认空（即相对路径 `/api/...`），并设置 `withCredentials: true`、写请求附带 `X-CSRF-Token`。
- **服务端不提供 CORS 响应头**：跨源（例如后台 3006 直接请求 8787）不可用；`YM_ALLOWED_ORIGINS` 只放宽同源校验里的 `Origin` 判断，不会开启 CORS。不要把 `VITE_API_URL` 指向另一个端口或域进行本地联调。
- 本地后台和手机端联调使用各自的 Vite 代理，服务端设 `YM_COOKIE_SECURE=false`。需要大屏、后台和手机端在同一端口联动时，可用本机 nginx 或其他同源反向代理把 `/api/` 转发到 `127.0.0.1:8787`。
- 大屏通过 `src/api/screen.js` 以 `credentials: 'same-origin'` 请求同源的 `GET /api/screen/overview` 与 `GET /api/screen/alerts`，每 30 秒轮询一次。**服务端这两个接口需要同源登录会话 Cookie（`ym_session`）**：需先在同一浏览器登录后台 `/admin/#/login`，登录后大屏在 30 秒轮询内自动切换到共享数据；未登录或会话过期时返回 `401`，大屏回退到静态合成演示数据，顶部状态胶囊显示「登录后查看共享数据」链接并跳转同源 `/admin/#/login?redirect=%2F`（分开部署可用 `VITE_ADMIN_LOGIN_URL` 覆盖）；登录成功后自动返回 `/` 大屏并开始刷新共享数据。

## 登录、会话与账号凭据

- 后台登录入口为 `/admin/` 的登录页（`#/login`）。**不开放注册**，测试账号由平台管理员分配；登录失效（401）或会话过期会回到登录页。右上角可查看当前身份、退出登录；平台管理员另有「测试账号」页（`#/accounts`）与「重置演示数据」。
- 认证在服务端执行：密码使用 Node.js `crypto.scrypt` 哈希存储；会话令牌为随机 256 位值，数据库只保存其 SHA-256 哈希；Cookie `ym_session` 为 `HttpOnly; SameSite=Lax; Secure`（默认开启 `Secure`，仅本地 HTTP 联调显式设 `YM_COOKIE_SECURE=false`），默认 720 分钟过期；写请求需双提交 CSRF（`ym_csrf` Cookie + `X-CSRF-Token` 请求头并绑定会话）。登录按用户名和来源 IP 限速；停用账号或重置密码会撤销该账号全部会话。
- **账号凭据安全来源**（详见 [docs/server-operations.md](docs/server-operations.md) 第 2–3 节）：
  - `node scripts/bootstrap.ts` 按人员目录创建预置账号（用户名等于人员编号，如 `admin-1`、`unit-1`、`person-1`…，覆盖平台管理员、分管单位管理员、责任人）。随机初始密码**不打印到 stdout/日志**，只写入 `YM_CREDENTIALS_FILE` 或 `YM_BACKUP_DIR/bootstrap-credentials-<时间>.txt`（权限 `0600`），请妥善保存后移除。
  - `YM_DEMO_PASSWORD` 仅用于本地/演示环境为全部预置账号设统一密码（须符合密码策略）；生产不建议使用。
  - 生产推荐只创建指定管理员：`node scripts/bootstrap.ts --no-demo-accounts --username <管理员用户名> --password-env YM_ADMIN_PASSWORD --staff-id admin-1`，密码从环境变量读取，避免出现在命令行参数或历史中。
  - 密码策略：至少 12 位，且包含大小写字母、数字、符号中至少三类，不得与用户名相同。
  - **不得提交** `server/.env`、`/etc/yang/yang.env`、数据库密码、会话密钥、bootstrap 生成的密码文件、私钥或数据库/业务备份（`.gitignore` 已忽略 `server/.env`、`.env.*`、`backups/` 等）。`admin/.env` 只含构建期公开配置（基路径、端口、`VITE_SCREEN_URL`），不放密钥。
- **大屏与后台同源 Cookie 登录**：大屏没有独立登录页。在同一站点（同协议、同主机、同端口）先登录后台建立 `ym_session` Cookie，再打开 `/` 即可读取共享数据；未登录时大屏回退到静态演示数据，顶部状态胶囊显示「登录后查看共享数据」链接到 `/admin/#/login?redirect=%2F`；登录成功后自动返回 `/` 大屏并刷新共享数据。因此本地开发时若大屏在 5173、后台在 3006，两者不同源，需经同源反代才能在本地看到联动。
- **手机端与后台共用 Cookie 会话**：手机端 `/m/` 有自己的登录页，但使用的是同一套账号密码与服务端会话；在同一站点登录后 `ym_session` 与 CSRF Cookie 在 `/admin/` 与 `/m/` 之间共用，无需重复登录、也不存在单独的认证方式。

## 共享 MySQL、轮询与重置

- 共享业务状态唯一保存在 MySQL（账号、会话、业务快照）。所有受邀测试者访问同一份合成演示业务数据，不再以浏览器 localStorage 为真源。
- 并发控制使用全局 `revision` 乐观锁：写命令携带 `expectedRevision`，不一致返回 `409 revision_conflict`；后台会提示数据已被其他用户修改并自动刷新为最新数据，不会静默覆盖。
- 后台每 10 秒静默轮询 `GET /api/business/bootstrap`（页面隐藏时暂停），大屏每 30 秒轮询只读投影，跨浏览器修改在轮询延迟后可见。
- 共享重置：平台管理员在右上角点击「重置演示数据」并二次确认后执行 `resetDemoData`（`{ confirm: true }`）。服务端**先写业务备份**（`business-reset-*.json`）再重置业务演示数据（重点人员、预警、任务、宣教活动、走访记录）；**账号与会话保留**，不删除测试账号，但旧会话继续有效且重置影响所有参与者。
- 备份与恢复：手动业务备份 `node scripts/backup.ts`；业务恢复 `node scripts/restore-business.ts --file <备份.json>`（只替换业务数据并递增 revision，不修改账号/会话）；含账号哈希的全库备份使用 `mysqldump`。完整命令、权限与恢复验证步骤见 [docs/server-operations.md](docs/server-operations.md) 第 6 节；部署与回滚见 [deploy/README.md](deploy/README.md)。当前演示服务器已安装每日全库备份定时器（`yang-db-backup.timer`，03:30，保留 7 天，输出 `/var/lib/yang/db-backups/`）与业务备份目录 `/var/lib/yang/backups/`；仓库仍不包含远程/异地备份。

## 大屏共享统计与演示边界

大屏把后台实体能准确支撑的 7 项统计和预警流水接到共享 API，并标注数据来源：

- **来自共享 API**（`src/data/liveMetrics.js` 登记的 8 项）：`preventionSexual.total`、`crime.total`、`suicide.total`（启用中的重点人员按「防性侵 / 防犯罪 / 防自杀 / 其他」关注标签去重，一人多标签分别计入各标签）；`preventionSexual.eduTotal`（防性侵维度宣教活动覆盖人次）；`suicide.activities`、`suicide.participants`（防自杀维度活动场次/人次）；`suicide.visits`（防自杀维度走访记录次数）。概览四类重点人员统计。预警区展示共享预警流水，以及近 7 日条数和待处置条数；流水状态依据后台评估/任务状态计算。平台管理员可打开上述业务指标，查看同一后台快照中的实际记录：重点人员姓名脱敏，活动列出场次和覆盖人次，走访姓名脱敏。非平台管理员只看汇总数值；零值、人工维护值、演示值和无对应业务实体的字段均没有点击名单入口。
- **继续使用静态演示数据**：基本情况与专题细分字段（在校生、前科人员、协同处置等）、预警与案件历史趋势、地图坐标点位与高德在线底图；后台没有这些实体或口径。默认案件演示曲线逐月下降，人工维护的历史值按实际录入展示。共享 API 响应始终带 `demo: true` 与 `demoNotice`（列出继续使用演示数据的指标与分类），界面状态条显示「共享数据 · 合成演示」/「共享数据 · 部分演示」/「共享数据 · 刷新失败」/「演示数据」。接口不返回完整人员姓名、档案编号或来源记录；管理员可见列中的姓名已脱敏。
- 任一接口失败不会清空上一次成功结果；从未成功时整页回退静态演示数据。轮询失败只影响对应部分，其余共享指标继续展示。
- 大屏保留原稿对照参数（`?noanim`、`?mapf=`、`?mapdemo`、`?maptoast`、`?dmdemo=&dmq=`、`?helptip=`）：这些只控制动画、模拟推送、初始页签和弹窗，不改变数据来源；未登录或接口不可用时界面显示打包演示数据。

## 功能范围与权限

- 工作台（全部身份）：按当前登录身份展示待处理预警、任务状态统计、按逾期与截止时间排序的待办事项和近期通知；平台管理员还可查看业务概览。点击卡片或条目可跳转到对应页面或打开预警、任务详情。
- 预警评估（仅平台管理员）：按来源部门、来源记录、涉及人员、业务维度、风险等级、核实状态和评估状态检索。登记来源记录后进入身份核实，可关联人员、标记身份无法确认或重新打开核实；评估结论为「无需形成任务」或「形成任务」（形成任务至少创建一项任务）。支持更正风险类别/等级、合并未关联任务的预警、撤销合并并逐项拆分任务归属、重新评估并按任务决定是否撤销、补建任务以及记录并处理来源数据更正/撤回。预警详情分别展示评估结论与关联任务进度。
- 任务办理（按服务端角色范围）：平台管理员查看全部任务，分管单位管理员查看本单位任务，责任人查看指派给本人的任务；已办结任务对经手人员保留查看与追加跟进。任务从待分派进入办理中、待审核，审核通过办结或退回继续办理；支持指派、改派、跨单位调整、提交反馈（无法完成/不适用须填原因）、审核、延期申请与决定、撤销任务或申请撤销、追加跟进、创建关联任务以及生成到期/逾期提醒。「我的通知」只显示当前身份接收的通知。
- 重点人员、宣教活动、走访记录（仅平台管理员）：关注标签可在防自杀、防犯罪、防性侵和其他四类中多选；停用人员不删除历史记录且不能关联到新走访或预警，启用状态与管控状态分开维护。宣教活动区分场次与覆盖人次；走访区分去重人数与走访次数；各页统计随筛选条件变化、可检索、查看详情与业务统计。
- 测试账号（仅平台管理员）：为人员目录中已有人员创建登录账号、启停账号（停用即撤销会话；不能停用当前登录账号或最后一个启用的平台管理员）、重置密码（撤销该账号全部会话）。不开放注册、自助改密、找回密码、MFA 或在线改角色/单位。
- 手机端（责任人 H5，`/m/`）：首版仅提供责任人的任务办理流程（登录、我的任务、任务详情、提交反馈、申请延期、追加跟进），不扩大现有服务端权限，也不显示预警、重点人员等责任人不可见的内容；平台管理员和分管单位管理员仍用后台，手机端仅提示其使用后台。

## 大屏对照原稿

建议以 1920 × 1080、浏览器缩放 100% 查看；其他宽高比下按较短边等比缩放并居中。中文字体取决于操作系统。

默认展示全部 19 条初始预警，右侧为防性侵指标。点击业务页签可联动筛选地图和流水，再点一次或点击流水标题旁的分类标签可恢复全部。未接入共享 API 时默认每 7 秒模拟推送一条预警；点击地图点位或流水可查看预警详情。登录平台管理员账号且大屏共享接口正常时，可点击有对应业务实体的非零指标查看当前共享记录；其它数值没有名单弹窗。

| 示例地址                                     | 效果                                                       |
| -------------------------------------------- | ---------------------------------------------------------- |
| `/?noanim`                                   | 关闭动画和自动推送，时钟继续更新                           |
| `/?noanim&mapf=crime`                        | 直接查看防犯罪。可选 `all`、`sex`、`crime`、`sui`、`other` |
| `/?noanim&mapdemo`                           | 打开首条预警详情                                           |
| `/?noanim&maptoast`                          | 展示新预警提示                                             |
| `/?noanim&dmdemo=preventionSexual.total` | 共享数据已加载后，打开防性侵重点人员明细（需平台管理员会话） |
| `/?noanim&helptip=totalWcn`                  | 打开统计口径说明                                           |

明细按共享业务记录筛选并分页，末页只显示实际记录；宣教活动人次指标的明细按实际活动场次列出，并显示每场覆盖人数。人工维护汇总没有业务记录时不生成明细。

## 复用与维护

- 后台基于 [Art Design Pro 免费版 f3aaf58](https://github.com/Daymychen/art-design-pro/tree/f3aaf58eec1a0e988f162352c33862327a484f95) 的 `clean:dev` 脚手架，保留 [MIT 许可](admin/LICENSE)。菜单与路由见 `admin/src/router/routes/staticRoutes.ts`；登录页位于 `admin/src/views/login/`，账号管理位于 `admin/src/views/accounts/`；业务逻辑在 `admin/src/business/`，工作台、预警评估与任务办理、重点人员/宣教活动/走访页面分别位于 `admin/src/views/workbench/`、`admin/src/views/workflow/`、`admin/src/views/business/`；API 客户端与 CSRF 处理见 `admin/src/api/business.ts`，认证状态见 `admin/src/store/modules/auth.ts`。
- 大屏 `src/App.vue` 使用 [v-scale-screen](https://github.com/Alfred-Skyblue/v-scale-screen) 2.3.0 适配大屏并负责页面状态和弹窗切换；`src/components/` 包含概览、业务面板、地图流水、图表及弹窗；`src/data/` 集中维护指标数值、统计口径、县界坐标、预警和明细样本；共享 API 接入与状态在 `src/api/screen.js`、`src/data/screenSync.js`、`src/data/liveMetrics.js`、`src/components/DataStatus.vue`。
- `src/map.js` 使用 [Leaflet](https://leafletjs.com/) 1.9.4 展示县界、乡镇、预警点位及在线底图；`src/components/LineChart.vue` 按需加载 [Apache ECharts](https://echarts.apache.org/) 5.5.0。
- 运行时不需要外部脚本 CDN。卫星影像和路网沿用原稿的高德在线瓦片地址，浏览器需能访问 `webst01` 至 `webst04.is.autonavi.com`；断网时仍可查看本地县界、点位、流水和统计面板。正式部署前请确认底图服务授权与可用性。

## 当前边界与验证说明

- **已部署共享演示环境，非正式生产**：云服务器（OpenCloudOS 9.6 + Nginx 1.29 + Node.js 24 + MySQL 8.4）已上线公网 IPv4 + 可信 Let's Encrypt IP HTTPS（约 160 小时短周期证书，certbot 定时续期并自动重载 Nginx）；MySQL 仅监听 `127.0.0.1`，API 仅监听 `127.0.0.1:3210`，静态页有共享 Basic 访客门、`/api/` 由后端会话/CSRF 保护；宝塔面板保持在 8888 未被修改。运维细节、续期与备份证据及回滚步骤见 [deploy/README.md](deploy/README.md) 与 [docs/server-operations.md](docs/server-operations.md) 第 8 节。
- 已在真实 MySQL 和真实 HTTPS 反向代理上完成端到端验证：迁移/bootstrap、24 个账号登录、Cookie 标记、CSRF 失败 403、旧 `expectedRevision` 409、并发写入一成功一冲突、跨角色/越权 403、大屏接口登录 200 / 匿名 401、服务重启后会话保持、业务备份恢复、全库 dump 恢复演练、浏览器真实登录与页面渲染（HTTPS smoke 34/34，浏览器 smoke 14/15，唯一失效为登录前匿名大屏按设计 401 的 console 日志）。
- 刻意保留的限制：到期/逾期提醒无后台定时调度（需显式调用 `runDueReminders` 命令）；业务持久化为演示规模（事务内全量重写业务表），依赖单行锁与全局 revision，不适合高并发生产写入；账号能力有限；大屏无共享来源的指标、历史趋势与地图坐标继续使用合成演示数据；手机端首版只做责任人网页版（不做微信接入、推送、短信、附件上传、定位、录音、电子签名或离线办理），且 `/m/` 仅部署在共享演示环境、尚非生产服务；备份只有本机保留（无远程/异地备份、无备份加密，无高可用）；IP HTTPS 证书为短周期，依赖本机定时续期；云安全组当前未公网放行 8888 与 3306（3306 仅回环，8888 面板进程在本机运行）。
- 所有演示数据均为合成数据；发现疑似真实个人信息或凭据泄漏时应立即停止演示并清理。

验证命令（按目录执行）：根目录 `npm run build`；`admin/` 下 `corepack pnpm build`（含 `vue-tsc --noEmit`）；`mobile/` 下 `npm --prefix mobile run typecheck`、`npm --prefix mobile run build`；`server/` 下 `npm run typecheck`。已有测试脚本：根目录 `npm test`、`admin/` 下 `corepack pnpm test`、`mobile/` 下 `npm --prefix mobile test`、`server/` 下 `npm test`。
