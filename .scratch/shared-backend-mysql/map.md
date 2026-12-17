# Shared backend and MySQL demo

## Notes

- Confirmed target: public IPv4-only access, trusted short-lived IP HTTPS certificate with automatic renewal.
- Current server: OpenCloudOS 9.6, 3.6 GiB RAM, 35 GiB free; 宝塔 panel on port 8888 and `site_total.service`; no Nginx, MySQL, Node, Docker. Do not disturb existing panel/service; MySQL loopback only.
- Build shared multi-user demo with synthetic data, Node.js/TypeScript, MySQL, server-side identity/authorization, backend refresh every 10 seconds and screen every 30 seconds, conflict detection, administrator account management/reset-with-backup.
- User approved same-host MySQL, full currently modeled business flows, role accounts/no registration, share-linked screen data, downtime at first deployment.
- The existing local model can calculate entities it actually contains. Full legacy screen metrics, historical trends, and map coordinates are not present in the business model and must remain explicitly demo-only until domain data exists.
- Do not put server secrets in repo. Password from conversation should be rotated before further password-based server work.

## Decisions-so-far

- MySQL over PostgreSQL, confirmed explicitly by user.
- Q15 IP-only trusted HTTPS cert with automatic renewal, confirmed by user.
- Spec: `.scratch/shared-backend-mysql/spec.md`
- ADR: `docs/adr/0002-mysql-backed-shared-demo.md`

## Tickets

- 01 server API and MySQL: `.scratch/shared-backend-mysql/issues/01-server-api-and-mysql.md`
- 02 admin and screen API: `.scratch/shared-backend-mysql/issues/02-admin-and-screen-api.md`
- 03 server deployment and IP HTTPS: `.scratch/shared-backend-mysql/issues/03-server-and-ip-https-deployment.md` — **resolved** (deployed, HTTPS + Basic gate, renewal timer + dry-run, daily DB backup verified). Evidence in `deploy/README.md` and `docs/server-operations.md`.
- 01 server API and MySQL — **resolved** (real MySQL 8.4 TLS smoke 34/34, concurrency/CSRF/role checks, backup + restore rehearsed). Evidence in issue 01 Answer.
- 02 admin and screen API — **resolved** (latest builds deployed, browser login + shared screen verified via Playwright). Evidence in issue 02 Answer.

## Deployed environment (actual evidence)

- Host: OpenCloudOS 9.6 x86_64, public IPv4 + Let's Encrypt IP HTTPS (shortlived ~160 h, issued 2026-12-17 06:16 UTC, expires 2026-12-23 22:16 UTC), Nginx 1.29.8 + Node.js 24.24.0 + MySQL 8.4.13 (loopback only, TLS CA via `YM_DB_SSL_CA=/etc/yang/mysql-ca.pem`).
- 宝塔面板未动：仅备份 `/var/backups/yang/panel-config-20261217-151056.tar.gz`；本机 dnf/yum 的 nginx/mysql exclude 已备份并解除以安装包。面板进程仍在 8888（云安全组当前未公网放行 8888；3306 仅回环）。
- Access model: static pages (`/`, `/admin/`) behind shared HTTP Basic visitor gate (`/etc/nginx/yang-gate.htpasswd`); `/api/` explicitly skips the gate (backend session/CSRF/role checks enforce auth); HTTP 80 only ACME + 308 to HTTPS; HSTS 1 day initially.
- API: `/opt/yang/server` (Node 24 runs `src/index.ts`, no dist), `yang.service` active on `127.0.0.1:3210`; env `/etc/yang/yang.env` (0600); `YM_TRUST_PROXY=true`, nginx overwrites `X-Forwarded-For` with `$remote_addr` and keeps `Host $http_host`.
- Static: `/var/www/yang` (screen `index-VegwG2Ji.js`) + `/var/www/yang/admin` (`index-Dy1P_UX0.js`); previous tree `/var/www/yang.prev`; tarballs in `/var/backups/yang/web/`.
- Backups: daily full MySQL dump `yang-db-backup.timer` (03:30 + up to 15 min, retention 7 days, `/var/lib/yang/db-backups/db-<UTC>.sql.gz` 0600, least-privilege `yang_backup@127.0.0.1` in `/etc/yang/backup.cnf`), verified by restoring into a throwaway database (12 tables, `accounts=24`); business backups in `/var/lib/yang/backups` (0700, `yang`), business restore rehearsed in a throwaway database.
- Renewal: `certbot-renew.timer` enabled (03/09/15/21 local + randomized delay), deploy hook `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh`; manual `systemctl start certbot-renew.service` exit 0; `certbot renew --dry-run` recorded in `deploy/README.md`.
- Verification: HTTPS smoke 34/34 (anonymous 401, login/cookies/CSRF 403, stale revision 409, concurrent writes 200/409, cross-role 403, screen 200 after login, logout invalidation, session survives restart); browser smoke via Playwright (screenshots outside repo); backup/restore rehearsals; time/skew check confirmed real UTC 2026-12-17 against multiple public NTP servers and external HTTPS Date headers.
- Secrets: never in repo/logs. Repo-external 0600 files on the operator machine (`visitor-access.txt` = Basic gate + URL only; `accounts.txt` = 24 account credentials; `credentials.env` = DB/demo/gate values) and root-only files on the server (`/etc/yang/yang.env`, `/etc/yang/backup.cnf`, `/root/.yang-credentials`, `/root/yang-account-credentials.txt`).

## Fog

- Whether the existing panel has configured sites or data paths must be checked before any server mutation.
- Need rotate the previously disclosed SSH password before using password auth again; prefer install a dedicated SSH key.
- Check ACME client support and open 80/443 only after inspecting firewall/security-group and panel config.
- Deployment credentials (MySQL, cookie secret, bootstrap account password) must be entered out-of-band and excluded from git/logs.
- Runtime/API design must not make browser-supplied identity, time, role, or workflow state authoritative.
