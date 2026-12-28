-- Corrections for admin operations that failed against the live schema.
-- Does not turn admin 2FA back on.

alter table public.sends add column if not exists refunded_at timestamptz;

create or replace function public.admin_open_case_ticket(p_case uuid, p_subject text, p_body text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_user uuid;
  v_email text;
  v_name text;
  v_ticket uuid;
  v_number bigint;
  v_message uuid;
  v_subject text := left(trim(coalesce(p_subject, '')), 160);
  v_body text := left(trim(coalesce(p_body, '')), 5000);
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  if length(v_subject) < 3 or length(v_body) < 3 then raise exception 'subject and message required'; end if;
  select c.user_id, u.email, p.full_name into v_user, v_email, v_name
  from public.cases c
  join auth.users u on u.id = c.user_id
  join public.profiles p on p.id = c.user_id
  where c.id = p_case;
  if v_user is null then raise exception 'case not found'; end if;
  insert into public.support_tickets (user_id, email, name, subject, topic, platform, status, case_id, user_unread, last_message_at)
  values (v_user, v_email, v_name, v_subject, 'other', 'web', 'waiting', p_case, true, now())
  returning id, number into v_ticket, v_number;
  insert into public.support_messages (ticket_id, from_staff, author_id, body)
  values (v_ticket, true, auth.uid(), v_body)
  returning id into v_message;
  perform public.admin_log('support.opened_from_case', 'case', p_case::text, null, jsonb_build_object('ticket', v_ticket, 'message', v_message), v_subject, null);
  return jsonb_build_object('id', v_ticket, 'number', v_number, 'message_id', v_message, 'email', v_email, 'name', v_name, 'subject', v_subject);
end;
$$;

create or replace function public.admin_ai_costs()
returns table(kind text, calls bigint, avg_in numeric, avg_out numeric, model text)
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin']);
  return query
    select a.kind, count(*), round(avg(a.input_tokens)), round(avg(a.output_tokens)), max(a.model)
    from public.ai_calls a
    where a.created_at > now() - interval '30 days'
    group by a.kind
    order by a.kind;
end;
$$;

create or replace function public.case_premium(p_case uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
select exists (
  select 1 from public.cases c join public.profiles p on p.id = c.user_id
  where c.id = p_case
    and (c.user_id = (select auth.uid()) or exists (select 1 from public.case_shares s where s.case_id = c.id and s.helper_id = (select auth.uid())))
    and ((p.plan = 'premium' and p.plan_status in ('active','trialing','past_due') and (coalesce(p.billing_source, '') in ('stripe','apple','google') or p.current_period_end is null or p.current_period_end > now())) or public.case_pass_active(c.id)));
$$;

create or replace function public.enforce_free_case_limit()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  n integer;
  premium boolean;
begin
  if new.is_demo then
    return new;
  end if;
  select (p.plan = 'premium' and p.plan_status in ('active','trialing','past_due') and (coalesce(p.billing_source, '') in ('stripe','apple','google') or p.current_period_end is null or p.current_period_end > now()))
    into premium
  from public.profiles p
  where p.id = new.user_id;
  if coalesce(premium, false) then
    return new;
  end if;
  select count(*)::int into n
  from public.cases
  where user_id = new.user_id
    and is_demo = false
    and created_at >= date_trunc('month', now());
  if n >= 1 then
    raise exception 'free_limit: Free includes 1 scan a month' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function public.admin_comp_premium(p_user uuid, p_days integer, p_reason text, p_end boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_before jsonb;
  v_end timestamptz;
  v_source text;
  v_status text;
  v_plan text;
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  select jsonb_build_object('plan', plan, 'plan_status', plan_status, 'billing_source', billing_source, 'current_period_end', current_period_end),
         billing_source, plan_status, plan
    into v_before, v_source, v_status, v_plan
  from public.profiles where id = p_user;
  if v_before is null then raise exception 'user not found'; end if;
  if coalesce(v_source, '') in ('stripe', 'apple', 'google') and coalesce(v_status, '') in ('active', 'trialing', 'past_due') then
    raise exception 'This account has a paid subscription. Complimentary access cannot change it.';
  end if;
  if p_end then
    if v_plan is distinct from 'premium' or coalesce(v_source, '') in ('stripe', 'apple', 'google') then
      raise exception 'Only complimentary Premium can be ended here.';
    end if;
    update public.profiles
      set plan = 'free', plan_status = 'canceled', plan_interval = null, billing_source = null, current_period_end = now()
      where id = p_user;
    perform public.admin_log('billing_comp_end', 'user', p_user::text, v_before, jsonb_build_object('plan', 'free'), v_reason, null);
    return jsonb_build_object('ok', true);
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then raise exception 'days must be between 1 and 365'; end if;
  select greatest(coalesce(current_period_end, now()), now()) + make_interval(days => p_days) into v_end from public.profiles where id = p_user;
  update public.profiles
    set plan = 'premium', plan_status = 'active', billing_source = null, current_period_end = v_end
    where id = p_user;
  perform public.admin_log('billing_comp', 'user', p_user::text, v_before, jsonb_build_object('current_period_end', v_end, 'billing_source', null), v_reason, null);
  return jsonb_build_object('ok', true, 'current_period_end', v_end);
end;
$$;
revoke all on function public.admin_comp_premium(uuid, integer, text, boolean) from public, anon;
grant execute on function public.admin_comp_premium(uuid, integer, text, boolean) to authenticated;

create or replace function public.admin_store_stripe_period(p_user uuid, p_period_end timestamptz, p_status text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason required'; end if;
  update public.profiles
    set current_period_end = p_period_end,
        plan_status = coalesce(nullif(p_status, ''), plan_status),
        plan = 'premium'
    where id = p_user;
  perform public.admin_log('billing_extend_stripe', 'user', p_user::text, null, jsonb_build_object('current_period_end', p_period_end, 'plan_status', p_status), trim(p_reason), null);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_store_stripe_period(uuid, timestamptz, text, text) from public, anon;
grant execute on function public.admin_store_stripe_period(uuid, timestamptz, text, text) to authenticated;

create or replace function public.expire_complimentary_premium()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare n integer;
begin
  update public.profiles
    set plan = 'free', plan_status = 'canceled', plan_interval = null
    where plan = 'premium'
      and coalesce(billing_source, '') not in ('stripe', 'apple', 'google')
      and current_period_end is not null
      and current_period_end <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.expire_complimentary_premium() from public, anon, authenticated;
grant execute on function public.expire_complimentary_premium() to service_role;

create or replace function public.admin_job_runs()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_cron jsonb := '[]'::jsonb;
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  begin
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', j.jobname,
      'schedule', j.schedule,
      'active', j.active,
      'last_status', d.status,
      'last_start', d.start_time,
      'last_end', d.end_time,
      'last_message', left(d.return_message, 180)
    ) order by j.jobname), '[]'::jsonb)
    into v_cron
    from cron.job j
    left join lateral (
      select status, start_time, end_time, return_message
      from cron.job_run_details r
      where r.jobid = j.jobid
      order by r.start_time desc
      limit 1
    ) d on true;
  exception when undefined_table or invalid_schema_name or insufficient_privilege then
    v_cron := '[]'::jsonb;
  end;
  return jsonb_build_object(
    'runs', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.started_at desc)
      from (
        select distinct on (job) job, source, started_at, finished_at, ok, detail, error
        from public.job_runs
        order by job, started_at desc
      ) r
    ), '[]'::jsonb),
    'pg_cron', v_cron
  );
