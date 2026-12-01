# Database migrations

`20261201180000_baseline.sql` rebuilds the whole public and private schemas (tables, keys, functions, triggers,
row-level security, grants, storage bucket) on a fresh Supabase. It was generated from production on 1 Dec 2026.
Every change after that goes in a new `<timestamp>_<name>.sql` here, applied to production the same day.
Earlier change files are kept in `supabase/history/` for the record.

Local copy: `supabase start`, then `scripts/db-local.sh rls` and `scripts/db-local.sh types`. CI runs both on every push.
