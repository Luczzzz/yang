Status: resolved

# 云服务器部署与运维

在既有 OpenCloudOS 9.6 / 宝塔环境中安全部署共享演示服务。先检查并保留宝塔面板和现有服务配置；安装/配置隔离的站点代理、Node 服务和本机绑定的 MySQL。为公网 IPv4 配置可信 IP HTTPS 证书、自动续期和证书热加载，限制暴露端口，不公开 MySQL。建立定时备份与恢复步骤；生产密钥仅通过服务器安全配置输入。

Acceptance:
- 不改变已有面板访问和未知站点配置。
- HTTP/HTTPS 站点可访问；登录及 API 强制 HTTPS。
- MySQL 仅 localhost 可连；业务和账号数据可备份恢复。
- IP 证书续期自动化有执行状态检查。
- 回滚步骤清晰，秘密和备份不进仓库。

## Answer

已在目标云服务器（OpenCloudOS 9.6 x86_64）完成实际部署与验证：

- **面板保留**：先备份宝塔配置至 `/var/backups/yang/panel-config-20261217-151056.tar.gz`，未修改 `/www/server/panel/**` 任何文件或 8888 端口；仅解除宝塔写入 `/etc/dnf/dnf.conf`、`/etc/yum.conf` 的 nginx/mysql exclude（已备份 `.bak-yang`）以便安装发行版包。面板进程仍在本机 8888 监听；云安全组当前未公网放行 8888。
- **组件**：Nginx 1.29.8（自建 `nginx.service`，配置 `/etc/nginx/nginx.conf` + `/etc/nginx/conf.d/yang.conf`，原配置备份 `nginx.conf.orig`）、Node.js 24.24.0（官方 tarball SHA-256 校验，/opt/node + /usr/local/bin/node，直接运行 `src/index.ts` 无 dist）、MySQL 8.4.13（仅 `127.0.0.1:3306`，mysqlx 关闭，`/etc/my.cnf.d/yang.cnf`）、certbot 5.12.0（`/opt/certbot`）。
- **应用**：`/opt/yang/server` + `yang.service`（系统用户 `yang`，`ProtectSystem=strict`，`EnvironmentFile=/etc/yang/yang.env` 0600，监听 `127.0.0.1:3210`）；数据库 TLS 使用 `/etc/yang/mysql-ca.pem` + `YM_DB_SSL_CA`（caching_sha2_password 无需 RSA 公钥获取）；bootstrap 已运行（迁移 + 合成种子 + 24 个账号），初始密码仅写入 root-only 0600 文件；静态页 `/var/www/yang` + `/var/www/yang/admin` 已部署最新构建，旧版保留 `/var/www/yang.prev` 与 `/var/backups/yang/web/`。
- **访问与 HTTPS**：公网 IPv4 直连 80/443；Let's Encrypt IP 证书（`shortlived` 约 160 小时，签发 2026-12-17 06:16 UTC，到期 2026-12-23 22:16 UTC）；80 仅 ACME + 308 跳 HTTPS，不接受明文登录；静态页有共享 HTTP Basic 访客门（`/etc/nginx/yang-gate.htpasswd`，凭据仅在服务器 root-only 与运维机 repo 外 0600 文件），`/api/` 显式免除 Basic 门、由后端会话/CSRF/角色校验强制认证；HSTS 初始 `max-age=86400`。
- **续期**：`certbot-renew.timer` 已 enabled（每日 03/09/15/21 点 + 随机延迟）→ `certbot renew`，部署钩子 `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh` 重载 Nginx；手动 `systemctl start certbot-renew.service` exit 0；`certbot renew --dry-run` 已成功（“Congratulations, all simulated renewals succeeded”）。
- **备份**：每日全库备份 `yang-db-backup.timer`（03:30 + 最多 15 分，保留 7 天，`/var/lib/yang/db-backups/db-<UTC>.sql.gz` 0600，最小权限 `yang_backup@127.0.0.1` + `/etc/yang/backup.cnf` 0600 TLS）→ 已将最新 dump 恢复到独立临时库验证（12 张表、`accounts=24`）后删除；业务备份 `/var/lib/yang/backups` 与服务内重置前备份已验证，`restore-business.ts --file` 在临时库验证成功。
- **验证**：HTTPS smoke 34/34（匿名 401、登录 200、Cookie 标记、CSRF 403、旧 revision 409、并发写 200/409、跨角色 403、大屏接口登录 200/匿名 401、登出失效、重启后会话保持）；Playwright + Chromium 浏览器 smoke（截图保存在运维机 repo 外）；时间校对确认服务器与本机时钟与多家公网 NTP、外部 HTTPS Date 头一致（实际 UTC 2026-12-17），证书当前有效。
- **已知限制**：8888/3306 公网未放行（3306 仅回环；8888 需云安全组放行才能访问面板）；无远程/异地备份；IP 证书依赖本机定时续期；演示规模并发模型不适用于生产；HSTS 暂为 1 天。
- **回滚**：见 `deploy/README.md`（静态替换 `/var/www/yang.prev`、API 恢复 `/var/backups/yang/server/server-src-*.tar.gz` 并仅停 `yang.service`、Nginx 恢复 `nginx.conf.orig`）。
- **秘密**：全部凭据仅在服务器 root-only 文件与运维机 repo 外 0600 文件，未进仓库或日志。