end;
$$;

create or replace function public.admin_health()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  return jsonb_build_object(
    'ai_failures', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.n desc)
      from (
        select area, left(private.plain_error(message), 180) as message, count(*)::int as n, max(created_at) as last_at
        from public.app_errors
        where area in ('analyze', 'reply', 'letter') and created_at > now() - interval '7 days'
        group by area, left(private.plain_error(message), 180)
        order by count(*) desc
        limit 20
      ) g
    ), '[]'::jsonb),
    'other_errors', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.n desc)
      from (
        select area, left(private.plain_error(message), 180) as message, count(*)::int as n, max(created_at) as last_at
        from public.app_errors
        where area not in ('analyze', 'reply', 'letter') and created_at > now() - interval '7 days'
        group by area, left(private.plain_error(message), 180)
        order by count(*) desc
        limit 20
      ) g
    ), '[]'::jsonb),
    'stuck', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.updated_at)
      from (
        select id, category, updated_at from public.cases
        where status = 'analyzing' and updated_at < now() - interval '15 minutes'
        order by updated_at limit 25
      ) s
    ), '[]'::jsonb),
    'errors_24h', (select count(*)::int from public.app_errors where created_at > now() - interval '24 hours'),
    'errors_7d', (select count(*)::int from public.app_errors where created_at > now() - interval '7 days'),
    'ai_24h', (select count(*)::int from public.ai_usage where created_at > now() - interval '24 hours')
  );
