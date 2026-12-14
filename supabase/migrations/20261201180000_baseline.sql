-- Take it Back database baseline, generated from production on 2026-12-01. Rebuilds the public and private schemas on a fresh Supabase (supabase start).
set check_function_bodies = off;
create schema if not exists private;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pg_net with schema extensions;
-- sequences
-- functions
CREATE OR REPLACE FUNCTION public.admin_activation()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  with s as (select id, created_at from auth.users where created_at between now() - interval '90 days' and now() - interval '7 days')
  select json_build_object(
    'label', 'First letter within 7 days',
    'signups', (select count(*) from s),
    'activated', (select count(*) from s where exists (select 1 from letters x where x.user_id = s.id and x.created_at <= s.created_at + interval '7 days'))
  );
$function$
;

CREATE OR REPLACE FUNCTION public.admin_ai_costs()
 RETURNS TABLE(kind text, calls bigint, avg_in numeric, avg_out numeric, model text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then raise exception 'not allowed'; end if;
  return query select a.kind, count(*), round(avg(a.input_tokens)), round(avg(a.output_tokens)), max(a.model)
    from public.ai_calls a where a.created_at > now() - interval '30 days' group by a.kind order by a.kind;
end; $function$
;

CREATE OR REPLACE FUNCTION public.admin_audit_recent(p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.admin_require_role(array['owner', 'admin']);
  return coalesce((select jsonb_agg(to_jsonb(a) order by a.at desc) from (
    select at, admin_email, action, target_type, target_id, before, after, reason from public.admin_audit_log
    order by at desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) a), '[]'::jsonb);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_campaign_save(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid; v_before jsonb;
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing']);
  select to_jsonb(c) into v_before from public.campaigns c where c.id = (p ->> 'id')::uuid;
  insert into public.campaigns (id, name, channel, platform, objective, budget_cents, daily_budget_cents, target_cac_cents, utm_campaign, start_date, end_date, owner, status, creative_url)
  values (coalesce((p ->> 'id')::uuid, gen_random_uuid()), left(p ->> 'name', 200), coalesce(nullif(p ->> 'channel', ''), 'paid'),
    nullif(p ->> 'platform', ''), nullif(p ->> 'objective', ''), (p ->> 'budget_cents')::bigint, (p ->> 'daily_budget_cents')::bigint,
    (p ->> 'target_cac_cents')::bigint, nullif(p ->> 'utm_campaign', ''), (p ->> 'start_date')::date, (p ->> 'end_date')::date,
    nullif(p ->> 'owner', ''), coalesce(nullif(p ->> 'status', ''), 'active'), nullif(p ->> 'creative_url', ''))
  on conflict (id) do update set
    name = excluded.name, channel = excluded.channel, platform = excluded.platform, objective = excluded.objective,
    budget_cents = excluded.budget_cents, daily_budget_cents = excluded.daily_budget_cents, target_cac_cents = excluded.target_cac_cents,
    utm_campaign = excluded.utm_campaign, start_date = excluded.start_date, end_date = excluded.end_date, owner = excluded.owner,
    status = excluded.status, creative_url = excluded.creative_url
  returning id into v;
  insert into public.admin_audit_log (admin_id, admin_email, action, target_type, target_id, before, after)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), 'marketing.campaign_save', 'campaign', v::text, v_before,
          (select to_jsonb(c) from public.campaigns c where c.id = v));
  return v;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_db_stats()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select json_build_object(
    'db_bytes', pg_database_size(current_database()),
    'tables', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'),
    'rls_off', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
    'open_to_anon', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')),
    'largest', (select coalesce(json_agg(t), '[]'::json) from (select c.relname as name, pg_total_relation_size(c.oid) as bytes from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by pg_total_relation_size(c.oid) desc limit 3) t),
    'users', (select count(*) from auth.users),
    'checked_at', now()
  );
$function$
;

CREATE OR REPLACE FUNCTION public.admin_import_spend(p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing']);
  insert into public.marketing_spend_daily as m (date, platform, campaign_key, campaign_id, spend_cents, impressions, clicks, conversions, source, imported_at)
  select (r ->> 'date')::date, lower(left(r ->> 'platform', 40)), coalesce(left(r ->> 'campaign', 200), ''),
    (select c.id from public.campaigns c where c.utm_campaign = r ->> 'campaign'),
    round(coalesce((r ->> 'spend')::numeric, 0) * 100)::bigint, coalesce((r ->> 'impressions')::bigint, 0),
    coalesce((r ->> 'clicks')::bigint, 0), coalesce((r ->> 'conversions')::bigint, 0), 'csv', now()
  from jsonb_array_elements(p_rows) r
  where (r ->> 'date') is not null and (r ->> 'platform') is not null
  on conflict (date, platform, campaign_key) do update set
    spend_cents = excluded.spend_cents, impressions = excluded.impressions, clicks = excluded.clicks,
    conversions = excluded.conversions, campaign_id = excluded.campaign_id, source = excluded.source, imported_at = now();
  get diagnostics n = row_count;
  perform private.compute_daily_metrics(
    (select min((r ->> 'date')::date) from jsonb_array_elements(p_rows) r),
    (select max((r ->> 'date')::date) from jsonb_array_elements(p_rows) r));
  insert into public.admin_audit_log (admin_id, admin_email, action, target_type, after)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), 'marketing.spend_import', 'spend', jsonb_build_object('rows', n));
  return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_log(p_action text, p_target_type text DEFAULT NULL::text, p_target_id text DEFAULT NULL::text, p_before jsonb DEFAULT NULL::jsonb, p_after jsonb DEFAULT NULL::jsonb, p_reason text DEFAULT NULL::text, p_ip text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.admin_role() is null then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.admin_audit_log (admin_id, admin_email, action, target_type, target_id, before, after, reason, ip)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), left(p_action, 80), left(p_target_type, 40),
          left(p_target_id, 120), p_before, p_after, left(p_reason, 500), left(p_ip, 64));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_marketing(p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_from date := current_date - greatest(1, least(coalesce(p_days, 30), 730)) + 1;
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing', 'readonly']);
  return jsonb_build_object(
    'from', v_from,
    'channels', coalesce((select jsonb_agg(c order by c ->> 'channel') from (
      select jsonb_build_object(
        'channel', coalesce(p.signup_source, 'unknown'),
        'signups', count(*),
        'activated', count(*) filter (where exists (select 1 from public.product_events e where e.user_id = p.id and e.name = 'activated')),
        'trials', count(*) filter (where exists (select 1 from public.product_events e where e.user_id = p.id and e.name = 'trial_started')),
        'paid', count(*) filter (where exists (select 1 from public.product_events e where e.user_id = p.id and e.name = 'subscribed'))) c
      from public.profiles p where p.created_at::date >= v_from group by coalesce(p.signup_source, 'unknown')) x), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('date', m.date, 'signups', m.new_signups, 'trials', m.trials_started, 'spend_cents', m.spend_cents, 'active', m.active_users) order by m.date)
      from public.app_daily_metrics m where m.date >= v_from), '[]'::jsonb),
    'campaigns', coalesce((select jsonb_agg(r order by (r ->> 'paid')::int desc, (r ->> 'signups')::int desc) from (
      select jsonb_build_object('utm_campaign', p.utm_campaign, 'source', p.utm_source, 'medium', p.utm_medium,
        'signups', count(*),
        'paid', count(*) filter (where exists (select 1 from public.product_events e where e.user_id = p.id and e.name = 'subscribed')),
        'spend_cents', coalesce((select sum(s.spend_cents) from public.marketing_spend_daily s where s.campaign_key = p.utm_campaign and s.date >= v_from), 0)) r
      from public.profiles p where p.created_at::date >= v_from and p.utm_campaign is not null
      group by p.utm_campaign, p.utm_source, p.utm_medium) y), '[]'::jsonb),
    'spend', coalesce((select jsonb_agg(jsonb_build_object('platform', s.platform, 'spend_cents', s.spend, 'impressions', s.imp, 'clicks', s.clk, 'conversions', s.conv) order by s.spend desc)
      from (select platform, sum(spend_cents) spend, sum(impressions) imp, sum(clicks) clk, sum(conversions) conv
            from public.marketing_spend_daily where date >= v_from group by platform) s), '[]'::jsonb),
    'attributed_share', (select round(100.0 * count(*) filter (where attributed_at is not null) / nullif(count(*), 0)) from public.profiles where created_at::date >= v_from),
    'new_paying', (select count(*) from public.product_events where name = 'subscribed' and created_at::date >= v_from),
    'campaign_list', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc) from public.campaigns c), '[]'::jsonb)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
  if private.admin_role() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'totals', jsonb_build_object(
      'users', (select count(*) from public.profiles),
      'premium', (select count(*) from public.profiles where plan = 'premium' and plan_status in ('active','trialing','past_due')),
      'trialing', (select count(*) from public.profiles where plan_status = 'trialing'),
      'cases', (select count(*) from public.cases where not is_demo),
      'cases_30d', (select count(*) from public.cases where not is_demo and created_at > now() - interval '30 days'),
      'open_cases', (select count(*) from public.cases where not is_demo and status not in ('won','settled','closed')),
      'needs_help', (select count(*) from public.cases where status = 'needs_help'),
      'letters', (select count(*) from public.letters),
      'letters_sent', (select count(*) from public.letters where status = 'sent'),
      'taken_back', (select coalesce(sum(outcome_amount), 0) from public.cases where status in ('won','settled')),
      'in_play', (select coalesce(sum(amount_at_stake), 0) from public.cases where not is_demo and status not in ('won','settled','closed')),
      'ai_24h', (select count(*) from public.ai_usage where created_at > now() - interval '24 hours'),
      'ai_7d', (select count(*) from public.ai_usage where created_at > now() - interval '7 days'),
      'ai_failed_7d', (select count(*) from public.app_errors where area in ('analyze','reply','letter') and created_at > now() - interval '7 days'),
      'stuck', (select count(*) from public.cases where status = 'analyzing' and updated_at < now() - interval '10 minutes'),
      'errors_7d', (select count(*) from public.app_errors where created_at > now() - interval '7 days')
    ),
    'funnel', jsonb_build_object(
      'signed_up', (select count(*) from public.profiles),
      'scanned', (select count(distinct user_id) from public.cases where not is_demo),
      'wrote_letter', (select count(distinct user_id) from public.letters),
      'sent_letter', (select count(distinct user_id) from public.letters where status = 'sent'),
      'premium', (select count(*) from public.profiles where plan = 'premium' and plan_status in ('active','trialing','past_due'))
    ),
    'by_category', (select coalesce(jsonb_object_agg(category, n), '{}'::jsonb) from (select category, count(*) n from public.cases where not is_demo group by category) c),
    'users', (select coalesce(jsonb_agg(u order by u.created_at desc), '[]'::jsonb) from (
      select p.id, au.email, p.full_name, p.state, p.plan, p.plan_status, p.is_admin, p.created_at, au.last_sign_in_at,
        (select count(*) from public.cases c where c.user_id = p.id and not c.is_demo) as cases,
        (select count(*) from public.letters l where l.user_id = p.id) as letters
      from public.profiles p join auth.users au on au.id = p.id
      order by p.created_at desc limit 200) u),
    'recent_cases', (select coalesce(jsonb_agg(c order by c.created_at desc), '[]'::jsonb) from (
      select c.id, c.category, c.status, c.created_at
      from public.cases c where not c.is_demo
      order by c.created_at desc limit 25) c),
    'ai_failures', (select coalesce(jsonb_agg(f order by f.created_at desc), '[]'::jsonb) from (
      select e.area, e.message, e.created_at, c.category
      from public.app_errors e
      left join public.cases c on e.path ~ '^/app/cases/[0-9a-f-]{36}' and c.id = substring(e.path from '^/app/cases/([0-9a-f-]{36})')::uuid
      where e.area in ('analyze','reply','letter')
      order by e.created_at desc limit 30) f),
    'stuck_cases', (select coalesce(jsonb_agg(s order by s.updated_at), '[]'::jsonb) from (
      select c.id, c.category, c.updated_at
      from public.cases c
      where c.status = 'analyzing' and c.updated_at < now() - interval '10 minutes'
      order by c.updated_at limit 20) s),
    'errors', (select coalesce(jsonb_agg(e order by e.created_at desc), '[]'::jsonb) from (
      select e.area, e.message, e.path, e.created_at, au.email from public.app_errors e left join auth.users au on au.id = e.user_id
      where e.area not in ('analyze','reply','letter')
      order by e.created_at desc limit 20) e)
  ) into result;
  return result;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.admin_require_role(p_roles text[])
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r text := private.admin_role();
begin
  if r is null or not (r = any (p_roles)) then raise exception 'not allowed' using errcode = '42501'; end if;
  return r;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.admin_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    (select r.role from public.admin_roles r where r.user_id = auth.uid()),
    (select 'owner' from public.profiles p where p.id = auth.uid() and p.is_admin));
$function$
;

