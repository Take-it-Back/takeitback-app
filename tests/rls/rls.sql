-- Row-level security tests for Take it Back.
-- Runs as one block and always ends in an exception, so every row it creates is rolled back:
--   'RLS_OK'            every check passed
--   'RLS_FAIL: ...'     one line per failed check
-- Run by scripts/db-checks.mjs (CI) or pasted into the Supabase SQL editor.
do $rls$
declare
  a uuid := gen_random_uuid();   -- test user A
  b uuid := gen_random_uuid();   -- test user B
  a_case uuid;
  n bigint;
  fails text[] := '{}';
  t text;
  real_user uuid;
  truth bigint;
  has_select boolean;
  a_ticket uuid;
  -- Tables a signed-out visitor must never read a row from.
  private_tables text[] := array['cases','profiles','letters','documents','deadlines','events','sends','case_passes',
    'case_shares','support_tickets','support_messages','device_tokens','push_subscriptions','ai_usage','ai_calls',
    'app_errors','app_waitlist','agency_leads','roadmap_items','sal_hub_announcements','portfolio_goals','portfolio_issues','portfolio_messages','portfolio_plan','admin_notes','email_log','job_runs','support_reply_mail'];
  -- Server-only tables: RLS on with no policy (deny-all to the API). Read only with the secret key.
  server_only text[] := array['admin_audit_log','admin_roles','agency_leads','app_daily_metrics','campaigns','marketing_spend_daily','portfolio_goals','portfolio_issues','portfolio_messages','portfolio_plan','product_events','roadmap_items','sal_hub_announcements','seo_daily_snapshots','seo_page_edits','seo_sites','admin_notes','email_log','job_runs','support_reply_mail'];
  -- Tables where more than one SELECT policy is intended (owner plus helpers or case owner).
  multi_select_ok text[] := array['cases','deadlines','documents','events','letters','case_shares'];
  -- SECURITY DEFINER functions a signed-out caller may run. Each one checks BILLING_SECRET, a guest token, or is public on purpose.
  -- billing_apply*, grant/revoke_case_pass, referral_*, send_set_status, stripe_event_* and support_inbound
  -- were closed to the public API on Dec 24, 2026 (migration 20261224093000); the server calls them with the secret key.
  anon_ok text[] := array['support_create',
    'support_guest_thread','support_reply','support_set_status','uptime_status',
    'cron_reminder_batch','cron_mark_reminded','cron_push_targets','cron_push_prune','cron_release_stuck_scans','cron_daily_metrics','cron_uptime_tick'];
