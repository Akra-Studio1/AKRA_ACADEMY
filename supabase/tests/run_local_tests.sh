#!/usr/bin/env bash
# Для каждого файла тестов: чистая БД → шим Supabase → все миграции → тесты. Supabase не требуется.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PSQL="psql -h ${PGHOST:-/tmp} -U ${PGUSER:-postgres} -v ON_ERROR_STOP=1 -q"
for t in "$HERE"/[0-9][1-9]_*_test.sql; do
  echo "### $(basename "$t")"
  $PSQL -d postgres -c 'drop database if exists akra_test' -c 'create database akra_test' >/dev/null
  $PSQL -d akra_test -f "$HERE/00_local_supabase_shim.sql" >/dev/null
  for f in "$HERE"/../migrations/*.sql; do $PSQL -d akra_test -f "$f" >/dev/null; done
  $PSQL -d akra_test -f "$t"
done
