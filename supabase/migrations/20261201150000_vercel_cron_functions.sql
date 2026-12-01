-- Applied 2026-12-01 as vercel_cron_functions.
-- Scheduled jobs move from pg_cron to Vercel Cron (app project). Each route checks CRON_SECRET, then calls one of these.
-- They are callable through the API only with the same secret (its SHA-256 is in private.config), like the billing functions.
insert into private.config (key, value) values ('cron_secret_sha256', '<sha256 of CRON_SECRET>')
on conflict (key) do update set value = excluded.value;

create or replace function private.cron_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex') from private.config where key = 'cron_secret_sha256'), false);
$$;
revoke all on function private.cron_ok(text) from public, anon, authenticated;

-- Everyone who has a reminder due today, with what the route needs to email, text or notify them.
create or replace function public.cron_reminder_batch(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
end $$;

create or replace function public.cron_mark_reminded(p_secret text, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.deadlines set last_reminded_on = current_date where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.cron_push_targets(p_secret text, p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'subs', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)) from public.push_subscriptions s where s.user_id = p_user), '[]'::jsonb),
    'tokens', coalesce((select jsonb_agg(jsonb_build_object('token', t.token, 'platform', t.platform)) from public.device_tokens t where t.user_id = p_user), '[]'::jsonb));
end $$;

create or replace function public.cron_push_prune(p_secret text, p_user uuid, p_sub_ids uuid[], p_tokens text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.push_subscriptions where user_id = p_user and id = any(coalesce(p_sub_ids, '{}'));
  delete from public.device_tokens where user_id = p_user and token = any(coalesce(p_tokens, '{}'));
end $$;

create or replace function public.cron_release_stuck_scans(p_secret text) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.cases set status = 'your_move',
    summary = coalesce(summary, 'We saved your document but couldn''t finish reading it. Open the case to add the details, or scan it again.')
  where status = 'analyzing' and coalesce(updated_at, created_at) < now() - interval '15 minutes';
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.cron_daily_metrics(p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.compute_daily_metrics(current_date - 3, current_date);
end $$;

create or replace function public.cron_uptime_tick(p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.uptime_tick();
end $$;

revoke all on function public.cron_reminder_batch(text), public.cron_mark_reminded(text, uuid[]), public.cron_push_targets(text, uuid),
  public.cron_push_prune(text, uuid, uuid[], text[]), public.cron_release_stuck_scans(text), public.cron_daily_metrics(text), public.cron_uptime_tick(text)
  from public, authenticated;
grant execute on function public.cron_reminder_batch(text), public.cron_mark_reminded(text, uuid[]), public.cron_push_targets(text, uuid),
  public.cron_push_prune(text, uuid, uuid[], text[]), public.cron_release_stuck_scans(text), public.cron_daily_metrics(text), public.cron_uptime_tick(text)
  to anon;