CREATE OR REPLACE FUNCTION public.admin_team()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'marketing', 'readonly']);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', r.user_id, 'email', u.email, 'role', r.role, 'added', r.created_at, 'last_sign_in', u.last_sign_in_at,
      'mfa', exists (select 1 from auth.mfa_factors f where f.user_id = r.user_id and f.status = 'verified')) order by r.created_at)
    from public.admin_roles r join auth.users u on u.id = r.user_id), '[]'::jsonb);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_team_remove(p_user uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_before text;
begin
  perform private.admin_require_role(array['owner']);
  select role into v_before from public.admin_roles where user_id = p_user;
  if v_before is null then return; end if;
  if v_before = 'owner' and (select count(*) from public.admin_roles where role = 'owner') = 1 then
    raise exception 'There must always be at least one owner.';
  end if;
  delete from public.admin_roles where user_id = p_user;
  update public.profiles set is_admin = false where id = p_user;
  insert into public.admin_audit_log (admin_id, admin_email, action, target_type, target_id, before, reason)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), 'team.removed', 'admin', p_user::text,
          jsonb_build_object('role', v_before), p_reason);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_team_set(p_email text, p_role text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid; v_before text;
begin
  perform private.admin_require_role(array['owner']);
  if p_role not in ('owner', 'admin', 'support', 'marketing', 'readonly') then raise exception 'unknown role %', p_role; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then raise exception 'No Take it Back account uses that email. They need to sign up at takeitback.app first.'; end if;
  select role into v_before from public.admin_roles where user_id = v_user;
  if v_before = 'owner' and p_role <> 'owner' and (select count(*) from public.admin_roles where role = 'owner') = 1 then
    raise exception 'There must always be at least one owner.';
  end if;
  insert into public.admin_roles (user_id, role, created_by) values (v_user, p_role, auth.uid())
  on conflict (user_id) do update set role = excluded.role;
  insert into public.admin_audit_log (admin_id, admin_email, action, target_type, target_id, before, after, reason)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), 'team.role_set', 'admin', v_user::text,
          case when v_before is null then null else jsonb_build_object('role', v_before) end,
          jsonb_build_object('role', p_role, 'email', lower(trim(p_email))), p_reason);
  return jsonb_build_object('user_id', v_user, 'role', p_role);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_whoami()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'user_id', auth.uid(),
    'email', (select u.email from auth.users u where u.id = auth.uid()),
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'role', coalesce((select r.role from public.admin_roles r where r.user_id = auth.uid()),
                     (select 'owner' from public.profiles p where p.id = auth.uid() and p.is_admin)));
$function$
;

