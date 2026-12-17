Status: resolved

# 服务端 API、MySQL 与权限

实现 TypeScript API 服务、MySQL 迁移/模型、合成种子、服务端账号认证/会话、按角色和数据范围授权、业务 API、轮询版本/乐观并发控制、备份与管理员共享重置。优先复用现有领域验证和工作流规则，但把服务端作为唯一信任边界。交付安全配置模板，不提交任何真实凭据。

Acceptance:
- MySQL 初始化可重复执行；测试账号密码哈希保存。
- 未认证请求被拒绝，越权角色/范围在服务端被拒绝。
- 现有预警和任务不变量与历史行为得到保留。
- 并发更新失败明确返回冲突，不静默覆盖。
- 备份恢复及业务重置不会删除账号。

## Answer

已实现并在真实 MySQL 8.4（TLS，`YM_DB_SSL_CA`）与真实 HTTPS 反向代理上验证：

- `server/` 提供迁移、合成种子、bootstrap 账号、会话（scrypt 哈希、HttpOnly/Secure/SameSite Cookie、CSRF 双提交、登录限速）、角色/单位/责任人范围授权、全部业务命令与 `expectedRevision` 乐观并发校验；`npm run typecheck` 通过、后端测试 24/24 通过。
- 真实环境 smoke（HTTPS，34/34）：未登录访问 `/api/business/bootstrap`、`/api/screen/overview`、`/api/screen/alerts` 均 401；管理员 `admin-1` 登录 200（跨源 Origin 登录 403 `origin_mismatch`）；缺少 `X-CSRF-Token` 写入 403 `csrf_failed`；旧 `expectedRevision` 返回 409 `revision_conflict`；同一 revision 两个并发命令一个 200、一个 409；责任人 `person-1` 的 `resetDemoData`/`registerAlert` 与 `/api/admin/accounts` 均 403；登出后 `/api/auth/me` 401；API 进程重启后已有会话仍 200。
- 备份与恢复：`scripts/backup.ts` 写入 `/var/lib/yang/backups/business-manual-*.json`；`scripts/restore-business.ts --file` 在独立临时库验证（revision +1，账号/会话不受影响），临时库已删除。业务重置前自动写 `business-reset-*.json`，24 个账号保留。
- 每日全库备份：`yang-db-backup.timer` → `/usr/local/sbin/yang-db-backup.sh`（最小权限 `yang_backup@127.0.0.1`，`/etc/yang/backup.cnf` 0600/TLS），dump 已恢复到临时库验证 12 张表、`accounts=24`，临时库已删除。
- 证据位置：`deploy/README.md`、`docs/server-operations.md` 第 6/8 节、`.scratch/shared-backend-mysql/map.md`。
