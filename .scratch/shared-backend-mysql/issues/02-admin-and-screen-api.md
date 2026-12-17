Status: resolved

# 管理后台登录与共享 API、大屏数据联动

将管理后台 localStorage 数据源和可任意选择角色的演示身份切换替换为登录会话与服务端业务 API。增加测试账号管理和平台管理员确认后的共享数据重置。实现约 10 秒数据刷新及并发冲突提示。大屏关联指标从共享 API 每 30 秒刷新，无法由业务数据计算的展示继续使用合成数据。

Acceptance:
- 不同测试账号可以访问同一持久化数据，受服务端角色/范围约束。
- 登录、注销、会话过期和权限变化状态清晰。
- 账号启停/重置密码只允许平台管理员。
- 跨浏览器数据变更能按轮询延迟反映。
- 大屏联动统计取自共享数据，既有地图显示正常。

## Answer

已实现并部署验证：

- 后台（`admin/`）已改为 API 唯一业务数据源：登录页 `/admin/#/login`、账号管理 `/admin/#/accounts`、共享数据重置（二次确认 + 重置前自动备份）、约 10 秒轮询、编辑会话冻结轮询并固定 `baseRevision`、409 冲突提示与防重复提交；大屏（`src/`）通过 `src/api/screen.js` 同源请求 `/api/screen/overview` 与 `/api/screen/alerts`（约 30 秒轮询），未登录回退演示数据并显示登录入口；能由后台数据支撑的 8 项指标与流水接入共享 API，其余指标/地图/趋势保留明确标识的演示数据。
- 构建：根目录 `npm run build`、`admin/` 构建（含 `vue-tsc --noEmit`）通过；测试：根 21、后台 60、后端 24 通过。
- 部署：最新大屏产物 `index-VegwG2Ji.js` 与后台产物 `index-Dy1P_UX0.js` 已同步到 `/var/www/yang` 与 `/var/www/yang/admin`，经 HTTPS + Basic 访客门可访问（资源 200）。
- 真实浏览器 smoke（Playwright + Chromium，截图保存在运维机 repo 外 `~/.yang-deploy/screenshots/`）：匿名大屏先显示「登录后查看共享数据」与演示数据；通过 Basic 访客门后 `/admin/` 重定向登录页，`admin-1` 表单登录成功进入工作台，预警/任务工作区正常渲染；同浏览器会话返回 `/` 大屏后显示「共享数据 · 合成演示」，`/api/screen/overview` 与 `/api/screen/alerts` 均 200；唯一报告失败项为登录前匿名请求按设计要求返回的 401 console 徒日志，非缺陷。
- 证据位置：`README.md`、`PRODUCT.md`、`docs/server-operations.md`、`deploy/README.md`。