CREATE OR REPLACE FUNCTION private.audit_log_is_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  raise exception 'admin_audit_log is append-only' using errcode = '42501';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.billing_apply(p_secret text, p_user uuid, p_customer text, p_subscription text, p_status text, p_period_end timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean; v_plan text; v_active boolean;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  v_active := p_status in ('active','trialing','past_due');
  v_plan := case when v_active then 'premium' else 'free' end;
  if p_user is not null then
    update public.profiles set stripe_customer_id = coalesce(p_customer, stripe_customer_id), stripe_subscription_id = p_subscription,
      plan_status = p_status, plan = v_plan, current_period_end = p_period_end, billing_source = 'stripe'
    where id = p_user and (v_active or coalesce(billing_source, 'stripe') = 'stripe');
  else
    update public.profiles set stripe_subscription_id = p_subscription, plan_status = p_status, plan = v_plan,
      current_period_end = p_period_end, billing_source = 'stripe'
    where stripe_customer_id = p_customer and (v_active or coalesce(billing_source, 'stripe') = 'stripe');
  end if;
  return found;
end; $function$
;

CREATE OR REPLACE FUNCTION public.billing_apply_apple(p_secret text, p_user uuid, p_original_tx text, p_status text, p_period_end timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean; v_active boolean; v_id uuid;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  v_active := p_status in ('active','trialing','past_due');
  -- Find the account: the one already tied to this Apple subscription, otherwise the signed-in person.
  select id into v_id from public.profiles where apple_original_transaction_id = p_original_tx;
  if v_id is null then
    if p_user is null then return null; end if;
    v_id := p_user;
  end if;
  update public.profiles set
    apple_original_transaction_id = p_original_tx,
    plan_status = p_status, plan = case when v_active then 'premium' else 'free' end,
    current_period_end = p_period_end, billing_source = 'apple'
  where id = v_id
    -- don't let an expired Apple subscription cancel an active web subscription
    and (v_active or coalesce(billing_source, 'apple') = 'apple' or plan_status not in ('active','trialing','past_due'));
  if not found then
    update public.profiles set apple_original_transaction_id = p_original_tx where id = v_id and apple_original_transaction_id is null;
  end if;
  return v_id;
end; $function$
;

CREATE OR REPLACE FUNCTION public.billing_apply_apple(p_secret text, p_user uuid, p_original_tx text, p_status text, p_period_end timestamp with time zone, p_signed_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean; v_active boolean; v_id uuid; v_last timestamptz;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  v_active := p_status in ('active','trialing','past_due');
  select id, apple_signed_at into v_id, v_last from public.profiles where apple_original_transaction_id = p_original_tx;
  if v_id is null then
    if p_user is null then return null; end if;
    v_id := p_user;
    select apple_signed_at into v_last from public.profiles where id = v_id;
  end if;
  -- Apple can deliver updates out of order: never let an older one overwrite a newer one.
  if p_signed_at is not null and v_last is not null and p_signed_at < v_last then return v_id; end if;
  update public.profiles set
    apple_original_transaction_id = p_original_tx,
    plan_status = p_status, plan = case when v_active then 'premium' else 'free' end,
    current_period_end = p_period_end, billing_source = 'apple',
    apple_signed_at = coalesce(p_signed_at, apple_signed_at)
  where id = v_id
    and (v_active or coalesce(billing_source, 'apple') = 'apple' or plan_status not in ('active','trialing','past_due'));
  if not found then
    update public.profiles set apple_original_transaction_id = p_original_tx where id = v_id and apple_original_transaction_id is null;
  end if;
  return v_id;
end; $function$
;

CREATE OR REPLACE FUNCTION public.billing_apply_google(p_secret text, p_user uuid, p_token text, p_status text, p_period_end timestamp with time zone, p_signed_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean; v_active boolean; v_last timestamptz;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  if p_user is null then return null; end if;
  v_active := p_status in ('active','trialing','past_due');
  select google_signed_at into v_last from public.profiles where id = p_user;
  if p_signed_at is not null and v_last is not null and p_signed_at < v_last then return p_user; end if;
  update public.profiles set google_purchase_token = p_token, plan_status = p_status,
    plan = case when v_active then 'premium' else 'free' end, current_period_end = p_period_end,
    billing_source = 'google', google_signed_at = coalesce(p_signed_at, google_signed_at)
  where id = p_user
    and (v_active or coalesce(billing_source, 'google') = 'google' or plan_status not in ('active','trialing','past_due'));
  if not found then update public.profiles set google_purchase_token = p_token where id = p_user; end if;
  return p_user;
end; $function$
;

CREATE OR REPLACE FUNCTION public.case_folder_ok(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select (storage.foldername(p_name))[1] = (select auth.uid())::text
      or ((storage.foldername(p_name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          and public.owns_case(((storage.foldername(p_name))[2])::uuid));
$function$
;

CREATE OR REPLACE FUNCTION public.case_pass_active(p_case uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.case_passes cp where cp.case_id = p_case and cp.revoked_at is null and cp.expires_at > now());
$function$
;

CREATE OR REPLACE FUNCTION public.case_premium(p_case uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.cases c join public.profiles p on p.id = c.user_id
    where c.id = p_case
      and (c.user_id = (select auth.uid()) or exists (select 1 from public.case_shares s where s.case_id = c.id and s.helper_id = (select auth.uid())))
      and ((p.plan = 'premium' and p.plan_status in ('active','trialing','past_due')) or public.case_pass_active(c.id)));
$function$
;

CREATE OR REPLACE FUNCTION private.channel_for(p jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when coalesce(p -> 'click_ids', '{}'::jsonb) ?| array['gclid', 'fbclid', 'ttclid', 'msclkid', 'gbraid', 'wbraid'] then 'paid'
    when lower(coalesce(p ->> 'utm_medium', '')) in ('cpc', 'ppc', 'paid', 'paid_social', 'paidsocial', 'display', 'cpm') then 'paid'
    when lower(coalesce(p ->> 'utm_medium', '')) in ('email', 'newsletter') or lower(coalesce(p ->> 'utm_source', '')) in ('email', 'newsletter', 'resend') then 'email'
    when lower(coalesce(p ->> 'utm_medium', '')) in ('partner', 'affiliate') then 'partner'
    when lower(coalesce(p ->> 'utm_medium', '')) in ('social', 'organic_social') then 'social'
    when lower(coalesce(p ->> 'utm_medium', '')) = 'referral' then 'referral'
    when coalesce(p ->> 'referrer', '') ~* '(google|bing|duckduckgo|yahoo|ecosia|baidu|yandex)\.' then 'organic'
    when coalesce(p ->> 'referrer', '') ~* '(facebook|instagram|tiktok|twitter|x\.com|t\.co|linkedin|reddit|pinterest|youtube|threads)\.' then 'social'
    when coalesce(p ->> 'referrer', '') <> '' and coalesce(p ->> 'referrer', '') !~* 'takeitback\.app' then 'referral'
    else 'direct'
  end;
$function$
;

CREATE OR REPLACE FUNCTION public.claim_case_shares()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
  update public.case_shares set helper_id = (select auth.uid()), accepted_at = now()
  where helper_id is null and lower(helper_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    and owner_id <> (select auth.uid());
  get diagnostics n = row_count;
  return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.claim_device_token(p_token text, p_platform text DEFAULT 'ios'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  if coalesce(p_platform, 'ios') not in ('ios','android') then raise exception 'bad platform'; end if;
  if p_platform = 'android' then
    if p_token !~ '^[A-Za-z0-9:_\-]{20,4096}$' then raise exception 'bad token'; end if;
  elsif p_token !~ '^[0-9a-fA-F]{32,200}$' then raise exception 'bad token'; end if;
  insert into public.device_tokens (token, user_id, platform)
  values (case when p_platform = 'android' then p_token else lower(p_token) end, (select auth.uid()), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end; $function$
;

CREATE OR REPLACE FUNCTION public.claim_referral(p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ref uuid; v_me uuid := auth.uid();
begin
  if v_me is null or p_code is null then return false; end if;
  select id into v_ref from public.profiles where referral_code = lower(trim(p_code));
  if v_ref is null or v_ref = v_me then return false; end if;
  update public.profiles p set referred_by = v_ref
    where p.id = v_me and p.referred_by is null
      and exists (select 1 from auth.users u where u.id = v_me and u.created_at > now() - interval '3 days');
  return found;
end; $function$
;

CREATE OR REPLACE FUNCTION private.compute_daily_metrics(p_from date, p_to date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
  insert into public.app_daily_metrics as m
    (date, mrr_cents, paying_customers, new_signups, active_users, trials_started, spend_cents, tickets_open, computed_at)
  select
    d::date,
    case when d::date = current_date then coalesce((
      select sum(case
        when p.current_period_end > now() + interval '40 days'
          then case when p.billing_source in ('apple', 'google') then 5999 else 5900 end / 12
        else 1499 end)
      from public.profiles p
      where p.plan = 'premium' and p.plan_status in ('active', 'past_due')
        and (p.billing_source is not null or p.stripe_subscription_id is not null)), 0)
    else coalesce(m0.mrr_cents, 0) end,
    case when d::date = current_date
      then (select count(*) from public.profiles p where p.plan = 'premium' and p.plan_status in ('active', 'past_due')
              and (p.billing_source is not null or p.stripe_subscription_id is not null))
      else greatest(0, (select count(*) from public.product_events e where e.name = 'subscribed' and e.created_at::date <= d::date)
                     - (select count(*) from public.product_events e where e.name = 'canceled' and e.created_at::date <= d::date))::int end,
    (select count(*) from public.product_events e where e.name = 'signup' and e.created_at::date = d::date),
    (select count(distinct e.user_id) from public.product_events e where e.name = 'key_action' and e.created_at::date = d::date),
    (select count(*) from public.product_events e where e.name = 'trial_started' and e.created_at::date = d::date),
    coalesce((select sum(x.spend_cents) from public.marketing_spend_daily x where x.date = d::date), 0),
    (select count(*) from public.support_tickets t where t.created_at::date <= d::date and (t.status = 'open' or t.updated_at::date > d::date)),
    now()
  from generate_series(p_from, p_to, interval '1 day') d
  left join public.app_daily_metrics m0 on m0.date = d::date
  on conflict (date) do update set
    mrr_cents = excluded.mrr_cents, paying_customers = excluded.paying_customers, new_signups = excluded.new_signups,
    active_users = excluded.active_users, trials_started = excluded.trials_started, spend_cents = excluded.spend_cents,
    tickets_open = excluded.tickets_open, computed_at = excluded.computed_at;
  get diagnostics n = row_count;
  return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.cron_daily_metrics(p_secret text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.compute_daily_metrics(current_date - 3, current_date);
end $function$
;

CREATE OR REPLACE FUNCTION public.cron_mark_reminded(p_secret text, p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.deadlines set last_reminded_on = current_date where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION private.cron_ok(p_secret text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select value = encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex') from private.config where key = 'cron_secret_sha256'), false);
$function$
;

CREATE OR REPLACE FUNCTION public.cron_push_prune(p_secret text, p_user uuid, p_sub_ids uuid[], p_tokens text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.push_subscriptions where user_id = p_user and id = any(coalesce(p_sub_ids, '{}'));
  delete from public.device_tokens where user_id = p_user and token = any(coalesce(p_tokens, '{}'));
end $function$
;

CREATE OR REPLACE FUNCTION public.cron_push_targets(p_secret text, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'subs', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)) from public.push_subscriptions s where s.user_id = p_user), '[]'::jsonb),
    'tokens', coalesce((select jsonb_agg(jsonb_build_object('token', t.token, 'platform', t.platform)) from public.device_tokens t where t.user_id = p_user), '[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.cron_release_stuck_scans(p_secret text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.cases set status = 'your_move',
    summary = coalesce(summary, 'We saved your document but couldn''t finish reading it. Open the case to add the details, or scan it again.')
  where status = 'analyzing' and coalesce(updated_at, created_at) < now() - interval '15 minutes';
  get diagnostics n = row_count;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.cron_reminder_batch(p_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  with due as (
    select d.id, d.user_id, d.case_id, d.title, d.due_date, d.owner, c.title as case_title,
           exists (select 1 from public.case_passes cp where cp.case_id = d.case_id and cp.revoked_at is null and cp.expires_at > now()) as has_pass
    from public.deadlines d join public.cases c on c.id = d.case_id
    where not d.done
      and d.last_reminded_on is distinct from current_date
      and ((d.owner = 'you' and d.due_date in (current_date, current_date + 1, current_date + 3, current_date + 7))
        or (d.owner = 'them' and d.due_date = current_date - 1))
  ), people as (
    select p.id, u.email, p.full_name, p.remind_email, p.state, p.phone,
           (p.sms_opt_in and p.sms_consent_at is not null and p.phone is not null) as sms_ok,
           (p.plan = 'premium' and p.plan_status in ('active','trialing','past_due')) as premium
    from public.profiles p join auth.users u on u.id = p.id
    where p.id in (select user_id from due)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', pe.id, 'email', pe.email, 'name', pe.full_name, 'remind_email', pe.remind_email is distinct from false,
    'state', pe.state, 'phone', pe.phone, 'sms_ok', coalesce(pe.sms_ok, false),
    'items', (select jsonb_agg(jsonb_build_object('id', d.id, 'case_title', d.case_title, 'title', d.title, 'due_date', d.due_date, 'owner', d.owner) order by d.due_date)
              from due d where d.user_id = pe.id and (pe.premium or d.has_pass))
  )), '[]'::jsonb) into v
  from people pe
  where exists (select 1 from due d where d.user_id = pe.id and (pe.premium or d.has_pass));
  return v;
end $function$
;

CREATE OR REPLACE FUNCTION public.cron_uptime_tick(p_secret text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.uptime_tick();
end $function$
;

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from auth.users where id = (select auth.uid());
end; $function$
;

CREATE OR REPLACE FUNCTION public.enforce_free_case_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare premium boolean; n integer;
begin
  if new.is_demo then return new; end if;
  select (p.plan = 'premium' and p.plan_status in ('active','trialing','past_due')) into premium from public.profiles p where p.id = new.user_id;
  if coalesce(premium, false) then return new; end if;
  select count(*) into n from public.cases c where c.user_id = new.user_id and not c.is_demo and c.created_at >= date_trunc('month', now());
  if n >= 1 then
    raise exception 'free_limit: Free includes 1 scan a month' using errcode = 'P0001';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.grant_case_pass(p_secret text, p_user uuid, p_case uuid, p_ref text, p_source text, p_days integer, p_amount integer)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean; v_until timestamptz; v_existing timestamptz;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.cases where id = p_case and user_id = p_user) then raise exception 'case not found'; end if;
  select expires_at into v_existing from public.case_passes where ref = p_ref;
  if v_existing is not null then return v_existing; end if; -- already granted (webhook and redirect can both arrive)
  -- A second pass on the same case adds time after the current one.
  select greatest(now(), coalesce(max(expires_at), now())) into v_until from public.case_passes where case_id = p_case and revoked_at is null;
  v_until := v_until + make_interval(days => greatest(1, least(p_days, 366)));
  insert into public.case_passes (case_id, user_id, expires_at, source, ref, amount_cents) values (p_case, p_user, v_until, p_source, p_ref, p_amount);
  perform public.unlock_case_deadlines(p_case);
  insert into public.events (case_id, user_id, title, detail) values (p_case, p_user, 'Case unlocked', 'Letters, deadlines and reply help for this case until ' || to_char(v_until at time zone 'America/New_York', 'Mon DD, YYYY'));
  return v_until;
end; $function$
;

CREATE OR REPLACE FUNCTION public.guard_case_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.user_id is distinct from (select auth.uid()) and (select auth.uid()) is not null then raise exception 'not allowed'; end if;
  if new.is_demo and exists (select 1 from public.cases c where c.user_id = new.user_id and c.is_demo) then
    raise exception 'sample_exists: You already have a sample case' using errcode = 'P0001';
  end if;
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.guard_send()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    new.status := 'pending_payment';
    new.price_cents := case new.method when 'mail' then 899 when 'fax' then 199 else null end;
    if new.price_cents is null then raise exception 'bad method'; end if;
    new.provider_id := null; new.error := null; new.stripe_session := null;
    return new;
  end if;
  if current_user = 'authenticated' and old.stripe_session is not null and new.stripe_session is distinct from old.stripe_session then
    raise exception 'not allowed';
  end if;
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.guard_share_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  new.helper_id := null; new.accepted_at := null;
  if (select auth.uid()) is not null then new.owner_id := (select auth.uid()); end if;
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.guard_win_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v numeric;
begin
  select outcome_amount into v from public.cases where id = new.case_id and user_id = new.user_id and status in ('won','settled');
  if not found then raise exception 'not allowed'; end if;
  new.amount := v;
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.is_case_helper(p_case uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists (select 1 from public.case_shares s where s.case_id = p_case and s.helper_id = (select auth.uid())); $function$
;

CREATE OR REPLACE FUNCTION public.is_case_owner(p_case uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists (select 1 from public.cases c where c.id = p_case and c.user_id = (select auth.uid())); $function$
;

CREATE OR REPLACE FUNCTION public.owns_case(p_case uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select exists (select 1 from public.cases c where c.id = p_case); $function$
;

CREATE OR REPLACE FUNCTION private.pe_on_case()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.is_demo or new.user_id is null then return new; end if;
  insert into public.product_events (user_id, name, properties) values (new.user_id, 'key_action', jsonb_build_object('what', 'case', 'category', new.category));
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.pe_on_letter()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.user_id is null then return new; end if;
  if tg_op = 'INSERT' then
    insert into public.product_events (user_id, name, properties) values (new.user_id, 'key_action', jsonb_build_object('what', 'letter', 'kind', new.kind));
  end if;
  if new.status = 'sent' and (tg_op = 'INSERT' or old.status is distinct from 'sent')
     and not exists (select 1 from public.product_events e where e.user_id = new.user_id and e.name = 'activated') then
    insert into public.product_events (user_id, name, properties) values (new.user_id, 'activated', jsonb_build_object('letter', new.id));
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.pe_on_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    insert into public.product_events (user_id, name, created_at) values (new.id, 'signup', coalesce(new.created_at, now()));
  elsif new.plan_status is distinct from old.plan_status then
    insert into public.product_events (user_id, name, properties) values (new.id,
      case
        when new.plan_status = 'trialing' then 'trial_started'
        when new.plan_status = 'active' then 'subscribed'
        when new.plan_status = 'past_due' then 'payment_failed'
        when new.plan_status in ('canceled', 'incomplete_expired', 'unpaid') or (new.plan_status is null and old.plan_status in ('active', 'trialing', 'past_due')) then 'canceled'
        else 'subscription_' || coalesce(new.plan_status, 'changed')
      end,
      jsonb_build_object('from', old.plan_status, 'to', new.plan_status, 'source', new.billing_source));
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.record_attribution(p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ids jsonb := '{}'::jsonb; k text;
begin
  if auth.uid() is null or p is null or jsonb_typeof(p) <> 'object' then return; end if;
  foreach k in array array['gclid', 'fbclid', 'ttclid', 'msclkid', 'gbraid', 'wbraid'] loop
    if coalesce(p -> 'click_ids' ->> k, '') <> '' then ids := ids || jsonb_build_object(k, left(p -> 'click_ids' ->> k, 200)); end if;
  end loop;
  update public.profiles set
    utm_source = left(nullif(p ->> 'utm_source', ''), 120),
    utm_medium = left(nullif(p ->> 'utm_medium', ''), 120),
    utm_campaign = left(nullif(p ->> 'utm_campaign', ''), 200),
    utm_content = left(nullif(p ->> 'utm_content', ''), 200),
    utm_term = left(nullif(p ->> 'utm_term', ''), 200),
    referrer = left(nullif(p ->> 'referrer', ''), 500),
    landing_page = left(nullif(p ->> 'landing_page', ''), 500),
    click_ids = case when ids = '{}'::jsonb then null else ids end,
    signup_source = case when referred_by is not null then 'referral' else private.channel_for(p || jsonb_build_object('click_ids', ids)) end,
    attributed_at = now()
  where id = auth.uid() and attributed_at is null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.referral_bank_month(p_secret text, p_user uuid, p_delta integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  update public.profiles set referral_credit_months = greatest(0, referral_credit_months + p_delta) where id = p_user;
end; $function$
;

CREATE OR REPLACE FUNCTION public.referral_reward(p_secret text, p_user uuid)
 RETURNS TABLE(referrer uuid, referrer_customer text, friend_customer text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  return query
  update public.profiles f set referral_rewarded_at = now()
    from public.profiles r
    where f.id = p_user and f.referred_by = r.id and f.referral_rewarded_at is null
    returning r.id, r.stripe_customer_id, f.stripe_customer_id;
end; $function$
;

CREATE OR REPLACE FUNCTION public.revoke_case_pass(p_secret text, p_ref text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  update public.case_passes set revoked_at = now() where ref = p_ref and revoked_at is null;
  return found;
end; $function$
;

CREATE OR REPLACE FUNCTION public.save_apple_refresh_token(p_token text, p_client_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  if length(p_token) > 1000 or length(p_client_id) > 200 then raise exception 'bad input'; end if;
  insert into private.apple_signin_tokens (user_id, refresh_token, client_id) values ((select auth.uid()), p_token, p_client_id)
  on conflict (user_id) do update set refresh_token = excluded.refresh_token, client_id = excluded.client_id, updated_at = now();
end; $function$
;

CREATE OR REPLACE FUNCTION public.send_set_status(p_secret text, p_id uuid, p_status text, p_provider text, p_error text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  if p_status not in ('paid','sent','failed') then raise exception 'bad status'; end if;
  update public.sends set status = p_status, provider_id = coalesce(p_provider, provider_id), error = p_error, updated_at = now()
  where id = p_id and status <> 'sent';
  return found;
end; $function$
;

CREATE OR REPLACE FUNCTION public.set_case_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  select c.user_id into new.user_id from public.cases c where c.id = new.case_id;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_health_consent(p_on boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.profiles set health_consent_at = case when p_on then now() else null end where id = (select auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.set_renewal_consent(p_text text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.profiles set renewal_consent_at = now(), renewal_consent_text = left(p_text, 2000) where id = (select auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.set_sms_consent(p_on boolean, p_keep boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.profiles set sms_consent_at = case when not p_on then null when p_keep and sms_consent_at is not null then sms_consent_at else now() end
  where id = (select auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.stripe_event_done(p_secret text, p_id text, p_type text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  insert into private.stripe_events (id, type) values (p_id, p_type) on conflict (id) do nothing;
end; $function$
;

CREATE OR REPLACE FUNCTION public.stripe_event_seen(p_secret text, p_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ok boolean;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  return exists (select 1 from private.stripe_events where id = p_id);
end; $function$
;

CREATE OR REPLACE FUNCTION public.support_admin_list(p_status text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.support_is_staff() then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'counts', (select jsonb_build_object('open', count(*) filter (where status = 'open'), 'waiting', count(*) filter (where status = 'waiting'), 'closed', count(*) filter (where status = 'closed')) from public.support_tickets),
    'tickets', coalesce((select jsonb_agg(x order by x.last_message_at desc) from (
      select t.id, t.number, t.email, t.name, t.topic, t.subject, t.status, t.platform, t.user_id is not null as signed_in, t.created_at, t.last_message_at,
        (select left(m.body, 160) from public.support_messages m where m.ticket_id = t.id order by m.created_at desc limit 1) as last_body,
        (select m.from_staff from public.support_messages m where m.ticket_id = t.id order by m.created_at desc limit 1) as last_from_staff,
        (select count(*) from public.support_messages m where m.ticket_id = t.id) as messages
      from public.support_tickets t
      where p_status is null or t.status = p_status
      order by t.last_message_at desc limit 200) x), '[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.support_admin_thread(p_ticket uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.support_is_staff() then raise exception 'not allowed' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'id', t.id, 'number', t.number, 'email', t.email, 'name', t.name, 'topic', t.topic, 'subject', t.subject, 'status', t.status,
    'platform', t.platform, 'page', t.page, 'case_id', t.case_id, 'signed_in', t.user_id is not null, 'created_at', t.created_at,
    'plan', (select p.plan || coalesce(' (' || p.plan_status || ')', '') from public.profiles p where p.id = t.user_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('from_staff', m.from_staff, 'body', m.body, 'created_at', m.created_at) order by m.created_at)
                          from public.support_messages m where m.ticket_id = t.id), '[]'::jsonb))
  from public.support_tickets t where t.id = p_ticket);
end $function$
;

CREATE OR REPLACE FUNCTION public.support_create(p_subject text, p_message text, p_topic text DEFAULT 'other'::text, p_platform text DEFAULT 'web'::text, p_page text DEFAULT NULL::text, p_case_id uuid DEFAULT NULL::uuid, p_email text DEFAULT NULL::text, p_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_name text := nullif(btrim(p_name), '');
  v_token text;
  v_ticket public.support_tickets;
begin
  if length(btrim(coalesce(p_message, ''))) < 10 then raise exception 'Please write a little more so we can help.' using errcode = '22023'; end if;
  if length(p_message) > 5000 then raise exception 'Please keep it under 5,000 characters.' using errcode = '22023'; end if;
  if v_uid is not null then
    select u.email into v_email from auth.users u where u.id = v_uid;
    if v_name is null then select nullif(p.full_name, '') into v_name from public.profiles p where p.id = v_uid; end if;
    if p_case_id is not null and not exists (select 1 from public.cases c where c.id = p_case_id and c.user_id = v_uid) then p_case_id := null; end if;
  else
    v_email := lower(btrim(coalesce(p_email, '')));
    p_case_id := null;
    if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please enter a valid email address.' using errcode = '22023'; end if;
    if (select count(*) from public.support_tickets t where t.user_id is null and t.created_at > now() - interval '1 hour') >= 100 then
      raise exception 'We''re getting a lot of messages right now. Please try again in a few minutes.' using errcode = 'P0001';
    end if;
    v_token := encode(extensions.gen_random_bytes(24), 'hex');
  end if;
  if (select count(*) from public.support_tickets t where lower(t.email) = lower(v_email) and t.created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.support_tickets t where lower(t.email) = lower(v_email) and t.created_at > now() - interval '1 day') >= 15 then
    raise exception 'You''ve sent several messages already. We''ll reply to those first.' using errcode = 'P0001';
  end if;
  insert into public.support_tickets (user_id, email, name, topic, subject, platform, page, case_id, guest_token)
  values (v_uid, v_email, left(v_name, 120),
          case when p_topic in ('account','billing','scan','letters','bug','privacy','other') then p_topic else 'other' end,
          left(coalesce(nullif(btrim(p_subject), ''), left(btrim(p_message), 80)), 160),
          case when p_platform in ('web','ios','android') then p_platform else 'web' end,
          left(p_page, 300), p_case_id, v_token)
  returning * into v_ticket;
  insert into public.support_messages (ticket_id, from_staff, author_id, body) values (v_ticket.id, false, v_uid, btrim(p_message));
  return jsonb_build_object('id', v_ticket.id, 'number', v_ticket.number, 'email', v_ticket.email, 'name', v_ticket.name,
    'subject', v_ticket.subject, 'topic', v_ticket.topic, 'platform', v_ticket.platform, 'token', v_token);
end $function$
;

CREATE OR REPLACE FUNCTION public.support_guest_thread(p_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', t.id, 'number', t.number, 'subject', t.subject, 'status', t.status, 'created_at', t.created_at, 'name', t.name,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('from_staff', m.from_staff, 'body', m.body, 'created_at', m.created_at) order by m.created_at)
                          from public.support_messages m where m.ticket_id = t.id), '[]'::jsonb))
  from public.support_tickets t where p_token is not null and length(p_token) = 48 and t.guest_token = p_token;
$function$
;

CREATE OR REPLACE FUNCTION public.support_inbound(p_secret text, p_email_id text, p_from_email text, p_from_name text, p_subject text, p_body text, p_to text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ok boolean;
  v_email text := lower(btrim(coalesce(p_from_email, '')));
  v_num bigint;
  v_t public.support_tickets;
  v_uid uuid;
  v_new boolean := false;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('skipped', 'bad sender'); end if;
  if exists (select 1 from public.support_messages m where m.external_id = p_email_id) then return jsonb_build_object('skipped', 'duplicate'); end if;
  v_num := nullif(substring(coalesce(p_subject, '') from '#([0-9]{4,9})'), '')::bigint;
  if v_num is not null then
    select * into v_t from public.support_tickets t where t.number = v_num and lower(t.email) = v_email for update;
  end if;
  if v_t.id is null then
    if (select count(*) from public.support_tickets t where lower(t.email) = v_email and t.created_at > now() - interval '1 hour') >= 5 then
      return jsonb_build_object('skipped', 'rate limited');
    end if;
    select u.id into v_uid from auth.users u where lower(u.email) = v_email limit 1;
    insert into public.support_tickets (user_id, email, name, topic, subject, platform, page, source, guest_token)
    values (v_uid, v_email, left(nullif(btrim(p_from_name), ''), 120), 'other',
            left(coalesce(nullif(btrim(regexp_replace(coalesce(p_subject, ''), '^\s*((re|fwd?|fw)\s*:\s*)+', '', 'i')), ''), '(no subject)'), 160),
            'web', left('email to ' || coalesce(p_to, 'takeitback.app'), 300), 'email',
            case when v_uid is null then encode(extensions.gen_random_bytes(24), 'hex') end)
    returning * into v_t;
    v_new := true;
  end if;
  insert into public.support_messages (ticket_id, from_staff, author_id, body, external_id)
  values (v_t.id, false, v_t.user_id, left(coalesce(nullif(btrim(p_body), ''), '(empty message)'), 5000), p_email_id);
  update public.support_tickets set status = 'open', last_message_at = now(), updated_at = now() where id = v_t.id returning * into v_t;
  return jsonb_build_object('id', v_t.id, 'number', v_t.number, 'email', v_t.email, 'name', v_t.name, 'subject', v_t.subject,
    'new', v_new, 'signed_in_owner', v_t.user_id is not null, 'token', v_t.guest_token);
end $function$
;

CREATE OR REPLACE FUNCTION private.support_inbound_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.source = 'email' and lower(new.email) like '%@takeitback.app' then
    raise exception 'mail from our own domain is ignored' using errcode = '22023';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION private.support_is_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin);
$function$
;

CREATE OR REPLACE FUNCTION public.support_mark_read(p_ticket uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.support_tickets set user_unread = false where id = p_ticket and user_id = (select auth.uid()) and user_unread;
$function$
;

CREATE OR REPLACE FUNCTION public.support_reply(p_ticket uuid, p_body text, p_token text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_staff boolean := coalesce(private.support_is_staff(), false);
  v_owner boolean;
  v_t public.support_tickets;
begin
  select * into v_t from public.support_tickets t where t.id = p_ticket for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  v_owner := coalesce(v_uid is not null and v_t.user_id is not null and v_t.user_id = v_uid, false)
          or coalesce(p_token is not null and v_t.guest_token is not null and v_t.guest_token = p_token, false);
  if not (v_staff or v_owner) then raise exception 'not allowed' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_body, ''))) < 1 or length(p_body) > 5000 then raise exception 'Messages can be 1 to 5,000 characters.' using errcode = '22023'; end if;
  if not v_staff and (select count(*) from public.support_messages m where m.ticket_id = p_ticket and m.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That''s a lot of messages in an hour. Please wait for our reply.' using errcode = 'P0001';
  end if;
  insert into public.support_messages (ticket_id, from_staff, author_id, body) values (p_ticket, v_staff, v_uid, btrim(p_body));
  update public.support_tickets set
    status = case when v_staff then 'waiting' else 'open' end,
    user_unread = v_staff,
    last_message_at = now(), updated_at = now()
  where id = p_ticket returning * into v_t;
  return jsonb_build_object('id', v_t.id, 'number', v_t.number, 'email', v_t.email, 'name', v_t.name, 'subject', v_t.subject,
    'from_staff', v_staff, 'signed_in_owner', v_t.user_id is not null, 'token', case when v_staff then v_t.guest_token end);
end $function$
;

CREATE OR REPLACE FUNCTION public.support_set_status(p_ticket uuid, p_status text, p_token text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid());
begin
  if p_status not in ('open','waiting','closed') then raise exception 'bad status' using errcode = '22023'; end if;
  if coalesce(private.support_is_staff(), false) then
    update public.support_tickets set status = p_status, updated_at = now() where id = p_ticket;
  elsif p_status in ('open','closed') then
    update public.support_tickets set status = p_status, updated_at = now()
    where id = p_ticket and (coalesce(v_uid is not null and user_id = v_uid, false) or coalesce(p_token is not null and guest_token = p_token, false));
  else
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.take_apple_refresh_token()
 RETURNS TABLE(refresh_token text, client_id text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  return query delete from private.apple_signin_tokens t where t.user_id = (select auth.uid()) returning t.refresh_token, t.client_id;
end; $function$
;

CREATE OR REPLACE FUNCTION public.touch_last_seen()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '1 hour');
$function$
;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin new.updated_at = now(); return new; end; $function$
;

CREATE OR REPLACE FUNCTION public.unlock_case_deadlines(p_case uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_case public.cases; n integer := 0;
begin
  select * into v_case from public.cases where id = p_case;
  if v_case.id is null or v_case.pending_deadlines is null then return 0; end if;
  if (select auth.uid()) is not null and v_case.user_id <> (select auth.uid()) then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.deadlines d where d.case_id = p_case) then
    insert into public.deadlines (case_id, user_id, title, due_date, owner, rule_note)
    select p_case, v_case.user_id, left(x->>'title', 80), (x->>'due_date')::date, x->>'owner', left(x->>'rule_note', 300)
    from jsonb_array_elements(v_case.pending_deadlines) x
    where x->>'due_date' ~ '^\d{4}-\d{2}-\d{2}$' and x->>'owner' in ('you','them');
    get diagnostics n = row_count;
  end if;
  update public.cases set pending_deadlines = null where id = p_case;
  return n;
end; $function$
;

CREATE OR REPLACE FUNCTION public.uptime_status()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with t as (select * from private.uptime_targets),
  latest as (
    select c.target, c.ok, c.started_at, row_number() over (partition by c.target order by c.started_at desc) rn
    from private.uptime_checks c where c.done and c.started_at > now() - interval '1 hour'
  ),
  runs as (
    select target, started_at, ok,
      row_number() over (partition by target order by started_at) - row_number() over (partition by target, ok order by started_at) as grp
    from private.uptime_checks where done and started_at > now() - interval '30 days'
  ),
  incidents as (
    select target, min(started_at) as began, max(started_at) + interval '1 minute' as ended, count(*) as minutes
    from runs where not ok group by target, grp having count(*) >= 2
  )
  select jsonb_build_object(
    'checked_at', (select max(started_at) from private.uptime_checks where done),
    'parts', coalesce((select jsonb_agg(jsonb_build_object(
      'name', t.name,
      'up', not coalesce((select bool_and(not l.ok) from latest l where l.target = t.name and l.rn <= 2) and (select count(*) from latest l where l.target = t.name and l.rn <= 2) = 2, false),
      'last_ok', (select l.ok from latest l where l.target = t.name and l.rn = 1),
      'uptime_24h', (select round(100.0 * count(*) filter (where ok) / nullif(count(*), 0), 2) from private.uptime_checks c where c.target = t.name and c.done and c.started_at > now() - interval '24 hours'),
      'uptime_30d', (select round(100.0 * count(*) filter (where ok) / nullif(count(*), 0), 2) from private.uptime_checks c where c.target = t.name and c.done and c.started_at > now() - interval '30 days'),
      'ms_24h', (select round(avg(ms) filter (where ok)) from private.uptime_checks c where c.target = t.name and c.done and c.started_at > now() - interval '24 hours'),
      'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'pct', d.pct) order by d.day), '[]'::jsonb) from (
                 select date_trunc('day', c.started_at)::date as day, round(100.0 * count(*) filter (where c.ok) / count(*), 2) as pct
                 from private.uptime_checks c where c.target = t.name and c.done and c.started_at > now() - interval '30 days' group by 1) d)
    ) order by t.sort) from t), '[]'::jsonb),
    'incidents', coalesce((select jsonb_agg(jsonb_build_object('part', i.target, 'began', i.began, 'ended', i.ended, 'minutes', i.minutes,
       'ongoing', i.ended > now() - interval '3 minutes') order by i.began desc) from (select * from incidents order by began desc limit 20) i), '[]'::jsonb)
  );
$function$
;

CREATE OR REPLACE FUNCTION private.uptime_tick()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update private.uptime_checks c set
    done = true,
    status_code = r.status_code,
    ok = (not r.timed_out and r.error_msg is null and r.status_code = t.expect),
    ms = greatest(0, (extract(epoch from (r.created - c.started_at)) * 1000)::int),
    error = coalesce(r.error_msg, case when r.timed_out then 'timed out' end)
  from net._http_response r, private.uptime_targets t
  where not c.done and r.id = c.request_id and t.name = c.target;

  update private.uptime_checks set done = true, ok = false, error = 'no answer'
  where not done and started_at < now() - interval '3 minutes';

  insert into private.uptime_checks (target, request_id)
  select t.name, net.http_get(url := t.url, headers := '{"User-Agent":"TakeItBackUptime/1"}'::jsonb, timeout_milliseconds := 15000)
  from private.uptime_targets t;

  if extract(minute from now()) = 7 then
    delete from private.uptime_checks where started_at < now() - interval '90 days';
  end if;
end $function$
;
-- tables
create table if not exists private.apple_signin_tokens (user_id uuid not null, refresh_token text not null, client_id text not null, updated_at timestamp with time zone default now() not null);
create table if not exists private.config (key text not null, value text not null);
create table if not exists private.stripe_events (id text not null, type text, processed_at timestamp with time zone default now() not null);
create table if not exists private.uptime_checks (id bigint generated always as identity not null, target text not null, request_id bigint, started_at timestamp with time zone default now() not null, done boolean default false not null, ok boolean, status_code integer, ms integer, error text);
create table if not exists private.uptime_targets (name text not null, url text not null, expect integer default 200 not null, sort integer default 0 not null);
create table if not exists public.admin_audit_log (id bigint generated always as identity not null, at timestamp with time zone default now() not null, admin_id uuid, admin_email text, action text not null, target_type text, target_id text, before jsonb, after jsonb, reason text, ip text);
create table if not exists public.admin_roles (user_id uuid not null, role text not null, created_at timestamp with time zone default now() not null, created_by uuid);
create table if not exists public.agency_leads (id uuid default gen_random_uuid() not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, source text default 'intake'::text not null, lang text default 'en'::text not null, stage text default 'new'::text not null, name text not null, email text not null, company text, app_type text, platforms text[] default '{}'::text[] not null, features text[] default '{}'::text[] not null, timeline text, budget text, details text, estimate_low integer, estimate_high integer, weeks_low integer, weeks_high integer, value integer, lost_reason text, notes text, proposal jsonb, project jsonb);
create table if not exists public.ai_calls (id bigint generated always as identity not null, user_id uuid default auth.uid(), kind text not null, model text, input_tokens integer default 0 not null, output_tokens integer default 0 not null, created_at timestamp with time zone default now() not null);
create table if not exists public.ai_usage (id bigint generated always as identity not null, user_id uuid default auth.uid() not null, kind text not null, created_at timestamp with time zone default now() not null);
create table if not exists public.app_daily_metrics (date date not null, app text default 'takeitback'::text not null, mrr_cents bigint default 0 not null, new_mrr_cents bigint default 0 not null, churned_mrr_cents bigint default 0 not null, paying_customers integer default 0 not null, new_signups integer default 0 not null, active_users integer default 0 not null, trials_started integer default 0 not null, spend_cents bigint default 0 not null, tickets_open integer default 0 not null, refunds_cents bigint default 0 not null, computed_at timestamp with time zone default now() not null);
create table if not exists public.app_errors (id bigint generated always as identity not null, user_id uuid default auth.uid(), area text not null, message text not null, path text, created_at timestamp with time zone default now() not null);
create table if not exists public.app_settings (key text not null, value text not null, note text, updated_at timestamp with time zone default now() not null);
create table if not exists public.app_waitlist (id bigint generated always as identity not null, email text not null, platform text not null, created_at timestamp with time zone default now() not null);
create table if not exists public.campaigns (id uuid default gen_random_uuid() not null, name text not null, channel text default 'paid'::text not null, platform text, objective text, budget_cents bigint, daily_budget_cents bigint, target_cac_cents bigint, utm_campaign text, start_date date, end_date date, owner text, status text default 'active'::text not null, creative_url text, created_at timestamp with time zone default now() not null);
create table if not exists public.case_passes (id uuid default gen_random_uuid() not null, case_id uuid not null, user_id uuid not null, expires_at timestamp with time zone not null, source text not null, ref text not null, amount_cents integer, revoked_at timestamp with time zone, created_at timestamp with time zone default now() not null);
create table if not exists public.case_shares (id uuid default gen_random_uuid() not null, case_id uuid not null, owner_id uuid default auth.uid() not null, helper_email text not null, helper_id uuid, created_at timestamp with time zone default now() not null, accepted_at timestamp with time zone);
create table if not exists public.cases (id uuid default gen_random_uuid() not null, user_id uuid not null, category text default 'medical'::text not null, title text default 'New case'::text not null, counterparty text, amount_at_stake numeric(12,2), status text default 'your_move'::text not null, stage integer default 1 not null, received_date date, insured text, paid text, user_state text, summary text, findings jsonb default '[]'::jsonb not null, potential_savings numeric(12,2), red_flag boolean default false not null, red_flag_reason text, next_steps jsonb default '[]'::jsonb not null, outcome_amount numeric(12,2), closed_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, is_demo boolean default false not null, last_payment_on date, pending_deadlines jsonb);
create table if not exists public.deadlines (id uuid default gen_random_uuid() not null, case_id uuid not null, user_id uuid not null, title text not null, due_date date not null, owner text default 'you'::text not null, done boolean default false not null, rule_note text, last_reminded_on date, created_at timestamp with time zone default now() not null);
create table if not exists public.device_tokens (token text not null, user_id uuid not null, platform text default 'ios'::text not null, created_at timestamp with time zone default now() not null, last_seen_at timestamp with time zone default now() not null);
create table if not exists public.documents (id uuid default gen_random_uuid() not null, case_id uuid not null, user_id uuid not null, kind text default 'original'::text not null, storage_path text not null, file_name text, mime_type text, label text, analysis jsonb, created_at timestamp with time zone default now() not null);
create table if not exists public.events (id uuid default gen_random_uuid() not null, case_id uuid not null, user_id uuid not null, kind text default 'event'::text not null, title text not null, detail text, happened_at timestamp with time zone default now() not null);
create table if not exists public.letters (id uuid default gen_random_uuid() not null, case_id uuid not null, user_id uuid not null, kind text default 'dispute'::text not null, recipient text, subject text, body text default ''::text not null, status text default 'draft'::text not null, sent_at timestamp with time zone, sent_method text, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table if not exists public.marketing_spend_daily (date date not null, platform text not null, campaign_key text default ''::text not null, campaign_id uuid, spend_cents bigint default 0 not null, impressions bigint default 0 not null, clicks bigint default 0 not null, conversions bigint default 0 not null, currency text default 'USD'::text not null, source text default 'csv'::text not null, imported_at timestamp with time zone default now() not null);
create table if not exists public.portfolio_goals (metric text not null, target numeric not null, updated_at timestamp with time zone default now() not null);
create table if not exists public.portfolio_issues (id uuid default gen_random_uuid() not null, title text not null, details text, fix text, app text default 'portfolio'::text not null, category text default 'bug'::text not null, severity text default 'medium'::text not null, status text default 'open'::text not null, source text, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, resolved_at timestamp with time zone);
create table if not exists public.portfolio_messages (id uuid default gen_random_uuid() not null, name text not null, email text not null, topic text default 'general'::text not null, app text, company text, message text not null, status text default 'new'::text not null, created_at timestamp with time zone default now() not null);
create table if not exists public.portfolio_plan (id text not null, data jsonb not null, updated_at timestamp with time zone default now() not null);
create table if not exists public.product_events (id bigint generated always as identity not null, user_id uuid, name text not null, properties jsonb default '{}'::jsonb not null, created_at timestamp with time zone default now() not null);
create table if not exists public.profiles (id uuid not null, full_name text, state text, remind_email boolean default true not null, morning_briefing boolean default true not null, plan text default 'free'::text not null, created_at timestamp with time zone default now() not null, stripe_customer_id text, stripe_subscription_id text, plan_status text, current_period_end timestamp with time zone, is_admin boolean default false not null, phone text, sms_opt_in boolean default false not null, address_line1 text, address_line2 text, address_city text, address_state text, address_zip text, inbox_token text default encode(gen_random_bytes(5), 'hex'::text), health_consent_at timestamp with time zone, sms_consent_at timestamp with time zone, renewal_consent_at timestamp with time zone, renewal_consent_text text, language text default 'en'::text not null, referral_code text default lower(substr(encode(gen_random_bytes(6), 'hex'::text), 1, 8)), referred_by uuid, referral_rewarded_at timestamp with time zone, referral_credit_months integer default 0 not null, welcome_sent_at timestamp with time zone, billing_source text, apple_original_transaction_id text, apple_signed_at timestamp with time zone, google_purchase_token text, google_signed_at timestamp with time zone, last_seen_at timestamp with time zone, signup_source text, utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text, referrer text, landing_page text, click_ids jsonb, attributed_at timestamp with time zone);
create table if not exists public.push_subscriptions (id uuid default gen_random_uuid() not null, user_id uuid default auth.uid() not null, endpoint text not null, p256dh text not null, auth text not null, user_agent text, created_at timestamp with time zone default now());
create table if not exists public.roadmap_items (id uuid default gen_random_uuid() not null, title text not null, detail text, lane text default 'next'::text not null, priority text default 'normal'::text not null, area text, sort integer default 0 not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, done_at timestamp with time zone, target_on date, blocked_reason text, declined_reason text);
create table if not exists public.sends (id uuid default gen_random_uuid() not null, user_id uuid not null, case_id uuid not null, letter_id uuid not null, method text not null, to_name text, to_address jsonb, fax_number text, status text default 'pending_payment'::text not null, provider_id text, stripe_session text, price_cents integer, error text, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table if not exists public.support_messages (id uuid default gen_random_uuid() not null, ticket_id uuid not null, from_staff boolean default false not null, author_id uuid, body text not null, created_at timestamp with time zone default now() not null, external_id text);
create table if not exists public.support_tickets (id uuid default gen_random_uuid() not null, number bigint generated always as identity not null, user_id uuid, email text not null, name text, topic text default 'other'::text not null, subject text not null, status text default 'open'::text not null, platform text default 'web'::text not null, page text, case_id uuid, guest_token text, user_unread boolean default false not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, last_message_at timestamp with time zone default now() not null, source text default 'form'::text not null);
create table if not exists public.wins (id uuid default gen_random_uuid() not null, user_id uuid default auth.uid() not null, case_id uuid not null, category text not null, amount numeric, created_at timestamp with time zone default now() not null);
-- keys and checks
alter table public.deadlines add constraint deadlines_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_plan_check CHECK ((plan = ANY (ARRAY['free'::text, 'premium'::text])));
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.wins add constraint wins_pkey PRIMARY KEY (id);
alter table public.cases add constraint cases_category_check CHECK ((category = ANY (ARRAY['medical'::text, 'insurance'::text, 'landlord'::text, 'debt'::text, 'other'::text])));
alter table public.cases add constraint cases_status_check CHECK ((status = ANY (ARRAY['analyzing'::text, 'your_move'::text, 'waiting'::text, 'needs_help'::text, 'won'::text, 'settled'::text, 'closed'::text])));
alter table public.cases add constraint cases_pkey PRIMARY KEY (id);
alter table public.documents add constraint documents_kind_check CHECK ((kind = ANY (ARRAY['original'::text, 'reply'::text, 'proof'::text, 'evidence'::text, 'other'::text])));
alter table public.documents add constraint documents_pkey PRIMARY KEY (id);
alter table public.letters add constraint letters_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text])));
alter table public.letters add constraint letters_pkey PRIMARY KEY (id);
alter table public.deadlines add constraint deadlines_owner_check CHECK ((owner = ANY (ARRAY['you'::text, 'them'::text])));
alter table public.events add constraint events_kind_check CHECK ((kind = ANY (ARRAY['event'::text, 'note'::text, 'call'::text])));
alter table public.events add constraint events_pkey PRIMARY KEY (id);
alter table private.config add constraint config_pkey PRIMARY KEY (key);
alter table public.roadmap_items add constraint roadmap_items_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 200)));
alter table public.wins add constraint wins_case_id_key UNIQUE (case_id);
alter table public.roadmap_items add constraint roadmap_done_agrees_with_lane CHECK (((lane = 'done'::text) = (done_at IS NOT NULL)));
alter table public.roadmap_items add constraint roadmap_items_pkey PRIMARY KEY (id);
alter table public.portfolio_goals add constraint portfolio_goals_metric_check CHECK ((metric = ANY (ARRAY['users'::text, 'new_users'::text, 'active30'::text, 'mrr'::text, 'revenue30'::text])));
alter table public.portfolio_goals add constraint portfolio_goals_target_check CHECK ((target >= (0)::numeric));
alter table public.portfolio_goals add constraint portfolio_goals_pkey PRIMARY KEY (metric);
alter table public.portfolio_plan add constraint portfolio_plan_pkey PRIMARY KEY (id);
alter table public.portfolio_issues add constraint portfolio_issues_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 200)));
alter table public.portfolio_issues add constraint portfolio_issues_pkey PRIMARY KEY (id);
alter table public.case_shares add constraint case_shares_pkey PRIMARY KEY (id);
alter table public.case_shares add constraint case_shares_case_id_helper_email_key UNIQUE (case_id, helper_email);
alter table public.sends add constraint sends_method_check CHECK ((method = ANY (ARRAY['mail'::text, 'fax'::text])));
alter table public.sends add constraint sends_pkey PRIMARY KEY (id);
alter table public.case_passes add constraint case_passes_ref_key UNIQUE (ref);
alter table public.portfolio_messages add constraint portfolio_messages_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 120)));
alter table public.portfolio_messages add constraint portfolio_messages_email_check CHECK (((char_length(email) >= 3) AND (char_length(email) <= 254)));
alter table public.portfolio_messages add constraint portfolio_messages_message_check CHECK (((char_length(message) >= 1) AND (char_length(message) <= 5000)));
alter table public.portfolio_messages add constraint portfolio_messages_status_check CHECK ((status = ANY (ARRAY['new'::text, 'read'::text, 'replied'::text, 'archived'::text])));
alter table public.portfolio_messages add constraint portfolio_messages_pkey PRIMARY KEY (id);
alter table public.ai_usage add constraint ai_usage_pkey PRIMARY KEY (id);
alter table public.app_errors add constraint app_errors_pkey PRIMARY KEY (id);
alter table public.push_subscriptions add constraint push_subscriptions_pkey PRIMARY KEY (id);
alter table public.push_subscriptions add constraint push_subscriptions_endpoint_key UNIQUE (endpoint);
alter table public.profiles add constraint profiles_language_check CHECK ((language = ANY (ARRAY['en'::text, 'es'::text])));
alter table public.profiles add constraint profiles_referral_code_key UNIQUE (referral_code);
alter table public.ai_calls add constraint ai_calls_pkey PRIMARY KEY (id);
alter table public.agency_leads add constraint agency_leads_stage_check CHECK ((stage = ANY (ARRAY['new'::text, 'contacted'::text, 'quoted'::text, 'won'::text, 'lost'::text])));
alter table public.agency_leads add constraint agency_leads_pkey PRIMARY KEY (id);
alter table public.app_waitlist add constraint app_waitlist_email_check CHECK (((email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'::text) AND (length(email) <= 254)));
alter table public.app_waitlist add constraint app_waitlist_platform_check CHECK ((platform = ANY (ARRAY['iphone'::text, 'android'::text, 'both'::text])));
alter table public.app_waitlist add constraint app_waitlist_pkey PRIMARY KEY (id);
alter table public.app_waitlist add constraint app_waitlist_email_platform_key UNIQUE (email, platform);
alter table public.device_tokens add constraint device_tokens_pkey PRIMARY KEY (token);
alter table private.apple_signin_tokens add constraint apple_signin_tokens_pkey PRIMARY KEY (user_id);
alter table public.case_passes add constraint case_passes_pkey PRIMARY KEY (id);
alter table private.stripe_events add constraint stripe_events_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_billing_source_check CHECK ((billing_source = ANY (ARRAY['stripe'::text, 'apple'::text, 'google'::text])));
alter table public.case_passes add constraint case_passes_source_check CHECK ((source = ANY (ARRAY['stripe'::text, 'apple'::text, 'google'::text, 'admin'::text])));
alter table public.support_tickets add constraint support_tickets_email_check CHECK (((email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text) AND (length(email) <= 254)));
alter table public.support_tickets add constraint support_tickets_name_check CHECK ((length(name) <= 120));
alter table public.support_tickets add constraint support_tickets_topic_check CHECK ((topic = ANY (ARRAY['account'::text, 'billing'::text, 'scan'::text, 'letters'::text, 'bug'::text, 'privacy'::text, 'other'::text])));
alter table public.support_tickets add constraint support_tickets_subject_check CHECK (((length(subject) >= 1) AND (length(subject) <= 160)));
alter table public.support_tickets add constraint support_tickets_status_check CHECK ((status = ANY (ARRAY['open'::text, 'waiting'::text, 'closed'::text])));
alter table public.support_tickets add constraint support_tickets_platform_check CHECK ((platform = ANY (ARRAY['web'::text, 'ios'::text, 'android'::text])));
alter table public.support_tickets add constraint support_tickets_page_check CHECK ((length(page) <= 300));
alter table public.support_tickets add constraint support_tickets_pkey PRIMARY KEY (id);
alter table public.support_tickets add constraint support_tickets_number_key UNIQUE (number);
alter table public.support_tickets add constraint support_tickets_guest_token_key UNIQUE (guest_token);
alter table public.support_messages add constraint support_messages_body_check CHECK (((length(body) >= 1) AND (length(body) <= 5000)));
alter table public.support_messages add constraint support_messages_pkey PRIMARY KEY (id);
alter table private.uptime_targets add constraint uptime_targets_pkey PRIMARY KEY (name);
alter table private.uptime_checks add constraint uptime_checks_pkey PRIMARY KEY (id);
alter table public.support_messages add constraint support_messages_external_id_key UNIQUE (external_id);
alter table public.support_tickets add constraint support_tickets_source_check CHECK ((source = ANY (ARRAY['form'::text, 'email'::text])));
alter table public.app_settings add constraint app_settings_pkey PRIMARY KEY (key);
alter table public.admin_roles add constraint admin_roles_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'admin'::text, 'support'::text, 'marketing'::text, 'readonly'::text])));
alter table public.admin_roles add constraint admin_roles_pkey PRIMARY KEY (user_id);
alter table public.admin_audit_log add constraint admin_audit_log_pkey PRIMARY KEY (id);
alter table public.product_events add constraint product_events_pkey PRIMARY KEY (id);
alter table public.campaigns add constraint campaigns_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'paused'::text, 'ended'::text])));
alter table public.campaigns add constraint campaigns_pkey PRIMARY KEY (id);
alter table public.campaigns add constraint campaigns_utm_campaign_key UNIQUE (utm_campaign);
alter table public.marketing_spend_daily add constraint marketing_spend_daily_pkey PRIMARY KEY (date, platform, campaign_key);
alter table public.app_daily_metrics add constraint app_daily_metrics_pkey PRIMARY KEY (date);
alter table public.roadmap_items add constraint roadmap_items_lane_check CHECK ((lane = ANY (ARRAY['now'::text, 'next'::text, 'later'::text, 'done'::text, 'declined'::text])));
alter table public.roadmap_items add constraint roadmap_items_priority_check CHECK ((priority = ANY (ARRAY['critical'::text, 'high'::text, 'normal'::text, 'low'::text])));
-- foreign keys
alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.deadlines add constraint deadlines_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE;
alter table public.cases add constraint cases_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.documents add constraint documents_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE;
alter table public.documents add constraint documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.letters add constraint letters_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE;
alter table public.letters add constraint letters_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.deadlines add constraint deadlines_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.events add constraint events_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE;
alter table public.events add constraint events_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.case_shares add constraint case_shares_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE;
alter table public.case_shares add constraint case_shares_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.case_shares add constraint case_shares_helper_id_fkey FOREIGN KEY (helper_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.sends add constraint sends_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.sends add constraint sends_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE;
alter table public.sends add constraint sends_letter_id_fkey FOREIGN KEY (letter_id) REFERENCES letters(id) ON DELETE CASCADE;
alter table public.ai_usage add constraint ai_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.app_errors add constraint app_errors_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.push_subscriptions add constraint push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.profiles add constraint profiles_referred_by_fkey FOREIGN KEY (referred_by) REFERENCES profiles(id) ON DELETE SET NULL;
alter table public.wins add constraint wins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.wins add constraint wins_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE;
alter table public.ai_calls add constraint ai_calls_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.device_tokens add constraint device_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.apple_signin_tokens add constraint apple_signin_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.case_passes add constraint case_passes_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE;
alter table public.case_passes add constraint case_passes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.support_tickets add constraint support_tickets_case_id_fkey FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE SET NULL;
alter table public.support_messages add constraint support_messages_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE;
alter table public.support_messages add constraint support_messages_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table private.uptime_checks add constraint uptime_checks_target_fkey FOREIGN KEY (target) REFERENCES private.uptime_targets(name) ON DELETE CASCADE;
alter table public.support_tickets add constraint support_tickets_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.admin_roles add constraint admin_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.admin_roles add constraint admin_roles_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.product_events add constraint product_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.marketing_spend_daily add constraint marketing_spend_daily_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL;
-- indexes
CREATE INDEX agency_leads_stage_idx ON public.agency_leads USING btree (stage, created_at DESC);
CREATE INDEX portfolio_issues_created_idx ON public.portfolio_issues USING btree (created_at DESC);
CREATE UNIQUE INDEX profiles_stripe_customer_idx ON public.profiles USING btree (stripe_customer_id) WHERE (stripe_customer_id IS NOT NULL);
CREATE INDEX product_events_name_created ON public.product_events USING btree (name, created_at);
CREATE INDEX letters_case_id_idx ON public.letters USING btree (case_id);
CREATE INDEX sends_case_idx ON public.sends USING btree (case_id);
CREATE INDEX profiles_referred_by_idx ON public.profiles USING btree (referred_by);
CREATE INDEX deadlines_user_due_idx ON public.deadlines USING btree (user_id, due_date) WHERE (NOT done);
CREATE INDEX support_tickets_case_idx ON public.support_tickets USING btree (case_id);
CREATE INDEX support_messages_ticket_idx ON public.support_messages USING btree (ticket_id, created_at);
CREATE INDEX case_shares_case_idx ON public.case_shares USING btree (case_id);
CREATE INDEX portfolio_messages_created_idx ON public.portfolio_messages USING btree (created_at DESC);
CREATE INDEX documents_case_id_idx ON public.documents USING btree (case_id);
CREATE INDEX sends_letter_idx ON public.sends USING btree (letter_id);
CREATE INDEX case_shares_owner_idx ON public.case_shares USING btree (owner_id);
CREATE INDEX sends_user_idx ON public.sends USING btree (user_id);
CREATE INDEX case_passes_case ON public.case_passes USING btree (case_id);
CREATE INDEX product_events_user ON public.product_events USING btree (user_id, created_at);
CREATE INDEX uptime_checks_pending_idx ON private.uptime_checks USING btree (started_at) WHERE (NOT done);
CREATE INDEX device_tokens_user ON public.device_tokens USING btree (user_id);
CREATE INDEX support_messages_author_idx ON public.support_messages USING btree (author_id);
CREATE UNIQUE INDEX profiles_apple_otx ON public.profiles USING btree (apple_original_transaction_id) WHERE (apple_original_transaction_id IS NOT NULL);
CREATE INDEX support_tickets_user_idx ON public.support_tickets USING btree (user_id, last_message_at DESC);
CREATE INDEX app_errors_time_idx ON public.app_errors USING btree (created_at DESC);
CREATE INDEX events_case_id_idx ON public.events USING btree (case_id, happened_at DESC);
CREATE INDEX wins_user_idx ON public.wins USING btree (user_id);
CREATE INDEX deadlines_case_id_idx ON public.deadlines USING btree (case_id);
CREATE INDEX letters_user_id_idx ON public.letters USING btree (user_id);
CREATE UNIQUE INDEX profiles_inbox_token_key ON public.profiles USING btree (inbox_token);
CREATE INDEX case_shares_helper_idx ON public.case_shares USING btree (helper_id);
CREATE INDEX cases_user_id_idx ON public.cases USING btree (user_id);
CREATE INDEX ai_calls_created_idx ON public.ai_calls USING btree (created_at);
CREATE INDEX ai_usage_user_time_idx ON public.ai_usage USING btree (user_id, created_at DESC);
CREATE INDEX ai_calls_user ON public.ai_calls USING btree (user_id);
CREATE INDEX app_errors_user_idx ON public.app_errors USING btree (user_id);
CREATE INDEX push_subscriptions_user_id_idx ON public.push_subscriptions USING btree (user_id);
CREATE INDEX support_tickets_status_idx ON public.support_tickets USING btree (status, last_message_at DESC);
CREATE INDEX events_user_id_idx ON public.events USING btree (user_id);
CREATE INDEX documents_user_id_idx ON public.documents USING btree (user_id);
CREATE INDEX case_passes_user ON public.case_passes USING btree (user_id);
CREATE INDEX uptime_checks_target_idx ON private.uptime_checks USING btree (target, started_at DESC);
CREATE INDEX support_tickets_email_idx ON public.support_tickets USING btree (lower(email), created_at DESC);
-- triggers
CREATE TRIGGER cases_touch BEFORE UPDATE ON public.cases FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER letters_touch BEFORE UPDATE ON public.letters FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER set_owner BEFORE INSERT ON public.sends FOR EACH ROW EXECUTE FUNCTION set_case_owner();
CREATE TRIGGER set_owner BEFORE INSERT ON public.deadlines FOR EACH ROW EXECUTE FUNCTION set_case_owner();
CREATE TRIGGER set_owner BEFORE INSERT ON public.events FOR EACH ROW EXECUTE FUNCTION set_case_owner();
CREATE TRIGGER set_owner BEFORE INSERT ON public.letters FOR EACH ROW EXECUTE FUNCTION set_case_owner();
CREATE TRIGGER set_owner BEFORE INSERT ON public.documents FOR EACH ROW EXECUTE FUNCTION set_case_owner();
CREATE TRIGGER free_case_limit BEFORE INSERT ON public.cases FOR EACH ROW EXECUTE FUNCTION enforce_free_case_limit();
CREATE TRIGGER guard_case_insert BEFORE INSERT ON public.cases FOR EACH ROW EXECUTE FUNCTION guard_case_insert();
CREATE TRIGGER guard_send BEFORE INSERT OR UPDATE ON public.sends FOR EACH ROW EXECUTE FUNCTION guard_send();
CREATE TRIGGER guard_share_insert BEFORE INSERT ON public.case_shares FOR EACH ROW EXECUTE FUNCTION guard_share_insert();
CREATE TRIGGER guard_win_insert BEFORE INSERT ON public.wins FOR EACH ROW EXECUTE FUNCTION guard_win_insert();
CREATE TRIGGER support_inbound_guard BEFORE INSERT ON public.support_tickets FOR EACH ROW EXECUTE FUNCTION private.support_inbound_guard();
CREATE TRIGGER admin_audit_log_append_only BEFORE DELETE OR UPDATE ON public.admin_audit_log FOR EACH ROW EXECUTE FUNCTION private.audit_log_is_append_only();
CREATE TRIGGER admin_audit_log_no_truncate BEFORE TRUNCATE ON public.admin_audit_log FOR EACH STATEMENT EXECUTE FUNCTION private.audit_log_is_append_only();
CREATE TRIGGER product_events_profile AFTER INSERT OR UPDATE OF plan_status ON public.profiles FOR EACH ROW EXECUTE FUNCTION private.pe_on_profile();
CREATE TRIGGER product_events_case AFTER INSERT ON public.cases FOR EACH ROW EXECUTE FUNCTION private.pe_on_case();
CREATE TRIGGER product_events_letter AFTER INSERT OR UPDATE OF status ON public.letters FOR EACH ROW EXECUTE FUNCTION private.pe_on_letter();
-- row-level security
alter table public.admin_audit_log enable row level security;
alter table public.admin_roles enable row level security;
alter table public.agency_leads enable row level security;
alter table public.ai_calls enable row level security;
alter table public.ai_usage enable row level security;
alter table public.app_daily_metrics enable row level security;
alter table public.app_errors enable row level security;
alter table public.app_settings enable row level security;
alter table public.app_waitlist enable row level security;
alter table public.campaigns enable row level security;
alter table public.case_passes enable row level security;
alter table public.case_shares enable row level security;
alter table public.cases enable row level security;
alter table public.deadlines enable row level security;
alter table public.device_tokens enable row level security;
alter table public.documents enable row level security;
alter table public.events enable row level security;
alter table public.letters enable row level security;
alter table public.marketing_spend_daily enable row level security;
alter table public.portfolio_goals enable row level security;
alter table public.portfolio_issues enable row level security;
alter table public.portfolio_messages enable row level security;
alter table public.portfolio_plan enable row level security;
alter table public.product_events enable row level security;
alter table public.profiles enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.roadmap_items enable row level security;
alter table public.sends enable row level security;
alter table public.support_messages enable row level security;
alter table public.support_tickets enable row level security;
alter table public.wins enable row level security;
alter table private.uptime_checks enable row level security;
alter table private.uptime_targets enable row level security;
create policy "own profile select" on public.profiles as permissive for SELECT to authenticated using ((id = ( SELECT auth.uid() AS uid)));
create policy "own profile update" on public.profiles as permissive for UPDATE to authenticated using ((id = ( SELECT auth.uid() AS uid))) with check ((id = ( SELECT auth.uid() AS uid)));
create policy "own profile insert" on public.profiles as permissive for INSERT to authenticated with check ((id = ( SELECT auth.uid() AS uid)));
create policy "own rows select" on public.cases as permissive for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows insert" on public.cases as permissive for INSERT to authenticated with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows update" on public.cases as permissive for UPDATE to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows delete" on public.cases as permissive for DELETE to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows select" on public.documents as permissive for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows insert" on public.documents as permissive for INSERT to authenticated with check (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
create policy "case rows update" on public.events as permissive for UPDATE to authenticated using (owns_case(case_id)) with check (owns_case(case_id));
create policy "own rows update" on public.documents as permissive for UPDATE to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) with check (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
create policy "own rows delete" on public.documents as permissive for DELETE to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows select" on public.letters as permissive for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows insert" on public.letters as permissive for INSERT to authenticated with check (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
create policy "own rows update" on public.letters as permissive for UPDATE to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) with check (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
create policy "own rows delete" on public.letters as permissive for DELETE to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows select" on public.deadlines as permissive for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows insert" on public.deadlines as permissive for INSERT to authenticated with check (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
create policy "case rows insert" on public.deadlines as permissive for INSERT to authenticated with check (owns_case(case_id));
create policy "case rows update" on public.deadlines as permissive for UPDATE to authenticated using (owns_case(case_id)) with check (owns_case(case_id));
create policy "own rows update" on public.deadlines as permissive for UPDATE to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) with check (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
create policy "own rows delete" on public.deadlines as permissive for DELETE to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows select" on public.events as permissive for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own rows insert" on public.events as permissive for INSERT to authenticated with check (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
create policy "case rows delete" on public.deadlines as permissive for DELETE to authenticated using (owns_case(case_id));
create policy "case rows select" on public.events as permissive for SELECT to authenticated using (owns_case(case_id));
create policy "case rows insert" on public.events as permissive for INSERT to authenticated with check (owns_case(case_id));
create policy "own rows update" on public.events as permissive for UPDATE to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) with check (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
create policy "own rows delete" on public.events as permissive for DELETE to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "case files read own" on storage.objects as permissive for SELECT to authenticated using (((bucket_id = 'case-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "case files delete own" on storage.objects as permissive for DELETE to authenticated using (((bucket_id = 'case-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "helper sees own shares" on public.case_shares as permissive for SELECT to authenticated using ((helper_id = ( SELECT auth.uid() AS uid)));
create policy "helper leaves share" on public.case_shares as permissive for DELETE to authenticated using ((helper_id = ( SELECT auth.uid() AS uid)));
create policy "case rows select" on public.sends as permissive for SELECT to authenticated using (owns_case(case_id));
create policy "case rows insert" on public.sends as permissive for INSERT to authenticated with check (owns_case(case_id));
create policy "case rows update" on public.sends as permissive for UPDATE to authenticated using (owns_case(case_id)) with check (owns_case(case_id));
create policy "case rows select" on public.deadlines as permissive for SELECT to authenticated using (owns_case(case_id));
create policy "case rows delete" on public.events as permissive for DELETE to authenticated using (owns_case(case_id));
create policy "case rows select" on public.letters as permissive for SELECT to authenticated using (owns_case(case_id));
create policy "case rows insert" on public.letters as permissive for INSERT to authenticated with check (owns_case(case_id));
create policy "case rows update" on public.letters as permissive for UPDATE to authenticated using (owns_case(case_id)) with check (owns_case(case_id));
create policy "case rows delete" on public.letters as permissive for DELETE to authenticated using (owns_case(case_id));
create policy "case rows select" on public.documents as permissive for SELECT to authenticated using (owns_case(case_id));
create policy "case rows insert" on public.documents as permissive for INSERT to authenticated with check (owns_case(case_id));
create policy "case rows update" on public.documents as permissive for UPDATE to authenticated using (owns_case(case_id)) with check (owns_case(case_id));
create policy "case rows delete" on public.documents as permissive for DELETE to authenticated using (owns_case(case_id));
create policy "case files read" on storage.objects as permissive for SELECT to authenticated using (((bucket_id = 'case-files'::text) AND case_folder_ok(name)));
create policy "case files insert" on storage.objects as permissive for INSERT to authenticated with check (((bucket_id = 'case-files'::text) AND case_folder_ok(name)));
create policy "case files delete" on storage.objects as permissive for DELETE to authenticated using (((bucket_id = 'case-files'::text) AND case_folder_ok(name)));
create policy "helpers select" on public.cases as permissive for SELECT to authenticated using (is_case_helper(id));
create policy "helpers update" on public.cases as permissive for UPDATE to authenticated using (is_case_helper(id)) with check (is_case_helper(id));
create policy "owner manages shares" on public.case_shares as permissive for ALL to authenticated using ((owner_id = ( SELECT auth.uid() AS uid))) with check (((owner_id = ( SELECT auth.uid() AS uid)) AND is_case_owner(case_id)));
create policy "own usage insert" on public.ai_usage as permissive for INSERT to authenticated with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own usage select" on public.ai_usage as permissive for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "log own errors" on public.app_errors as permissive for INSERT to authenticated with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "Own push subscriptions: select" on public.push_subscriptions as permissive for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Own push subscriptions: insert" on public.push_subscriptions as permissive for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Own push subscriptions: update" on public.push_subscriptions as permissive for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Own push subscriptions: delete" on public.push_subscriptions as permissive for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Wins are public" on public.wins as permissive for SELECT to anon, authenticated using (true);
create policy "Share your own win" on public.wins as permissive for INSERT to authenticated with check (((( SELECT auth.uid() AS uid) = user_id) AND owns_case(case_id)));
create policy "Unshare your own win" on public.wins as permissive for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Record own AI calls" on public.ai_calls as permissive for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Anyone can join the app waitlist" on public.app_waitlist as permissive for INSERT to anon, authenticated with check (true);
create policy "own device tokens" on public.device_tokens as permissive for ALL to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "see own case passes" on public.case_passes as permissive for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "case files insert own" on storage.objects as permissive for INSERT to authenticated with check (((bucket_id = 'case-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND case_folder_ok(name)));
create policy "own tickets" on public.support_tickets as permissive for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "own ticket messages" on public.support_messages as permissive for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM support_tickets t
  WHERE ((t.id = support_messages.ticket_id) AND (t.user_id = ( SELECT auth.uid() AS uid))))));
create policy "Anyone can read app settings" on public.app_settings as permissive for SELECT to anon, authenticated using (true);
-- table and column access
revoke all on table public.admin_audit_log from public, anon, authenticated;
revoke all on table public.admin_roles from public, anon, authenticated;
revoke all on table public.agency_leads from public, anon, authenticated;
revoke all on table public.ai_calls from public, anon, authenticated;
revoke all on table public.ai_usage from public, anon, authenticated;
revoke all on table public.app_daily_metrics from public, anon, authenticated;
revoke all on table public.app_errors from public, anon, authenticated;
revoke all on table public.app_settings from public, anon, authenticated;
revoke all on table public.app_waitlist from public, anon, authenticated;
revoke all on table public.campaigns from public, anon, authenticated;
revoke all on table public.case_passes from public, anon, authenticated;
revoke all on table public.case_shares from public, anon, authenticated;
revoke all on table public.cases from public, anon, authenticated;
revoke all on table public.deadlines from public, anon, authenticated;
revoke all on table public.device_tokens from public, anon, authenticated;
revoke all on table public.documents from public, anon, authenticated;
revoke all on table public.events from public, anon, authenticated;
revoke all on table public.letters from public, anon, authenticated;
revoke all on table public.marketing_spend_daily from public, anon, authenticated;
revoke all on table public.portfolio_goals from public, anon, authenticated;
revoke all on table public.portfolio_issues from public, anon, authenticated;
revoke all on table public.portfolio_messages from public, anon, authenticated;
revoke all on table public.portfolio_plan from public, anon, authenticated;
revoke all on table public.product_events from public, anon, authenticated;
revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.push_subscriptions from public, anon, authenticated;
revoke all on table public.roadmap_items from public, anon, authenticated;
revoke all on table public.sends from public, anon, authenticated;
revoke all on table public.support_messages from public, anon, authenticated;
revoke all on table public.support_tickets from public, anon, authenticated;
revoke all on table public.wins from public, anon, authenticated;
revoke all on table private.apple_signin_tokens from public, anon, authenticated;
revoke all on table private.config from public, anon, authenticated;
revoke all on table private.stripe_events from public, anon, authenticated;
revoke all on table private.uptime_checks from public, anon, authenticated;
revoke all on table private.uptime_targets from public, anon, authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.events to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.roadmap_items to authenticated;
grant INSERT, SELECT, REFERENCES, TRIGGER, MAINTAIN on table public.admin_audit_log to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_errors to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.agency_leads to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_settings to service_role;
grant INSERT, SELECT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.case_shares to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.agency_leads to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.case_shares to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.events to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.roadmap_items to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.ai_usage to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.case_passes to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.agency_leads to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.portfolio_goals to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.case_shares to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_errors to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.admin_roles to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.wins to service_role;
grant INSERT, SELECT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.cases to authenticated;
grant SELECT, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_settings to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.ai_usage to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.deadlines to service_role;
grant SELECT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.profiles to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_waitlist to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.deadlines to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.marketing_spend_daily to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.sends to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.roadmap_items to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.deadlines to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.ai_calls to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.events to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.profiles to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.sends to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.device_tokens to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.documents to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.device_tokens to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.case_passes to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.letters to anon;
grant SELECT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.profiles to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.letters to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_errors to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.device_tokens to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.portfolio_goals to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.cases to service_role;
grant INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.wins to authenticated;
grant SELECT on table public.support_messages to authenticated;
grant INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.wins to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.portfolio_issues to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.cases to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.ai_calls to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.support_messages to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_daily_metrics to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_waitlist to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.support_tickets to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.portfolio_goals to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.portfolio_plan to service_role;
grant SELECT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.sends to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.case_passes to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.portfolio_messages to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.letters to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.campaigns to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_waitlist to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.ai_calls to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.documents to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.documents to service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.push_subscriptions to service_role;
grant SELECT, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.app_settings to anon;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.ai_usage to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.push_subscriptions to authenticated;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.product_events to service_role;
grant UPDATE (category) on table public.cases to authenticated;
grant UPDATE (title) on table public.cases to authenticated;
grant UPDATE (counterparty) on table public.cases to authenticated;
grant UPDATE (amount_at_stake) on table public.cases to authenticated;
grant UPDATE (status) on table public.cases to authenticated;
grant UPDATE (stage) on table public.cases to authenticated;
grant UPDATE (received_date) on table public.cases to authenticated;
grant UPDATE (insured) on table public.cases to authenticated;
grant UPDATE (paid) on table public.cases to authenticated;
grant UPDATE (user_state) on table public.cases to authenticated;
grant UPDATE (summary) on table public.cases to authenticated;
grant UPDATE (findings) on table public.cases to authenticated;
grant UPDATE (potential_savings) on table public.cases to authenticated;
grant UPDATE (red_flag) on table public.cases to authenticated;
grant UPDATE (red_flag_reason) on table public.cases to authenticated;
grant UPDATE (next_steps) on table public.cases to authenticated;
grant UPDATE (outcome_amount) on table public.cases to authenticated;
grant UPDATE (closed_at) on table public.cases to authenticated;
grant UPDATE (updated_at) on table public.cases to authenticated;
grant UPDATE (last_payment_on) on table public.cases to authenticated;
grant UPDATE (pending_deadlines) on table public.cases to authenticated;
grant UPDATE (full_name) on table public.profiles to authenticated;
grant UPDATE (state) on table public.profiles to authenticated;
grant UPDATE (remind_email) on table public.profiles to authenticated;
grant UPDATE (morning_briefing) on table public.profiles to authenticated;
grant UPDATE (phone) on table public.profiles to authenticated;
grant UPDATE (sms_opt_in) on table public.profiles to authenticated;
grant UPDATE (address_line1) on table public.profiles to authenticated;
grant UPDATE (address_line2) on table public.profiles to authenticated;
grant UPDATE (address_city) on table public.profiles to authenticated;
grant UPDATE (address_state) on table public.profiles to authenticated;
grant UPDATE (address_zip) on table public.profiles to authenticated;
grant UPDATE (language) on table public.profiles to authenticated;
grant UPDATE (welcome_sent_at) on table public.profiles to authenticated;
grant INSERT (user_id) on table public.sends to authenticated;
grant INSERT (case_id) on table public.sends to authenticated;
grant INSERT (letter_id) on table public.sends to authenticated;
grant INSERT (method) on table public.sends to authenticated;
grant INSERT (to_name) on table public.sends to authenticated;
grant INSERT (to_address) on table public.sends to authenticated;
grant INSERT (fax_number) on table public.sends to authenticated;
grant UPDATE (stripe_session) on table public.sends to authenticated;
grant SELECT (id) on table public.support_tickets to authenticated;
grant SELECT (number) on table public.support_tickets to authenticated;
grant SELECT (user_id) on table public.support_tickets to authenticated;
grant SELECT (email) on table public.support_tickets to authenticated;
grant SELECT (name) on table public.support_tickets to authenticated;
grant SELECT (topic) on table public.support_tickets to authenticated;
grant SELECT (subject) on table public.support_tickets to authenticated;
grant SELECT (status) on table public.support_tickets to authenticated;
grant SELECT (platform) on table public.support_tickets to authenticated;
grant SELECT (page) on table public.support_tickets to authenticated;
grant SELECT (case_id) on table public.support_tickets to authenticated;
grant SELECT (user_unread) on table public.support_tickets to authenticated;
grant SELECT (created_at) on table public.support_tickets to authenticated;
grant SELECT (updated_at) on table public.support_tickets to authenticated;
grant SELECT (last_message_at) on table public.support_tickets to authenticated;
grant SELECT (id) on table public.wins to authenticated;
grant SELECT (id) on table public.wins to anon;
grant SELECT (case_id) on table public.wins to authenticated;
grant SELECT (category) on table public.wins to authenticated;
grant SELECT (category) on table public.wins to anon;
grant SELECT (amount) on table public.wins to authenticated;
grant SELECT (amount) on table public.wins to anon;
grant SELECT (created_at) on table public.wins to authenticated;
grant SELECT (created_at) on table public.wins to anon;
-- function access
revoke all on function admin_activation() from public, anon, authenticated;
revoke all on function admin_ai_costs() from public, anon, authenticated;
revoke all on function admin_audit_recent(integer) from public, anon, authenticated;
revoke all on function admin_campaign_save(jsonb) from public, anon, authenticated;
revoke all on function admin_db_stats() from public, anon, authenticated;
revoke all on function admin_import_spend(jsonb) from public, anon, authenticated;
revoke all on function admin_log(text,text,text,jsonb,jsonb,text,text) from public, anon, authenticated;
revoke all on function admin_marketing(integer) from public, anon, authenticated;
revoke all on function admin_overview() from public, anon, authenticated;
revoke all on function admin_team() from public, anon, authenticated;
revoke all on function admin_team_remove(uuid,text) from public, anon, authenticated;
revoke all on function admin_team_set(text,text,text) from public, anon, authenticated;
revoke all on function admin_whoami() from public, anon, authenticated;
revoke all on function billing_apply(text,uuid,text,text,text,timestamp with time zone) from public, anon, authenticated;
revoke all on function billing_apply_apple(text,uuid,text,text,timestamp with time zone) from public, anon, authenticated;
revoke all on function billing_apply_apple(text,uuid,text,text,timestamp with time zone,timestamp with time zone) from public, anon, authenticated;
revoke all on function billing_apply_google(text,uuid,text,text,timestamp with time zone,timestamp with time zone) from public, anon, authenticated;
revoke all on function case_folder_ok(text) from public, anon, authenticated;
revoke all on function case_pass_active(uuid) from public, anon, authenticated;
revoke all on function case_premium(uuid) from public, anon, authenticated;
revoke all on function claim_case_shares() from public, anon, authenticated;
revoke all on function claim_device_token(text,text) from public, anon, authenticated;
revoke all on function claim_referral(text) from public, anon, authenticated;
revoke all on function cron_daily_metrics(text) from public, anon, authenticated;
revoke all on function cron_mark_reminded(text,uuid[]) from public, anon, authenticated;
revoke all on function cron_push_prune(text,uuid,uuid[],text[]) from public, anon, authenticated;
revoke all on function cron_push_targets(text,uuid) from public, anon, authenticated;
revoke all on function cron_release_stuck_scans(text) from public, anon, authenticated;
revoke all on function cron_reminder_batch(text) from public, anon, authenticated;
revoke all on function cron_uptime_tick(text) from public, anon, authenticated;
revoke all on function delete_my_account() from public, anon, authenticated;
revoke all on function enforce_free_case_limit() from public, anon, authenticated;
revoke all on function grant_case_pass(text,uuid,uuid,text,text,integer,integer) from public, anon, authenticated;
revoke all on function guard_case_insert() from public, anon, authenticated;
revoke all on function guard_send() from public, anon, authenticated;
revoke all on function guard_share_insert() from public, anon, authenticated;
revoke all on function guard_win_insert() from public, anon, authenticated;
revoke all on function handle_new_user() from public, anon, authenticated;
revoke all on function is_case_helper(uuid) from public, anon, authenticated;
revoke all on function is_case_owner(uuid) from public, anon, authenticated;
revoke all on function owns_case(uuid) from public, anon, authenticated;
revoke all on function record_attribution(jsonb) from public, anon, authenticated;
revoke all on function referral_bank_month(text,uuid,integer) from public, anon, authenticated;
revoke all on function referral_reward(text,uuid) from public, anon, authenticated;
revoke all on function revoke_case_pass(text,text) from public, anon, authenticated;
revoke all on function save_apple_refresh_token(text,text) from public, anon, authenticated;
revoke all on function send_set_status(text,uuid,text,text,text) from public, anon, authenticated;
revoke all on function set_case_owner() from public, anon, authenticated;
revoke all on function set_health_consent(boolean) from public, anon, authenticated;
revoke all on function set_renewal_consent(text) from public, anon, authenticated;
revoke all on function set_sms_consent(boolean,boolean) from public, anon, authenticated;
revoke all on function stripe_event_done(text,text,text) from public, anon, authenticated;
revoke all on function stripe_event_seen(text,text) from public, anon, authenticated;
revoke all on function support_admin_list(text) from public, anon, authenticated;
revoke all on function support_admin_thread(uuid) from public, anon, authenticated;
revoke all on function support_create(text,text,text,text,text,uuid,text,text) from public, anon, authenticated;
revoke all on function support_guest_thread(text) from public, anon, authenticated;
revoke all on function support_inbound(text,text,text,text,text,text,text) from public, anon, authenticated;
revoke all on function support_mark_read(uuid) from public, anon, authenticated;
revoke all on function support_reply(uuid,text,text) from public, anon, authenticated;
revoke all on function support_set_status(uuid,text,text) from public, anon, authenticated;
revoke all on function take_apple_refresh_token() from public, anon, authenticated;
revoke all on function touch_last_seen() from public, anon, authenticated;
revoke all on function touch_updated_at() from public, anon, authenticated;
revoke all on function unlock_case_deadlines(uuid) from public, anon, authenticated;
revoke all on function uptime_status() from public, anon, authenticated;
revoke all on function private.admin_require_role(text[]) from public, anon, authenticated;
revoke all on function private.admin_role() from public, anon, authenticated;
revoke all on function private.audit_log_is_append_only() from public, anon, authenticated;
revoke all on function private.channel_for(jsonb) from public, anon, authenticated;
revoke all on function private.compute_daily_metrics(date,date) from public, anon, authenticated;
revoke all on function private.cron_ok(text) from public, anon, authenticated;
revoke all on function private.pe_on_case() from public, anon, authenticated;
revoke all on function private.pe_on_letter() from public, anon, authenticated;
revoke all on function private.pe_on_profile() from public, anon, authenticated;
revoke all on function private.support_inbound_guard() from public, anon, authenticated;
revoke all on function private.support_is_staff() from public, anon, authenticated;
revoke all on function private.uptime_tick() from public, anon, authenticated;
grant execute on function admin_activation() to service_role;
grant execute on function admin_ai_costs() to authenticated;
grant execute on function admin_ai_costs() to service_role;
grant execute on function admin_audit_recent(integer) to authenticated;
grant execute on function admin_audit_recent(integer) to service_role;
grant execute on function admin_campaign_save(jsonb) to authenticated;
grant execute on function admin_campaign_save(jsonb) to service_role;
grant execute on function admin_db_stats() to service_role;
grant execute on function admin_import_spend(jsonb) to authenticated;
grant execute on function admin_import_spend(jsonb) to service_role;
grant execute on function admin_log(text,text,text,jsonb,jsonb,text,text) to authenticated;
grant execute on function admin_log(text,text,text,jsonb,jsonb,text,text) to service_role;
grant execute on function admin_marketing(integer) to authenticated;
grant execute on function admin_marketing(integer) to service_role;
grant execute on function admin_overview() to authenticated;
grant execute on function admin_overview() to service_role;
grant execute on function admin_team() to authenticated;
grant execute on function admin_team() to service_role;
grant execute on function admin_team_remove(uuid,text) to authenticated;
grant execute on function admin_team_remove(uuid,text) to service_role;
grant execute on function admin_team_set(text,text,text) to authenticated;
grant execute on function admin_team_set(text,text,text) to service_role;
grant execute on function admin_whoami() to authenticated;
grant execute on function admin_whoami() to service_role;
grant execute on function billing_apply(text,uuid,text,text,text,timestamp with time zone) to anon;
grant execute on function billing_apply(text,uuid,text,text,text,timestamp with time zone) to authenticated;
grant execute on function billing_apply(text,uuid,text,text,text,timestamp with time zone) to service_role;
grant execute on function billing_apply_apple(text,uuid,text,text,timestamp with time zone) to service_role;
grant execute on function billing_apply_apple(text,uuid,text,text,timestamp with time zone,timestamp with time zone) to anon;
grant execute on function billing_apply_apple(text,uuid,text,text,timestamp with time zone,timestamp with time zone) to authenticated;
grant execute on function billing_apply_apple(text,uuid,text,text,timestamp with time zone,timestamp with time zone) to service_role;
grant execute on function billing_apply_google(text,uuid,text,text,timestamp with time zone,timestamp with time zone) to anon;
grant execute on function billing_apply_google(text,uuid,text,text,timestamp with time zone,timestamp with time zone) to authenticated;
grant execute on function billing_apply_google(text,uuid,text,text,timestamp with time zone,timestamp with time zone) to service_role;
grant execute on function case_folder_ok(text) to public;
grant execute on function case_folder_ok(text) to anon;
grant execute on function case_folder_ok(text) to authenticated;
grant execute on function case_folder_ok(text) to service_role;
grant execute on function case_pass_active(uuid) to service_role;
grant execute on function case_premium(uuid) to authenticated;
grant execute on function case_premium(uuid) to service_role;
grant execute on function claim_case_shares() to authenticated;
grant execute on function claim_case_shares() to service_role;
grant execute on function claim_device_token(text,text) to authenticated;
grant execute on function claim_device_token(text,text) to service_role;
grant execute on function claim_referral(text) to authenticated;
grant execute on function claim_referral(text) to service_role;
grant execute on function cron_daily_metrics(text) to service_role;
grant execute on function cron_daily_metrics(text) to anon;
grant execute on function cron_mark_reminded(text,uuid[]) to service_role;
grant execute on function cron_mark_reminded(text,uuid[]) to anon;
grant execute on function cron_push_prune(text,uuid,uuid[],text[]) to service_role;
grant execute on function cron_push_prune(text,uuid,uuid[],text[]) to anon;
grant execute on function cron_push_targets(text,uuid) to service_role;
grant execute on function cron_push_targets(text,uuid) to anon;
grant execute on function cron_release_stuck_scans(text) to service_role;
grant execute on function cron_release_stuck_scans(text) to anon;
grant execute on function cron_reminder_batch(text) to service_role;
grant execute on function cron_reminder_batch(text) to anon;
grant execute on function cron_uptime_tick(text) to service_role;
grant execute on function cron_uptime_tick(text) to anon;
grant execute on function delete_my_account() to authenticated;
grant execute on function delete_my_account() to service_role;
grant execute on function enforce_free_case_limit() to service_role;
grant execute on function grant_case_pass(text,uuid,uuid,text,text,integer,integer) to anon;
grant execute on function grant_case_pass(text,uuid,uuid,text,text,integer,integer) to authenticated;
grant execute on function grant_case_pass(text,uuid,uuid,text,text,integer,integer) to service_role;
grant execute on function guard_case_insert() to service_role;
grant execute on function guard_send() to service_role;
grant execute on function guard_share_insert() to service_role;
grant execute on function guard_win_insert() to service_role;
grant execute on function handle_new_user() to service_role;
grant execute on function is_case_helper(uuid) to authenticated;
grant execute on function is_case_helper(uuid) to service_role;
grant execute on function is_case_owner(uuid) to authenticated;
grant execute on function is_case_owner(uuid) to service_role;
grant execute on function owns_case(uuid) to authenticated;
grant execute on function owns_case(uuid) to service_role;
grant execute on function record_attribution(jsonb) to authenticated;
grant execute on function record_attribution(jsonb) to service_role;
grant execute on function referral_bank_month(text,uuid,integer) to anon;
grant execute on function referral_bank_month(text,uuid,integer) to service_role;
grant execute on function referral_reward(text,uuid) to anon;
grant execute on function referral_reward(text,uuid) to service_role;
grant execute on function revoke_case_pass(text,text) to anon;
grant execute on function revoke_case_pass(text,text) to authenticated;
grant execute on function revoke_case_pass(text,text) to service_role;
grant execute on function save_apple_refresh_token(text,text) to authenticated;
grant execute on function save_apple_refresh_token(text,text) to service_role;
grant execute on function send_set_status(text,uuid,text,text,text) to anon;
grant execute on function send_set_status(text,uuid,text,text,text) to authenticated;
grant execute on function send_set_status(text,uuid,text,text,text) to service_role;
grant execute on function set_case_owner() to service_role;
grant execute on function set_health_consent(boolean) to authenticated;
grant execute on function set_health_consent(boolean) to service_role;
grant execute on function set_renewal_consent(text) to authenticated;
grant execute on function set_renewal_consent(text) to service_role;
grant execute on function set_sms_consent(boolean,boolean) to authenticated;
grant execute on function set_sms_consent(boolean,boolean) to service_role;
grant execute on function stripe_event_done(text,text,text) to anon;
grant execute on function stripe_event_done(text,text,text) to authenticated;
grant execute on function stripe_event_done(text,text,text) to service_role;
grant execute on function stripe_event_seen(text,text) to anon;
grant execute on function stripe_event_seen(text,text) to authenticated;
grant execute on function stripe_event_seen(text,text) to service_role;
grant execute on function support_admin_list(text) to authenticated;
grant execute on function support_admin_list(text) to service_role;
grant execute on function support_admin_thread(uuid) to authenticated;
grant execute on function support_admin_thread(uuid) to service_role;
grant execute on function support_create(text,text,text,text,text,uuid,text,text) to anon;
grant execute on function support_create(text,text,text,text,text,uuid,text,text) to authenticated;
grant execute on function support_create(text,text,text,text,text,uuid,text,text) to service_role;
grant execute on function support_guest_thread(text) to anon;
grant execute on function support_guest_thread(text) to authenticated;
grant execute on function support_guest_thread(text) to service_role;
grant execute on function support_inbound(text,text,text,text,text,text,text) to anon;
grant execute on function support_inbound(text,text,text,text,text,text,text) to authenticated;
grant execute on function support_inbound(text,text,text,text,text,text,text) to service_role;
grant execute on function support_mark_read(uuid) to authenticated;
grant execute on function support_mark_read(uuid) to service_role;
grant execute on function support_reply(uuid,text,text) to anon;
grant execute on function support_reply(uuid,text,text) to authenticated;
grant execute on function support_reply(uuid,text,text) to service_role;
grant execute on function support_set_status(uuid,text,text) to anon;
grant execute on function support_set_status(uuid,text,text) to authenticated;
grant execute on function support_set_status(uuid,text,text) to service_role;
grant execute on function take_apple_refresh_token() to authenticated;
grant execute on function take_apple_refresh_token() to service_role;
grant execute on function touch_last_seen() to authenticated;
grant execute on function touch_last_seen() to service_role;
grant execute on function touch_updated_at() to service_role;
grant execute on function unlock_case_deadlines(uuid) to authenticated;
grant execute on function unlock_case_deadlines(uuid) to service_role;
grant execute on function uptime_status() to anon;
grant execute on function uptime_status() to authenticated;
grant execute on function uptime_status() to service_role;
grant execute on function private.admin_require_role(text[]) to public;
grant execute on function private.admin_role() to public;
grant execute on function private.audit_log_is_append_only() to public;
grant execute on function private.channel_for(jsonb) to public;
grant execute on function private.compute_daily_metrics(date,date) to public;
grant execute on function private.pe_on_case() to public;
grant execute on function private.pe_on_letter() to public;
grant execute on function private.pe_on_profile() to public;
grant execute on function private.support_inbound_guard() to public;
-- storage
insert into storage.buckets (id, name, public) values ('case-files', 'case-files', false) on conflict (id) do nothing;
alter default privileges for role postgres in schema public revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon;
