# 共享后端部署与运维（server/）

本文件只描述服务端与 MySQL；反向代理、IP HTTPS 证书与服务器变更按部署工单执行。任何真实密码、session secret、数据库密码或备份路径配置都由服务器环境安全提供，**不得写入仓库、命令历史或日志**。

## 1. 运行要求

- Node.js >= 24（推荐 24.x）。服务端直接运行 TypeScript，依赖 Node 原生类型剥离，**无需构建 dist**；代码未使用 `enum`、装饰器、参数属性或 `namespace`，`server/tsconfig.json` 已开启 `erasableSyntaxOnly`。
- MySQL 8.x（建议），只监听 `127.0.0.1:3306`；不对公网开放端口。
- 入口：在 `server/` 目录执行 `node src/index.ts`，或绝对路径 `node /opt/yangguang-mumiao/server/src/index.ts`。
- 默认监听 `127.0.0.1:8787`；**部署要求端口 3210 时设置 `YM_PORT=3210`**。应用只绑定回环地址，由本机 nginx 终止 HTTPS 并反代。

## 2. 环境变量（全部 `YM_*`）

所有脚本与服务读取同一套环境变量；`server/.env` 若存在会被 `process.loadEnvFile` 自动加载，外部环境变量优先（生产建议由 systemd `EnvironmentFile` 注入，文件权限 `0600`，不提交 git）。

| 变量 | 必需 | 默认 | 说明 |
| --- | --- | --- | --- |
| `NODE_ENV` | 建议 | `development` | 生产设 `production` |
| `YM_HOST` | 否 | `127.0.0.1` | 监听地址，保持回环 |
| `YM_PORT` | 部署设 `3210` | `8787` | API 监听端口 |
| `YM_TIMEZONE` | 否 | `Asia/Shanghai` | 业务时间字符串使用的时区 |
| `YM_DB_HOST` | 否 | `127.0.0.1` | MySQL 地址 |
| `YM_DB_PORT` | 否 | `3306` | MySQL 端口 |
| `YM_DB_USER` | **是** | — | 应用数据库账号 |
| `YM_DB_PASSWORD` | **是** | 空 | 数据库密码，由环境注入 |
| `YM_DB_NAME` | 否 | `yangguang_mumiao` | 只能包含字母、数字、下划线 |
| `YM_DB_POOL_SIZE` | 否 | `10` | 连接池大小 |
| `YM_DB_SSL_CA` | 建议（MySQL 8.4） | 未设置 | CA 文件路径（如 `/var/lib/mysql/ca.pem`）；设置后 mysql2 以 TLS 连接并 `rejectUnauthorized: true`、最低 `TLSv1.2`，避免 `caching_sha2_password` 在非 TLS 连接上索取 RSA 公钥 |
| `YM_DB_ALLOW_PUBLIC_KEY_RETRIEVAL` | 否 | `false` | 仅无 TLS 的本地联调显式设为 `true`；生产不得依赖此开关 |
| `YM_COOKIE_SECURE` | 否 | `true` | 默认启用 Secure；仅本地 HTTP 联调设 `false` |
| `YM_COOKIE_SAMESITE` | 否 | `Lax` | 可选 `Lax` / `Strict` |
| `YM_COOKIE_NAME` | 否 | `ym_session` | 会话 Cookie 名 |
| `YM_CSRF_COOKIE` | 否 | `ym_csrf` | CSRF Cookie 名，前端需读取并回传 `X-CSRF-Token` |
| `YM_SESSION_TTL_MINUTES` | 否 | `720` | 会话有效期（分钟） |
| `YM_ALLOWED_ORIGINS` | 否 | 空 | 额外允许的同源 Origin（逗号分隔）；留空则校验 Origin Host == 请求 Host |
| `YM_TRUST_PROXY` | 反代时必须设 `true` | `false` | 仅当连接来源属可信代理时信任覆盖后的客户端地址头 |
| `YM_TRUSTED_PROXIES` | 否 | `127.0.0.1,::1,::ffff:127.0.0.1` | 可信代理地址列表（逗号分隔） |
| `YM_LOGIN_IP_MAX_FAILURES` | 否 | `20` | 同一 IP 在窗口期内最大失败次数 |
| `YM_LOGIN_WINDOW_MINUTES` | 否 | `15` | 失败计数窗口 |
| `YM_LOGIN_LOCK_MINUTES` | 否 | `15` | 达到阈值后的锁定时长（与窗口取较大值） |
| `YM_BODY_LIMIT_BYTES` | 否 | `2097152` | 请求体上限（含照片 data URL） |
| `YM_BACKUP_DIR` | 建议 | `server/backups` | 业务备份与重置前备份目录；生产如 `/var/lib/yangguang-mumiao/backups` |
| `YM_CREDENTIALS_FILE` | 否 | 备份目录下时间戳文件 | 仅 bootstrap 随机生成演示账号密码时写入，权限 `0600` |
| `YM_DEMO_PASSWORD` | 否 | 未设置 | 仅本地/演示：为全部预置账号设统一密码（需符合密码策略）；生产建议不设，改用随机密码文件或 `--username/--password-env` |

