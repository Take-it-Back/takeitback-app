-- Move pg_net out of public into extensions, revoke public/anon/authenticated grants on
-- server-only RLS-on/no-policy tables (agency_leads, portfolio_goals, roadmap_items),
-- and restrict storage RLS helper case_folder_ok(text) to authenticated only.
begin;
do $$
begin
  if exists (
    select 1 from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'pg_net' and n.nspname = 'public'
  ) then
    drop extension pg_net;
    create extension pg_net schema extensions;
  end if;
end $$;

grant usage on schema net to postgres, service_role;
grant execute on all functions in schema net to postgres, service_role;

revoke all on table public.agency_leads from public, anon, authenticated;
revoke all on table public.portfolio_goals from public, anon, authenticated;
revoke all on table public.roadmap_items from public, anon, authenticated;

revoke execute on function public.case_folder_ok(text) from public, anon;
grant execute on function public.case_folder_ok(text) to authenticated;
commit;
