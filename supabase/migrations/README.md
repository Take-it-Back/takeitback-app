# Database

`supabase/schema.sql` contains the complete baseline DDL snapshot of the `public` schema (all tables, columns, defaults, indexes, RLS policies, and public function inventory) exported from live project `uzogyqreputvggefnxiy` with zero row data and zero secrets.

From 9 Nov 2026 every schema change is saved in this folder as `<timestamp>_<name>.sql` on the day it is applied.
`supabase/pending/` holds changes that are written but must not be applied yet (each file says when).

Checks: `lib/database.types.ts` is generated from the live database and `tests/rls/rls.sql` tests row-level security.
Both run in CI (`database` job) once the `SUPABASE_ACCESS_TOKEN` repo secret is set. See `scripts/db-checks.mjs`.