## 3. MySQL 初始化（可重复执行）

1. 确认 MySQL 只监听本机（如 `bind-address = 127.0.0.1`）。
   - MySQL 8.4 默认认证插件为 `caching_sha2_password`。在非 TLS 连接上 mysql2 首次认证需要获取 RSA 公钥，默认会被拒绝（`allowPublicKeyRetrieval` 报错）。**生产优先启用服务端 TLS 并在环境设置 `YM_DB_SSL_CA`**（如 `/var/lib/mysql/ca.pem`；mysql2 会以 CA 校验服务端并使用最低 TLS 1.2）。不要用 `YM_DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` 作为生产方案；该开关仅用于本地无 TLS 联调。
   - 服务与 `migrate`/`bootstrap`/备份脚本共用同一套 `YM_DB_*` 连接选项（含 `YM_DB_SSL_CA`）。
2. 由管理员创建数据库、账号与最小权限（密码在服务器本地生成，勿写入仓库）：

   ```sql
   CREATE DATABASE IF NOT EXISTS yangguang_mumiao
     CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'yang_app'@'127.0.0.1' IDENTIFIED BY '<在服务器生成的强密码>';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES
     ON yangguang_mumiao.* TO 'yang_app'@'127.0.0.1';
   FLUSH PRIVILEGES;
   ```

   若 `YM_DB_USER` 没有 `CREATE DATABASE` 权限，迁移脚本在数据库已存在时可继续（会回退验证连接）。

3. 配置环境文件（例如 `/etc/yang/yang.env` 或 `/etc/yangguang-mumiao/server.env`，`chmod 600`，属主为运行用户/`root`）。所有 `YM_DB_*` 变量对服务与脚本共享。
   - 服务由 systemd `EnvironmentFile=/etc/yang/yang.env` 注入；手工运行脚本时不会自动读取该路径（脚本只自动加载 `server/.env`），请显式传入同一环境，例如：

     ```sh
     cd /opt/yang/server
     node --env-file=/etc/yang/yang.env scripts/migrate.ts
     node --env-file=/etc/yang/yang.env scripts/bootstrap.ts
     ```

     （`--env-file` 要求 Node >= 20.6；也可 `set -a; . /etc/yang/yang.env; set +a` 后运行。若把变量写在 `server/.env`，则脚本与服务均可直接读取。）
4. 安装依赖（仅首次/变更后）：

   ```sh
   cd /opt/yangguang-mumiao/server
   npm ci --omit=dev    # 或 npm install --no-audit --no-fund；本机需要 typescript/@types/node 时才用完整安装
   ```

   生产运行不需要 `typescript`/`@types/node`（仅类型检查用）。

5. 执行迁移：

   ```sh
   node scripts/migrate.ts
   ```

   - 创建 `schema_migrations` 表，按文件名顺序执行 `server/migrations/*.sql`，已执行版本跳过；`001_init.sql` 使用 `CREATE TABLE IF NOT EXISTS`，重复执行安全。
   - 输出 `数据库迁移完成：host:port/db`。

6. 初始化业务种子与账号：

   ```sh
   node scripts/bootstrap.ts
   ```

   行为：
   - 自动执行迁移；
   - 若 `business_meta.initialized = 0`，写入初始合成业务数据（`revision = 1`）；已初始化则跳过，不会覆盖现存业务数据；
   - 若账号表为空/缺失，按人员目录创建预置账号（用户名 = 人员目录编号，如 `admin-1`、`unit-1`、`person-1`…），角色含平台管理员、分管单位管理员、责任人；
   - 随机初始密码只写入 `YM_CREDENTIALS_FILE` 或 `YM_BACKUP_DIR/bootstrap-credentials-<时间>.txt`（0600），**不打印到 stdout/日志**；请妥善保存后尽快移除。
   - 生产推荐不创建全部演示账号：

     ```sh
     node scripts/bootstrap.ts --no-demo-accounts \
       --username <管理员用户名> --password-env YM_ADMIN_PASSWORD --staff-id admin-1
     ```

     密码从环境变量读取，避免出现在命令行参数/历史中。`--staff-id` 必须是人员目录中已有编号（默认等于用户名）。

