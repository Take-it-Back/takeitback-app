-- Track when a user was emailed a 30-day advance warning before a closed case
-- hits the 24-month automatic retention cutoff.
alter table public.cases
  add column if not exists retention_warned_at timestamptz;

create index if not exists cases_closed_retention_idx
  on public.cases (closed_at)
  where closed_at is not null;
