#!/usr/bin/env bash
# LOCAL TEST HARNESS ONLY: runs the migrations and supabase/tests/rls.test.sql on a plain Postgres 15+ that you point
# it at (PGHOST, PGPORT, PGUSER as usual for psql). It creates and drops a throwaway database, so never point it at
# production. With the Supabase CLI you don't need this: `supabase db reset && supabase test db` does the same.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
db="vantage_rls_test_$$"
psql -X -q -v ON_ERROR_STOP=1 -d postgres -c "create database $db" >/dev/null
trap 'psql -X -q -d postgres -c "drop database if exists $db" >/dev/null 2>&1 || true' EXIT
run() { PGOPTIONS="-c search_path=public,extensions -c client_min_messages=warning" psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
run -f "$here/supabase-stub.sql" >/dev/null
run -f "$here/pgtap-shim.sql" >/dev/null
for m in "$root"/supabase/migrations/*.sql; do run -f "$m" >/dev/null; done
# the real test file enables the pgTAP extension; the shim stands in for it here
out="$(sed '/create extension if not exists pgtap/d' "$root/supabase/tests/rls.test.sql" | run -t -A -f - 2>&1 || true)"
echo "$out" | grep -v '^$'
if echo "$out" | grep -q '^not ok\|ERROR\|Looks like you failed'; then exit 1; fi
echo "# all RLS tests passed"