end;
$$;

create or replace function private.plain_error(p_message text)
returns text
language plpgsql
immutable
set search_path to ''
as $$
declare
  v text := coalesce(p_message, '');
  v_json text;
begin
  if v ~ '\{' then
    v_json := substring(v from '\{.*\}');
    begin
      if (v_json::jsonb -> 'error' ->> 'message') is not null then
        return v_json::jsonb -> 'error' ->> 'message';
      end if;
      if (v_json::jsonb ->> 'message') is not null then
        return v_json::jsonb ->> 'message';
      end if;
    exception when others then
      null;
    end;
  end if;
  return v;
end;
$$;

-- Case detail uses the same cleaned AI message.
create or replace function public.admin_case_detail(p_case uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  if p_case is null then raise exception 'case required'; end if;
  perform public.admin_log('case_view', 'case', p_case::text, null, null, 'Opened case record', null);
  return jsonb_build_object(
    'case', (
      select to_jsonb(r) from (
        select c.id, c.user_id, u.email, p.full_name, c.category, c.status, c.title, c.counterparty, c.user_state,
          c.amount_at_stake, c.outcome_amount, c.summary, c.red_flag, c.red_flag_reason, c.created_at, c.updated_at,
          c.closed_at, (c.status = 'analyzing' and c.updated_at < now() - interval '15 minutes') as stuck
        from public.cases c
        join public.profiles p on p.id = c.user_id
        join auth.users u on u.id = c.user_id
        where c.id = p_case
      ) r
    ),
    'deadlines', coalesce((select jsonb_agg(to_jsonb(d) order by d.due_date) from (select id, title, due_date, owner, done, rule_note from public.deadlines where case_id = p_case) d), '[]'::jsonb),
    'letters', coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at desc) from (select id, kind, recipient, subject, status, sent_at, sent_method, created_at from public.letters where case_id = p_case) l), '[]'::jsonb),
    'sends', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc) from (select id, letter_id, method, status, price_cents, error, refunded_at, created_at, updated_at from public.sends where case_id = p_case) s), '[]'::jsonb),
    'documents', coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc) from (select id, kind, label, file_name, mime_type, created_at from public.documents where case_id = p_case) d), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (select id, body, created_at from public.admin_notes where case_id = p_case) n), '[]'::jsonb),
    'ai_failure', (
      select to_jsonb(e) from (
        select area, left(private.plain_error(message), 240) as message, created_at
        from public.app_errors
        where path like '%/app/cases/' || p_case::text || '%'
        order by created_at desc
        limit 1
      ) e
    )
  );
end;
$$;

create or replace function public.admin_list_sends(
  p_search text default '',
  p_status text default 'all',
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_q text := lower(trim(coalesce(p_search, '')));
  v_status text := lower(trim(coalesce(p_status, 'all')));
  v_lim integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_off integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  select count(*)::int into v_total
  from public.sends s
  join auth.users u on u.id = s.user_id
  where (v_status = 'all' or (v_status = 'refunded' and s.refunded_at is not null) or (v_status <> 'refunded' and s.status = v_status and s.refunded_at is null))
    and (v_q = '' or s.id::text like v_q || '%' or lower(coalesce(u.email, '')) like '%' || v_q || '%' or lower(coalesce(s.to_name, '')) like '%' || v_q || '%');
  return jsonb_build_object(
    'total', v_total,
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select s.id, s.case_id, s.letter_id, s.user_id, u.email, s.method, s.status, s.price_cents, s.to_name, s.error, s.refunded_at, s.created_at, s.updated_at
        from public.sends s
        join auth.users u on u.id = s.user_id
        where (v_status = 'all' or (v_status = 'refunded' and s.refunded_at is not null) or (v_status <> 'refunded' and s.status = v_status and s.refunded_at is null))
          and (v_q = '' or s.id::text like v_q || '%' or lower(coalesce(u.email, '')) like '%' || v_q || '%' or lower(coalesce(s.to_name, '')) like '%' || v_q || '%')
        order by s.created_at desc
        limit v_lim offset v_off
      ) r
    ), '[]'::jsonb)
  );
end;
$$;
