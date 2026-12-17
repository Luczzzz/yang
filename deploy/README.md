# Shared demo deployment

Target URL layout: `/` screen, `/admin/` business admin, `/m/` mobile H5 (responsibility-person workflow), `/api/` same-origin API. MySQL binds only to `127.0.0.1`; the API binds only to `127.0.0.1:3210`. Never commit `/etc/yang/yang.env`, DB credentials, session secrets, bootstrap passwords, private keys, or database backups.

The repository files here are templates only; real hostnames/IPs and secrets are filled on the server (public IP via `render-nginx.sh`). Keep `/www/server/panel` untouched — the 宝塔 panel keeps its own Python process on port 8888 and its own `/www/server/panel/vhost/` templates, which this deployment never reads or writes.

## Files

| File | Installed as | Purpose |
| --- | --- | --- |
| `nginx.conf` | `/etc/nginx/nginx.conf` | Standalone Nginx main config (includes `conf.d/*.conf`). |
| `nginx.yang.conf` | `/etc/nginx/conf.d/yang.conf` (final) | 80 ACME + redirect, 443 TLS for `__PUBLIC_IP__`, Basic visitor gate, `/api/` proxy to loopback, static `/` + `/admin/` + `/m/`. |
| `nginx.acme-bootstrap.conf` | `/etc/nginx/conf.d/yang.conf` (first run only) | Serves only `/.well-known/acme-challenge/` on port 80; everything else 503. |
| `nginx-security-headers.conf` | `/etc/nginx/yang-security-headers.conf` | HSTS (1 day initially), nosniff, frame, referrer, permissions headers. |
| `nginx.service` | `/etc/systemd/system/nginx.service` | Unit (the `nginx-core` RPM on OpenCloudOS ships no unit). |
| `yang.service` | `/etc/systemd/system/yang.service` | API service: Node 24 runs `/opt/yang/server/src/index.ts` directly (no `dist/`), `EnvironmentFile=/etc/yang/yang.env`. |
| `yang.env.example` | `/etc/yang/yang.env` | Production environment template; fill secrets on the host only. |
| `render-nginx.sh` | (local helper) | Substitutes `__PUBLIC_IP__` in a template; prints to stdout. |
| `mysql-backup.sh` | `/usr/local/sbin/yang-db-backup.sh` | Full MySQL dump with `0600` output and 7-day retention. |
| `yang-db-backup.service` / `yang-db-backup.timer` | `/etc/systemd/system/` | Daily full database backup (03:30 local, randomized delay up to 15 min, `Persistent=true`). |

## Installed topology and repository deployment target

- `/` — static screen build in `/var/www/yang`; `/admin/` — business admin build in `/var/www/yang/admin`; `/m/` — responsibility-person mobile H5 build in `/var/www/yang/m` (published 2026-12-17 UTC).
- `/api/` — Nginx proxies to `127.0.0.1:3210` with `Host $http_host`, `X-Real-IP $remote_addr`, **`X-Forwarded-For $remote_addr`** (overwrites client input), `X-Forwarded-Proto https`; `auth_basic off` there so the backend's own session/CSRF/role checks are authoritative.
- Static pages (`/`, `/admin/`, `/m/` and their assets) require a shared HTTP Basic visitor gate (`/etc/nginx/yang-gate.htpasswd`, mode 0640 `root:nginx`). The gate credential is distributed separately from the per-account demo credentials; it is an extra barrier, not application authentication.
- MySQL 8.4 (`mysqld.service`) listens on `127.0.0.1:3306` only (`/etc/my.cnf.d/yang.cnf`, `mysqlx=OFF`). App connects over TLS using `/etc/yang/mysql-ca.pem` (0644, copied from `/var/lib/mysql/ca.pem`) via `YM_DB_SSL_CA`; `caching_sha2_password` never uses RSA key retrieval.
- Runtime user `yang` (system user, nologin) owns `/opt/yang/server` and `/var/lib/yang` (`/var/lib/yang/backups` for business backups). `yang.service` runs with `ProtectSystem=strict`, `ReadWritePaths=/var/lib/yang`.
- TLS: Let's Encrypt IP certificate (`shortlived` profile, ~160 h) issued through `certbot` (5.12+ in `/opt/certbot`) with HTTP-01 webroot `/var/lib/letsencrypt`; cert name is the public IP. Renewal: `certbot-renew.timer` (03/09/15/21 local, randomized delay) runs `certbot renew`; the deploy hook `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh` reloads Nginx. Port 80 serves only the ACME path and 308-redirects to HTTPS; plain-HTTP login is not possible.
- 宝塔 panel remains on port 8888 (process only; the cloud security group controls external reachability of 8888). SSH/22 and 8888 are not modified here. Port 3306 is never opened.

