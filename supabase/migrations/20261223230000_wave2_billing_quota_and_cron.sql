-- Wave 2:
-- 1. Retire redundant outbound daily-reminders pg_cron job (Vercel Cron runs /api/cron/daily-reminders at 30 18 * * *).
-- 2. Store subscriber plan_interval ('month' | 'year') on public.profiles, accept p_interval in billing_apply*,
--    and compute MRR in private.compute_daily_metrics directly from plan_interval (falling back to period length only when null).
-- 3. Add atomic public.consume_ai_quota(p_kind, p_limit) RPC to prevent concurrent requests from bypassing hourly AI caps.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'daily-reminders') THEN
    PERFORM cron.unschedule('daily-reminders');
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan_interval text
  CHECK (plan_interval IS NULL OR plan_interval IN ('month', 'year'));

DROP FUNCTION IF EXISTS public.billing_apply(text, uuid, text, text, text, timestamptz);
CREATE OR REPLACE FUNCTION public.billing_apply(
  p_secret text,
  p_user uuid,
  p_customer text,
  p_subscription text,
  p_status text,
  p_period_end timestamptz,
  p_interval text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_ok boolean;
  v_plan text;
  v_active boolean;
  v_interval text;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  v_active := p_status in ('active','trialing','past_due');
  v_plan := case when v_active then 'premium' else 'free' end;
  v_interval := case when p_interval in ('month', 'year') then p_interval else null end;
  if p_user is not null then
    update public.profiles set
      stripe_customer_id = coalesce(p_customer, stripe_customer_id),
      stripe_subscription_id = p_subscription,
      plan_status = p_status,
      plan = v_plan,
      plan_interval = case when v_active then coalesce(v_interval, plan_interval) else null end,
      current_period_end = p_period_end,
      billing_source = 'stripe'
    where id = p_user and (v_active or coalesce(billing_source, 'stripe') = 'stripe');
  else
    update public.profiles set
      stripe_subscription_id = p_subscription,
      plan_status = p_status,
      plan = v_plan,
      plan_interval = case when v_active then coalesce(v_interval, plan_interval) else null end,
      current_period_end = p_period_end,
      billing_source = 'stripe'
    where stripe_customer_id = p_customer and (v_active or coalesce(billing_source, 'stripe') = 'stripe');
  end if;
  return found;
end;
$function$;
GRANT EXECUTE ON FUNCTION public.billing_apply(text, uuid, text, text, text, timestamptz, text) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.billing_apply_apple(text, uuid, text, text, timestamptz, timestamptz);
CREATE OR REPLACE FUNCTION public.billing_apply_apple(
  p_secret text,
  p_user uuid,
  p_original_tx text,
  p_status text,
  p_period_end timestamptz,
  p_signed_at timestamptz,
  p_interval text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_ok boolean;
  v_active boolean;
  v_id uuid;
  v_last timestamptz;
  v_interval text;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  v_active := p_status in ('active','trialing','past_due');
  v_interval := case when p_interval in ('month', 'year') then p_interval else null end;
  select id, apple_signed_at into v_id, v_last from public.profiles where apple_original_transaction_id = p_original_tx;
  if v_id is null then
    if p_user is null then return null; end if;
    v_id := p_user;
    select apple_signed_at into v_last from public.profiles where id = v_id;
  end if;
  if p_signed_at is not null and v_last is not null and p_signed_at < v_last then return v_id; end if;
  update public.profiles set
    apple_original_transaction_id = p_original_tx,
    plan_status = p_status,
    plan = case when v_active then 'premium' else 'free' end,
    plan_interval = case when v_active then coalesce(v_interval, plan_interval) else null end,
    current_period_end = p_period_end,
    billing_source = 'apple',
    apple_signed_at = coalesce(p_signed_at, apple_signed_at)
  where id = v_id
    and (v_active or coalesce(billing_source, 'apple') = 'apple' or plan_status not in ('active','trialing','past_due'));
  if not found then
    update public.profiles set apple_original_transaction_id = p_original_tx where id = v_id and apple_original_transaction_id is null;
  end if;
  return v_id;
end;
$function$;
GRANT EXECUTE ON FUNCTION public.billing_apply_apple(text, uuid, text, text, timestamptz, timestamptz, text) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.billing_apply_google(text, uuid, text, text, timestamptz, timestamptz);
CREATE OR REPLACE FUNCTION public.billing_apply_google(
  p_secret text,
  p_user uuid,
  p_token text,
  p_status text,
  p_period_end timestamptz,
  p_signed_at timestamptz,
  p_interval text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_ok boolean;
  v_active boolean;
  v_last timestamptz;
  v_interval text;
begin
  select value = encode(extensions.digest(p_secret, 'sha256'), 'hex') into v_ok from private.config where key = 'billing_secret_sha256';
  if not coalesce(v_ok, false) then raise exception 'not allowed'; end if;
  if p_user is null then return null; end if;
  v_active := p_status in ('active','trialing','past_due');
  v_interval := case when p_interval in ('month', 'year') then p_interval else null end;
  select google_signed_at into v_last from public.profiles where id = p_user;
  if p_signed_at is not null and v_last is not null and p_signed_at < v_last then return p_user; end if;
  update public.profiles set
    google_purchase_token = p_token,
    plan_status = p_status,
    plan = case when v_active then 'premium' else 'free' end,
    plan_interval = case when v_active then coalesce(v_interval, plan_interval) else null end,
    current_period_end = p_period_end,
    billing_source = 'google',
    google_signed_at = coalesce(p_signed_at, google_signed_at)
  where id = p_user
    and (v_active or coalesce(billing_source, 'google') = 'google' or plan_status not in ('active','trialing','past_due'));
  if not found then update public.profiles set google_purchase_token = p_token where id = p_user; end if;
  return p_user;
end;
$function$;
GRANT EXECUTE ON FUNCTION public.billing_apply_google(text, uuid, text, text, timestamptz, timestamptz, text) TO anon, authenticated, service_role;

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
        when p.plan_interval = 'year' or (p.plan_interval is null and p.current_period_end > now() + interval '40 days')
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
    mrr_cents = excluded.mrr_cents,
    paying_customers = excluded.paying_customers,
    new_signups = excluded.new_signups,
    active_users = excluded.active_users,
    trials_started = excluded.trials_started,
    spend_cents = excluded.spend_cents,
    tickets_open = excluded.tickets_open,
    computed_at = now();
  get diagnostics n = row_count;
  return n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_kind text, p_limit integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if p_kind not in ('analyze', 'letter', 'reply') or p_limit is null or p_limit <= 0 then
    raise exception 'invalid quota arguments';
  end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text || ':' || p_kind));
  select count(*) into v_count
  from public.ai_usage
  where user_id = v_uid
    and kind = p_kind
    and created_at >= now() - interval '1 hour';
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.ai_usage (user_id, kind) values (v_uid, p_kind);
  return true;
end;
$function$;
REVOKE ALL ON FUNCTION public.consume_ai_quota(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(text, integer) TO authenticated;