## 4. 启动服务（systemd 示例）

```ini
[Unit]
Description=Yangguang Mumiao shared demo API
After=network.target mysqld.service
Wants=mysqld.service

[Service]
Type=simple
User=yangapp
Group=yangapp
WorkingDirectory=/opt/yangguang-mumiao/server
EnvironmentFile=/etc/yangguang-mumiao/server.env
ExecStart=/usr/bin/node /opt/yangguang-mumiao/server/src/index.ts
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/yangguang-mumiao/backups

[Install]
WantedBy=multi-user.target
```

- `ExecStart` 的 node 路径以服务器 `command -v node` 为准（需 Node >= 24）。
- 如不使用 systemd，也可由现有进程管理工具托管同一命令；入口不需要构建步骤。
- 健康检查：`curl -sS http://127.0.0.1:3210/api/health`（返回 `{"ok":true,...}`）。

## 5. 反向代理（同源 HTTPS）要点

- nginx 将 HTTPS 请求反代到 `http://127.0.0.1:3210`；`/api/` 不缓存。
- 必须保留原 `Host`，并**覆盖**（不是追加）客户端地址头；应用只信任 `YM_TRUSTED_PROXIES`（默认本机回环）的覆盖头：

  ```nginx
  location /api/ {
      proxy_pass http://127.0.0.1:3210;
      proxy_http_version 1.1;
      proxy_set_header Host $http_host;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_set_header X-Forwarded-For $remote_addr;
      proxy_set_header X-Forwarded-Proto $scheme;
      proxy_read_timeout 30s;
  }
  ```

- 环境设 `YM_TRUST_PROXY=true`、`YM_COOKIE_SECURE=true`；若外部访问的 Origin 与 `Host` 不一致（例如额外域名/端口），在 `YM_ALLOWED_ORIGINS` 显式列出。
- 登录限速与审计使用 `X-Real-IP`（优先）或覆盖后的 `X-Forwarded-For`；若代理不覆盖这些头，请保持 `YM_TRUST_PROXY=false`（此时所有请求来源都会是代理地址，IP 级限速粒度下降）。
- 静态前端与 `/api/` 必须同源，浏览器才会发送 `ym_session` Cookie；Cookie 默认 `Secure`，必须经 HTTPS 访问。
- 大屏与后台共用同一个登录会话；`/api/screen/overview`、`/api/screen/alerts` 未登录返回 `401`，大屏前端应引导登录或回退到演示数据。

## 6. 备份与恢复

### 业务数据备份（不含账号/会话）

- 手动导出当前业务快照：`node scripts/backup.ts` → 写入 `YM_BACKUP_DIR/business-manual-<时间>-r<revision>.json`（0600）。
- 恢复业务数据：`node scripts/restore-business.ts --file <备份.json>`，事务内替换业务表并将 revision +1；**不删除也不修改账号、会话**。
- 平台管理员在后台执行 `resetDemoData`（`{ confirm: true }`）时，先自动写 `business-reset-*.json` 备份，再重置业务演示数据；账号与会话保留，旧会话继续有效（仅业务 revision 增加）。

### 全库备份（含账号哈希，需更严格保护）

`mysqldump` 可备份全部表；为避免密码出现在命令行，使用权限 `0600` 的选项文件：

```ini
# /etc/yangguang-mumiao/backup.cnf  (chmod 600)
[client]
host=127.0.0.1
port=3306
user=yang_backup
password=<服务器本地保存>
```

```sh
mysqldump --defaults-extra-file=/etc/yangguang-mumiao/backup.cnf \
  --single-transaction --routines --triggers \
  yangguang_mumiao | gzip > /var/lib/yangguang-mumiao/backups/db-$(date +%Y%m%d-%H%M%S).sql.gz
```

恢复：

```sh
gunzip < /var/lib/yangguang-mumiao/backups/db-<时间>.sql.gz | \
  mysql --defaults-extra-file=/etc/yangguang-mumiao/backup.cnf yangguang_mumiao
```