## First deployment checklist (executed on the host)

1. Back up the panel configuration before changes (done: `/var/backups/yang/panel-config-*.tar.gz`). Do not modify `/www/server/panel/**`.
2. OpenCloudOS 9: the 宝塔 installer leaves `exclude=... nginx ... mysql ...` in `/etc/dnf/dnf.conf` and `/etc/yum.conf`. Back both up (`.bak-yang`) and remove only the `nginx`/`mysql` tokens so `nginx-core`, `mysql-server`, and `python3-pip` can be installed. Do not replace the panel Python runtime.
3. Install Node 24 from the official linux-x64 tarball with SHA-256 verification to `/opt/node-v24.x`, symlink `/opt/node` and `/usr/local/bin/node`. Node 24 executes the TypeScript sources directly.
4. Configure MySQL (loopback only, `utf8mb4`), create database and least-privilege user. Run initial schema/seed/accounts with `set -a; . /etc/yang/yang.env; set +a; cd /opt/yang/server && node scripts/bootstrap.ts`. Bootstrap writes initial account passwords to `YM_CREDENTIALS_FILE` (0600, root only) and never prints them.
5. Prepare `/etc/yang/mysql-ca.pem` (0644) and `/etc/yang/yang.env` (0600 root); `/etc/yang` itself must be 0755 so the `yang` user can traverse to the CA file.
6. Build all three frontends (screen `npm run build` → `dist/`, admin `corepack pnpm build` → `admin/dist/`, mobile `npm --prefix mobile ci && npm --prefix mobile run build` → `mobile/dist/`), deploy atomically to `/var/www/yang` (`dist/` → `/var/www/yang/`, `admin/dist/` → `/var/www/yang/admin/`, `mobile/dist/` → `/var/www/yang/m/`; previous tree kept as `/var/www/yang.prev` and tarred into `/var/backups/yang/web/`), fix ownership `root:nginx`.
7. Install the ACME bootstrap Nginx site, start Nginx, create `/var/lib/letsencrypt`, issue the IP certificate:
   `/opt/certbot/bin/certbot certonly --non-interactive --agree-tos --email <ops-email> --webroot -w /var/lib/letsencrypt --ip-address <PUBLIC_IP> --preferred-profile shortlived --work-dir /var/lib/certbot-work`
   Then render `nginx.yang.conf` with the public IP, install it, generate `/etc/nginx/yang-gate.htpasswd` (`openssl passwd -apr1 -stdin`), `nginx -t`, reload.
8. Enable `certbot-renew.timer`; validate with `certbot renew --dry-run` and `systemctl start certbot-renew.service`.
9. Smoke test over HTTPS: gate 401/200, `/api/health`, login (session cookie HttpOnly/Secure/SameSite), `/api/auth/me`, `/api/business/bootstrap`, `/api/screen/overview` + `/api/screen/alerts` 200 and unauthenticated 401, CSRF failure 403, stale `expectedRevision` 409, concurrent commands one 200 / one 409, cross-role 403, logout invalidation, session survives API restart, business backup + restore into a throwaway database (`restore-business.ts --file`, accounts untouched).

## Backup and restore

