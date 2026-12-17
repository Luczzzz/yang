# server/ — 阳光沐苗共享后端

Node.js 24 + TypeScript（原生类型剥离，无需构建）+ MySQL 的共享演示 API。认证、角色/单位/责任人数据范围、工作流规则均在服务端执行；浏览器只提交具名命令与 `expectedRevision`，不提交可信身份或时间。

- API 契约与命令清单：[../docs/server-api.md](../docs/server-api.md)
- 部署、MySQL、备份恢复与环境变量：[../docs/server-operations.md](../docs/server-operations.md)

## 目录

```
server/
  src/
    index.ts              入口（node src/index.ts，默认 127.0.0.1:8787，可用 YM_PORT=3210）
    config.ts             环境变量解析与安全默认
    errors.ts             HTTP 错误模型
    auth/                 scrypt 密码、会话 Cookie、CSRF、登录限速、账号
    db/                   mysql2 连接池、事务、迁移执行器
    domain/               复用 admin/src/business 的纯领域模型快照（提交 27c942b）
    business/             业务快照读写、命令分发、重置前备份、投影
    screen/               大屏 overview/alerts 共享投影
    http/                 Node HTTP 路由、安全响应头、请求体限制
  migrations/001_init.sql 账号/会话/登录尝试/业务表 schema
  scripts/
    migrate.ts            可重复执行的迁移
    bootstrap.ts          迁移 + 空库种子 + 预置/自定义账号
    backup.ts             手动导出业务 JSON 备份
    restore-business.ts   从业务 JSON 恢复（不动账号/会话）
  tests/                  后端单元测试（node --test）
  .env.example            环境变量模板（不含真实凭据）
```

## 本地启动

```sh
cd server
npm install --no-audit --no-fund
cp .env.example .env      # 填入本机 MySQL 账号/密码、YM_DB_SSL_CA（MySQL 8.4）; 本地 HTTP 联调设 YM_COOKIE_SECURE=false
node scripts/migrate.ts
node scripts/bootstrap.ts # 预置账号随机密码写入 YM_BACKUP_DIR 下 0600 文件
node src/index.ts
```

MySQL 8.4 默认 `caching_sha2_password`：优先配置 `YM_DB_SSL_CA=/var/lib/mysql/ca.pem` 走 TLS；`YM_DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` 仅限无 TLS 本地联调，不能用于生产。`migrate`、`bootstrap`、备份/恢复与服务共用 `YM_DB_SSL_CA` 与 `YM_DB_*` 环境变量。

常用命令：

```sh
npm run typecheck   # tsc --noEmit
npm test            # node --test tests/*.test.ts
npm run dev         # node --watch src/index.ts
npm run migrate / bootstrap / backup
node scripts/restore-business.ts --file <备份.json>
```

## 契约固定点

- 统一命令端点：`POST /api/business/commands { name, args, expectedRevision }`。
- `saveRecord` 固定契约 `args { input: Entry }`；兼容前端现状 `{ row: Entry }` 与直接 Entry；别名 `save`。
- `createRelatedTask` 固定契约 `args { sourceTaskId, input }`；兼容 `{ taskId, input }`。
- `resetDemoData`（别名 `reset`）需 `{ confirm: true }`，仅平台管理员；先写业务备份，不删账号。
- 所有已认证写请求需 `X-CSRF-Token`（值等于 `ym_csrf` Cookie 且与会话绑定）。
- 大屏接口 `GET /api/screen/overview`、`GET /api/screen/alerts` 同样要求已登录会话；响应不包含人员姓名与来源记录。

## 领域快照来源

`src/domain/` 复制自 `admin/src/business/{model,workflow,workflow-shared,workflow-validation,seed}.ts`（提交 `27c942b`），只把相对导入改为带 `.ts` 扩展名，未复制 Vue/store 代码。服务端以会话账号构造 `Actor`、强制服务器时间与权限校验；领域快照更新需同步并重新跑 `npm test` 与 `npm run typecheck`。

## 已知限制

见 `docs/server-api.md` 末节与 `docs/server-operations.md` 第 9 节；重点：业务持久化是演示规模的事务内全量重写、提醒无后台定时器、无注册/自助改密/MFA、大屏无来源指标继续使用演示数据，以及本次未连接真实 MySQL 跑集成测试（仅类型检查 + 19 个单元测试）。
