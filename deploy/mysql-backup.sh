#!/usr/bin/env bash
# Daily full MySQL dump for the shared demo (includes account/session hashes).
# Installed as /usr/local/sbin/yang-db-backup.sh; run by yang-db-backup.timer.
# Credentials come from /etc/yang/backup.cnf (0600, least-privilege backup user),
# never from the command line. Dumps stay outside the repo with 0600 and 7-day
# retention. Restore is documented in deploy/README.md.
set -euo pipefail
umask 077

CONF=/etc/yang/backup.cnf
OUT_DIR=/var/lib/yang/db-backups
KEEP_DAYS=7
DB=yangguang_mumiao

if [ ! -r "$CONF" ]; then
  echo "backup config missing: $CONF" >&2
  exit 1
fi
mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"

stamp=$(date -u +%Y%m%dT%H%M%SZ)
target="$OUT_DIR/db-$stamp.sql.gz"
tmp="$target.tmp"

mysqldump --defaults-extra-file="$CONF" \
  --single-transaction --no-tablespaces --routines --triggers \
  --set-gtid-purged=OFF --default-character-set=utf8mb4 \
  "$DB" | gzip -9 > "$tmp"

# basic sanity: gzip stream readable and dump contains the schema marker
gzip -t "$tmp"
if ! zgrep -q "CREATE TABLE" "$tmp"; then
  rm -f "$tmp"
  echo "dump failed sanity check" >&2
  exit 1
fi
mv "$tmp" "$target"
chmod 600 "$target"

# retention
find "$OUT_DIR" -maxdepth 1 -type f -name 'db-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "mysql backup written: $target"