- **Full database backup (scheduled):** `yang-db-backup.timer` runs `yang-db-backup.service` daily at 03:30 local (+ up to 15 min random delay, `Persistent=true`) → `/usr/local/sbin/yang-db-backup.sh` → `/var/lib/yang/db-backups/db-<UTC>.sql.gz` (`0600`, 7-day retention). The dump uses a least-privilege backup account `yang_backup@127.0.0.1` (`SELECT, LOCK TABLES, SHOW VIEW, TRIGGER, EVENT` only) configured in `/etc/yang/backup.cnf` (`0600`, TLS `VERIFY_CA`); the password never appears on a command line.
- **Business data backups:** `YM_BACKUP_DIR` (`/var/lib/yang/backups`, mode 0700, owned by `yang`). Created automatically before demo reset and manually via `node scripts/backup.ts`; files are JSON and 0600.
- **Restore:** `node scripts/restore-business.ts --file <backup.json>` restores business data only; accounts/sessions are untouched. For a rehearsal, create a throwaway database, point `YM_DB_NAME` at it, bootstrap it, restore there, verify, then drop it (never restore over production without a fresh backup). Full-dump restore: `gunzip -c /var/lib/yang/db-backups/db-<ts>.sql.gz | mysql -uroot <temp_db>` then verify row counts before switching anything.
- **Verified on the deployed host:** a manual business backup was restored into a throwaway database (revision advanced, accounts untouched) and a full dump (`db-20261217T072240Z.sql.gz`, 12 tables, `accounts=24`) was restored into another throwaway database and checked; both throwaway databases were dropped afterwards.
- Back up `/etc/yang/`, `/etc/letsencrypt/`, `/etc/nginx/`, and database dumps outside the repo; never commit them. No off-host/remote backup exists yet.

## Mobile H5 (`/m/`) deployment path

**Fixed entry:** same-origin `<site>/m/` (`/m` itself 308-redirects to `/m/`). The app is a separate Vue 3 + Vite + TypeScript build with `base: '/m/'` and hash navigation, so no extra server-side route handling is needed beyond the `/m/` location's `try_files … /m/index.html` fallback.

**Responsibility scope:** the first release covers only the 责任人 (responsibility-person) workflow — login, 我的任务, task detail, feedback submission, delay request and follow-up. 平台管理员 and 分管单位管理员 continue to use `/admin/`; the mobile entry only tells those roles to use the admin backend.

**Gate and cache:** `/m/` inherits the same shared HTTP Basic visitor gate and security headers as `/` and `/admin/`. The entry document is served `Cache-Control: no-cache`; content-hashed files under `/m/assets/` are `public, max-age=31536000, immutable`, matching the screen build's asset policy.

**Shared session:** the mobile build is static and calls the same-origin `/api/`; it reuses the same `ym_session` cookie (and CSRF cookie/header) as the admin, so one login works on both entrances and no separate auth path or cookie exists.

**Unsaved drafts:** unsubmitted feedback, delay-request and follow-up content is kept only in the browser, isolated by account + task + form kind; it is not sent to `/api/` until the user submits, and submitting or logging out clears the matching drafts. Drafts need no server storage, schema change or API change.

**Build and deployment (live deployment completed 2026-12-17 UTC):**

```sh
npm --prefix mobile ci            # requires mobile/package-lock.json
npm --prefix mobile run typecheck
npm --prefix mobile run build     # outputs mobile/dist/ with base /m/
npm --prefix mobile test         # Playwright preview requires the build above
```

Copy the build into the site tree, either directly into the running tree or as part of the atomic swap in first-deployment step 6:

```sh
install -d -o root -g nginx /var/www/yang/m
rsync -a --delete mobile/dist/ /var/www/yang/m/
chown -R root:nginx /var/www/yang/m
```

**Deployment record (2026-12-17 UTC):** published `mobile/dist/` to `/var/www/yang/m/` and installed the rendered site config at `/etc/nginx/conf.d/yang.conf`. The previous config is backed up as `/var/backups/yang/web/yang.conf.20261217T142009Z`. `nginx -t` passed before reload; `nginx.service` remained active. The H5 entry and hashed JS/CSS return 200 behind the existing Basic visitor gate; unauthenticated `/m/` returns 401; `/m` redirects to `/m/`; an SPA deep link returns the app shell; `/api/business/bootstrap` remains 401 without an application session. A 390px mobile Chromium smoke confirmed the login page loads without horizontal overflow. No API, database, account, or business data was changed. This is a shared demo deployment, not a production launch.

## Basic visitor gate

Static pages (`/`, `/admin/`, `/m/` and their assets) are protected by a shared HTTP Basic gate stored in `/etc/nginx/yang-gate.htpasswd` (0640 `root:nginx`); `/api/` explicitly disables the gate because the backend session/CSRF/role checks are authoritative there. The gate username/password are generated on the server and kept only in root-only files there and in a repo-external `0600` file on the operator machine; they are never committed, logged, or printed. Distribute the gate credential and the per-account demo credentials through separate channels; the gate is an extra barrier, not application authentication. Remove or rotate the gate by replacing `/etc/nginx/yang-gate.htpasswd` and reloading Nginx.