begin
  -- 1. Structure ------------------------------------------------------------
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity loop
    fails := fails || format('RLS is off on public.%s', t);
  end loop;

  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)
      and c.relname <> all(server_only) loop
    fails := fails || format('public.%s has no policy and is not on the server-only list', t);
  end loop;

  for t in select tablename from pg_policies where schemaname = 'public' and permissive = 'PERMISSIVE' and cmd in ('SELECT','ALL')
      group by tablename having count(*) > 1 and tablename <> all(multi_select_ok) loop
    fails := fails || format('public.%s has more than one SELECT policy (they widen each other)', t);
  end loop;

  for t in select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and has_function_privilege('anon', p.oid, 'execute') and p.proname <> all(anon_ok) loop
    fails := fails || format('anon can run SECURITY DEFINER function public.%s', t);
  end loop;

  for t in select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
      and pg_get_function_result(p.oid) = 'trigger'
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) loop
    fails := fails || format('trigger function public.%s is callable through the API', t);
  end loop;

  if exists (select 1 from pg_extension e where e.extname = 'pg_net' and e.extnamespace = 'public'::regnamespace) then
    fails := array_append(fails, 'pg_net is installed in the public schema');
  end if;

  -- 2. Two test users (rolled back at the end) ---------------------------------
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a-' || a || '@test.invalid', '{}', now(), now()),
         (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b-' || b || '@test.invalid', '{}', now(), now());

  -- User A creates a case and a deadline.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.cases (user_id, title) values (a, 'RLS test') returning id into a_case;
  insert into public.deadlines (case_id, user_id, title, due_date) values (a_case, a, 'RLS test', current_date + 7);
  select count(*) into n from public.cases where id = a_case;
  if n <> 1 then fails := fails || 'user A cannot see their own case'; end if;

  -- A cannot give themselves Premium.
  begin
    update public.profiles set plan = 'premium', plan_status = 'active' where id = a;
    fails := fails || 'user A could change their own plan';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.profiles set is_admin = true where id = a;
    fails := fails || 'user A could make themselves an admin';
  exception when insufficient_privilege then null;
  end;

  -- A cannot create a case for B.
  begin
    insert into public.cases (user_id, title) values (b, 'RLS test');
    fails := fails || 'user A created a case owned by user B';
  exception when others then null;
  end;

  -- User B sees nothing of A's.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.cases where id = a_case;
  if n <> 0 then fails := fails || 'user B can read user A''s case'; end if;
  select count(*) into n from public.deadlines where case_id = a_case;
  if n <> 0 then fails := fails || 'user B can read user A''s deadlines'; end if;
  select count(*) into n from public.profiles where id = a;
  if n <> 0 then fails := fails || 'user B can read user A''s profile'; end if;
  update public.cases set title = 'changed by B' where id = a_case;
  get diagnostics n = row_count;
  if n <> 0 then fails := fails || 'user B changed user A''s case'; end if;
  delete from public.cases where id = a_case;
  get diagnostics n = row_count;
  if n <> 0 then fails := fails || 'user B deleted user A''s case'; end if;
  begin
    insert into public.letters (case_id, user_id, body) values (a_case, b, 'x');
    fails := fails || 'user B added a letter to user A''s case';
  exception when others then null;
  end;
  begin
    perform public.admin_overview();
    fails := fails || 'a normal user ran admin_overview';
  exception when others then null;
  end;

  -- 3. Signed-out visitor -----------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
  foreach t in array private_tables loop
    -- Skip only tables this portal adds, and only while the matching migration is not on the live database yet.
    if to_regclass('public.' || t) is null and t in ('admin_notes', 'email_log', 'job_runs', 'support_reply_mail') then continue; end if;
    begin
      execute format('select count(*) from public.%I', t) into n;
      if n <> 0 then fails := fails || format('a signed-out visitor can read %s rows of public.%s', n, t); end if;
    exception when insufficient_privilege then null;
    end;
  end loop;

  execute 'reset role';

  -- 3b. Support inbox by admin role -------------------------------------------
  -- User A owns the ticket; user B holds each admin role in turn.
  insert into public.support_tickets (user_id, email, subject, topic, platform) values (a, 'rls-a@test.invalid', 'RLS test', 'other', 'web') returning id into a_ticket;
  -- is_admin on purpose: the role row must win over the old flag.
  update public.profiles set is_admin = true where id = b;
  foreach t in array array['owner','admin','support','readonly','marketing'] loop
    insert into public.admin_roles (user_id, role) values (b, t) on conflict (user_id) do update set role = excluded.role;
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    begin
      perform public.support_admin_list(null);
      if public.support_admin_thread(a_ticket) is null then fails := fails || format('%s admin got an empty support thread', t); end if;
      if t = 'marketing' then fails := fails || 'marketing admin can read the support inbox'::text; end if;
    exception when insufficient_privilege then
      if t <> 'marketing' then fails := fails || format('%s admin cannot read the support inbox', t); end if;
    end;
    begin
      perform public.support_reply(a_ticket, 'RLS test');
      if t in ('readonly','marketing') then fails := fails || format('%s admin can reply to support requests', t); end if;
    exception when insufficient_privilege then
      if t not in ('readonly','marketing') then fails := fails || format('%s admin cannot reply to support requests', t); end if;
    end;
    begin
      perform public.support_set_status(a_ticket, 'closed');
      if t in ('readonly','marketing') then fails := fails || format('%s admin can change support status', t); end if;
    exception when insufficient_privilege then
      if t not in ('readonly','marketing') then fails := fails || format('%s admin cannot change support status', t); end if;
    end;
    begin
      delete from public.support_tickets where id = a_ticket;
      get diagnostics n = row_count;
      if n <> 0 then fails := fails || format('%s admin deleted a support request through the API', t); end if;
    exception when insufficient_privilege then null;
    end;
    execute 'reset role';
  end loop;
  -- Back to an ordinary user for the checks below.
  delete from public.admin_roles where user_id = b;
  update public.profiles set is_admin = false where id = b;
  -- The owner of the request can still close it.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    perform public.support_set_status(a_ticket, 'closed');
  exception when others then fails := fails || 'a customer cannot close their own support request'::text;
  end;
  execute 'reset role';

  -- 4. Every table with a user_id column, against real data --------------------
  -- For each table: the owner sees exactly their own rows (or none, for write-only logs), another user sees none,
  -- and a signed-out visitor sees none. Uses the account with the most rows; read only.
  select user_id into real_user from public.cases where not is_demo group by user_id order by count(*) desc limit 1;
  if real_user is not null then
    for t in select c.table_name from information_schema.columns c join pg_class k on k.relname = c.table_name and k.relnamespace = 'public'::regnamespace and k.relkind = 'r'
             where c.table_schema = 'public' and c.column_name = 'user_id' and c.table_name <> 'wins' order by 1 loop
      execute format('select count(*) from public.%I where user_id = $1', t) into truth using real_user;
      select exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t and p.cmd in ('SELECT','ALL') and 'authenticated' = any(p.roles)) into has_select;
      -- the owner
      perform set_config('request.jwt.claims', json_build_object('sub', real_user, 'role', 'authenticated')::text, true);
      perform set_config('role', 'authenticated', true);
      begin
        execute format('select count(*) from public.%I where user_id = $1', t) into n using real_user;
        if has_select and n <> truth then fails := fails || format('%s: the owner sees %s of their %s rows', t, n, truth); end if;
        if not has_select and n <> 0 then fails := fails || format('%s: write-only table is readable', t); end if;
      exception when insufficient_privilege then
        if has_select then fails := fails || format('%s: the owner cannot read their rows', t); end if;
      end;
      -- another user
      perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
      begin
        execute format('select count(*) from public.%I where user_id = $1', t) into n using real_user;
        if n <> 0 then fails := fails || format('%s: another user sees %s rows', t, n); end if;
      exception when insufficient_privilege then null;
      end;
      -- signed out
      perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
      perform set_config('role', 'anon', true);
      begin
        execute format('select count(*) from public.%I where user_id = $1', t) into n using real_user;
        if n <> 0 then fails := fails || format('%s: signed-out visitor sees %s rows', t, n); end if;
      exception when insufficient_privilege then null;
      end;
      execute 'reset role';
    end loop;
  end if;

  if array_length(fails, 1) is null then
    raise exception 'RLS_OK';
  else
    raise exception 'RLS_FAIL: %', array_to_string(fails, ' | ');
  end if;
end
$rls$;