- 备份文件含账号密码哈希与会话哈希，勿放入 git/日志/公开目录；目录建议 `0700`、文件 `0600`，按保留策略清理。
- 当前共享演示服务器已启用每日全库备份定时器（`deploy/yang-db-backup.timer` → `/usr/local/sbin/yang-db-backup.sh`，每日 03:30 + 最多 15 分钟随机延迟，保留 7 天，输出 `/var/lib/yang/db-backups/db-<UTC>.sql.gz`，`0600`）与业务数据备份目录 `/var/lib/yang/backups`（`0700`，服务用户 `yang`）。备份使用最小权限账号 `yang_backup@127.0.0.1`（仅 `SELECT, LOCK TABLES, SHOW VIEW, TRIGGER, EVENT`），凭据保存在 `/etc/yang/backup.cnf`（`0600`，TLS `VERIFY_CA`），不出现在命令行。
- 备份恢复演练已在独立数据库验证：解压最新 dump 导入临时库得到 12 张表、`accounts=24`、`business_meta.revision` 与生产一致，验证后删除临时库；`restore-business.ts --file` 也在临时库验证（只替换业务数据、不动账号/会话）。
- 仍未内置远程/异地备份、备份加密与高并发下的备份一致性以外的运维自动化；生产上线前应增加异机备份。

## 7. 可写路径与权限

- 运行用户只需对 `YM_BACKUP_DIR` 可写（建议 `/var/lib/yangguang-mumiao/backups`，属主 `yangapp:yangapp`，`0700`；备份文件 `0600`）。仅平台管理员执行重置或运行 `scripts/backup.ts` 时写入。
- 如使用 `YM_CREDENTIALS_FILE`，bootstrap 运行用户需对该目录可写。
- 源码目录、`node_modules`、`.env` 只读；日志输出到 stdout/stderr（systemd journal）。
- MySQL 数据目录由 `mysqld` 维护，应用账号不接触文件系统。
- 不要把 `server/.env`、`server/backups/`、`*.local` 提交到 git（已在 `.gitignore` 忽略）。

## 8. 验证清单

以下项目已在当前共享演示服务器（OpenCloudOS 9.6 + Nginx + Node.js 24 + MySQL 8.4，同源 HTTPS `https://<public-ip>/`、`/admin/`、`/api/`）实际执行并通过（HTTPS smoke 34/34、浏览器 smoke 14/15，其中唯一 1 条为登录前匿名大屏请求按设计返回 401 引发的浏览器 console 日志）：

- `curl -sS http://127.0.0.1:3210/api/health`（以及经 HTTPS 的 `/api/health` 返回 200）。
- 若报 `Server requested authentication using caching_sha2_password ... allowPublicKeyRetrieval`，设置 `YM_DB_SSL_CA=/var/lib/mysql/ca.pem`（或服务器实际 CA 路径）并确认 MySQL loopback TLS 已启用，勿改用公钥获取开关。
- 未登录访问 `GET /api/business/bootstrap`、`GET /api/screen/overview` → `401`。
- 登录后（同源、HTTPS）`GET /api/auth/me` 返回 `actor` 与 `csrfToken`；写命令必须带 `X-CSRF-Token`。
- 两个浏览器用不同账号同时编辑：后提交者应收到 `409 revision_conflict` 并刷新；前端不应静默覆盖。
- 平台管理员执行重置：`YM_BACKUP_DIR` 出现 `business-reset-*.json`，账号仍可登录（密码未被重置，除非单独调用账号密码重置接口；该接口会撤销该账号会话）。
- 大屏接口未登录 `401`；登录后返回共享投影，`demoNotice.metrics` 明确列出继续使用合成演示数据的指标。

## 9. 已知限制

- 业务持久化采用事务内全量删除并重写业务表（演示规模，保证顺序与一致性）；数据量增长后需改为增量持久化。
- 写入串行化依赖 `business_meta` 单行锁与全局 revision，适合单机演示环境的高并发写入不适用。
- 未内置到期提醒定时器（需显式调用 `runDueReminders` 或后续增加 worker）。
- 账号仅支持预置/平台管理员创建、启停、重置密码；无注册、自助改密、MFA。
- 大屏中无共享数据来源的指标、历史趋势和地图坐标继续使用合成演示数据，并在响应与界面中标注。
- 已在真实 MySQL 8.4（TLS，`YM_DB_SSL_CA`）和真实 HTTPS 反向代理上完成端到端验证：迁移/bootstrap、24 个账号登录、Cookie 标记、CSRF 拒绝、旧 `expectedRevision` 409 冲突、同 revision 并发写一成功一冲突、跨角色/越权 403、大屏接口登录 200 / 匿名 401、服务重启后会话保持、业务备份与恢复、全库 dump 恢复演练、浏览器真实登录与页面渲染。生产级压测与异地灾备不在演示验证范围内。