## Renewal evidence (deployed host)

- Certificate: Let's Encrypt IP certificate for the public IPv4, profile `shortlived` (~160 h), issued 2026-12-17 06:16 UTC, expires 2026-12-23 22:16 UTC; served by Nginx 443 and verified by TLS clients.
- `certbot-renew.timer` is enabled and next runs 2026-12-17 21:15-21:45 CST (four runs daily: 03/09/15/21 local + randomized delay). `systemctl start certbot-renew.service` completed with exit 0. Deploy hook `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh` reloads Nginx when a certificate is renewed.
- `certbot renew --dry-run` (non-interactive) requires care: certbot sleeps a random delay (several minutes) before simulating renewal, so run it with a generous timeout or from a background job. **Result on 2026-12-17:** `Congratulations, all simulated renewals succeeded: /etc/letsencrypt/live/<PUBLIC_IP>/fullchain.pem (success)` (staging server; live certificate untouched). The IP address is omitted from repository documentation.
- Plain HTTP (80) only serves `/.well-known/acme-challenge/` and 308-redirects to HTTPS; login is never available over HTTP. HSTS starts at `max-age=86400` (1 day) until long-term HTTPS stability is confirmed.

## Clock / certificate validity note

The IP certificate's `NotBefore` is 2026-12-17 06:16 UTC and `NotAfter` 2026-12-23 22:16 UTC. The orchestration session metadata reported a different date (2026-04-06); this was investigated and **no clock was changed manually** (host and server chrony both agree with internet time, and `chronyc tracking` offset is microseconds). Independent evidence collected on 2026-12-17 UTC:

- Public NTP replies: `time.cloudflare.com`, `ntp.aliyun.com`, `pool.ntp.org` all returned 2026-12-17 ~07:23 UTC.
- HTTP `Date` headers from baidu.com, qq.com, aliyun.com, cloudflare.com, github.com, acme-v02.api.letsencrypt.org all say `Thu, 17 Dec 2026 07:29 GMT`.
- TLS certificates of independent major sites are issued in late 2026: cloudflare.com `notBefore=Dec 15 2026`, qq.com `notBefore=Sep 20 2026`, github.com `notBefore=Oct 30 2026`, baidu.com `notBefore=Jul 9 2026` (all already valid at the checked time).
- Our certificate's embedded CT SCT timestamps are `Dec 17 07:14 GMT 2026`, signed by public CT logs; Let's Encrypt's own ACME service issued it with that time.

Conclusion: real internet time is 2026-12-17; the 2026-04-06 value appears to be session metadata, not a real clock. Because a CA always issues relative to its own current time, no certificate valid in April 2026 could be obtained while CAs report December 2026. A tester device whose clock is genuinely set before 2026-12-17 would reject this short-lived certificate as not-yet-valid; such a device should enable automatic time sync. Treat this as an operator-visible discrepancy, not a reason to alter the server clock.

## Rollback

- Static site: `mv /var/www/yang /var/www/yang.broken && mv /var/www/yang.prev /var/www/yang` (or extract `/var/backups/yang/web/www-yang-*.tar.gz`); no Nginx reload needed.
- Mobile entry: the same tree swap also restores the previous `/var/www/yang/m/` content. Removing `/var/www/yang/m/` alone while the `/m/` location stays in the site config is not a clean removal (the `try_files` fallback to `/m/index.html` would loop), so take the entrance offline with the Nginx config rollback below.
- API: stop only `yang.service`, restore `/var/backups/yang/server/server-src-*.tar.gz` into `/opt/yang/server`, restart. Do not touch MySQL data or the panel.
- Nginx: restore `/etc/nginx/nginx.conf.orig` and the previous `/etc/nginx/conf.d/yang.conf`, `nginx -t && systemctl reload nginx`. Run `mv /etc/nginx/conf.d/yang.conf /root/...` if the site must be taken offline without removing the panel.
- MySQL/Node packages: leave them installed; only the static/app layer is meant to be rolled back quickly.
