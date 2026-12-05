#!/usr/bin/env bash
# Applies every migration to a throwaway local Postgres and runs the SQL test suite.
set -euo pipefail
cd "$(dirname "$0")/../.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
DATA=$(mktemp -d)
PORT=55432
chown -R postgres "$DATA" 2>/dev/null || true
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
run "$PGBIN/initdb -D $DATA -A trust -U postgres >/dev/null"
run "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp' -l $DATA/log start >/dev/null"
trap 'run "$PGBIN/pg_ctl -D $DATA stop -m fast >/dev/null"; rm -rf $DATA' EXIT
PSQL="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -c "create database t" >/dev/null
$PSQL -d t -f supabase/tests/stub_auth.sql >/dev/null
for f in supabase/migrations/*core*.sql; do $PSQL -d t -f "$f" >/dev/null; done
$PSQL -d t -f supabase/tests/core_test.sql
echo "SQL tests passed"
