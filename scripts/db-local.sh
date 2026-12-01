#!/usr/bin/env bash
# Database checks against a local Supabase built from supabase/migrations (CI, or a laptop with Docker).
#   scripts/db-local.sh types   regenerate packages/shared/src/database.types.ts; fail if it changed
#   scripts/db-local.sh rls     run apps/web/tests/rls/rls.sql; fail unless it ends in RLS_OK
# Run `supabase start` first.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
SUPABASE="${SUPABASE:-supabase}"
case "${1:-}" in
  types)
    out=$(mktemp --suffix=.ts)
    $SUPABASE gen types typescript --local --schema public > "$out"
    npx -y prettier@3 --parser typescript "$out" > packages/shared/src/database.types.ts
    if ! git diff --quiet -- packages/shared/src/database.types.ts; then
      git --no-pager diff --stat -- packages/shared/src/database.types.ts
      echo "::error::packages/shared/src/database.types.ts is out of date with supabase/migrations. Run scripts/db-local.sh types and commit it."
      exit 1
    fi
    echo "Database types match the migrations." ;;
  rls)
    res=$(psql "$DB_URL" -v ON_ERROR_STOP=0 -f apps/web/tests/rls/rls.sql 2>&1 || true)
    if grep -q "RLS_OK" <<<"$res"; then echo "Row-level security checks passed."; else
      echo "::error::Row-level security checks failed"; grep -o "RLS_FAIL: .*" <<<"$res" | sed 's/ | /\n - /g'; exit 1; fi ;;
  *) echo "Usage: scripts/db-local.sh types|rls"; exit 2 ;;
esac
