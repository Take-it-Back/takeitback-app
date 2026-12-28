-- Follow-up for the admin portal: job runs, safer admin functions, and customer announcements.
-- Does not turn admin 2FA back on.

create table if not exists public.job_runs (
  id bigint generated always as identity primary key,
  job text not null,
  source text not null default 'cron',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  detail jsonb,
  error text
);
alter table public.job_runs enable row level security;
revoke all on table public.job_runs from public, anon, authenticated;
create index if not exists job_runs_job_started_idx on public.job_runs (job, started_at desc);

create table if not exists public.support_reply_mail (
  message_id uuid primary key,
  ticket_id uuid not null,
  sent_at timestamptz not null default now(),
  provider_id text
);
alter table public.support_reply_mail enable row level security;
revoke all on table public.support_reply_mail from public, anon, authenticated;

create or replace function public.job_run_write(
  p_job text,
  p_source text,
  p_ok boolean,
  p_detail jsonb default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  insert into public.job_runs (job, source, finished_at, ok, detail, error)
  values (left(coalesce(p_job, ''), 80), left(coalesce(p_source, 'cron'), 20), now(), p_ok, p_detail, left(p_error, 300));
  delete from public.job_runs where started_at < now() - interval '30 days';
end;
$$;
revoke all on function public.job_run_write(text, text, boolean, jsonb, text) from public, anon, authenticated;
grant execute on function public.job_run_write(text, text, boolean, jsonb, text) to service_role;

create or replace function public.admin_job_runs()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  return jsonb_build_object(
    'runs', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.started_at desc)
      from (
        select distinct on (job) job, source, started_at, finished_at, ok, detail, error
        from public.job_runs
        order by job, started_at desc
      ) r
    ), '[]'::jsonb),
    'pg_cron', coalesce((
      select jsonb_agg(jsonb_build_object('name', j.jobname, 'schedule', j.schedule, 'active', j.active) order by j.jobname)
      from cron.job j
    ), '[]'::jsonb)
  );
exception when undefined_table or invalid_schema_name then
  return jsonb_build_object('runs', '[]'::jsonb, 'pg_cron', '[]'::jsonb);
end;
$$;
revoke all on function public.admin_job_runs() from public, anon;
grant execute on function public.admin_job_runs() to authenticated;

create or replace function public.active_announcements()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'level', a.level) order by a.updated_at desc)
    from public.sal_hub_announcements a
    where a.active
  ), '[]'::jsonb);
$$;
revoke all on function public.active_announcements() from public, anon;
grant execute on function public.active_announcements() to authenticated;

create or replace function public.admin_review_notes(p_action text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  if p_action not in ('rules_review_note', 'compliance_note') then
    raise exception 'unknown note kind';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(n) order by n.at desc)
    from (
      select at, admin_email, reason
      from public.admin_audit_log
      where action = p_action
      order by at desc
      limit 20
    ) n
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_review_notes(text) from public, anon;
grant execute on function public.admin_review_notes(text) to authenticated;

create or replace function public.admin_latest_staff_message(p_ticket uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  return (
    select jsonb_build_object('id', m.id, 'ticket_id', m.ticket_id, 'body', m.body, 'created_at', m.created_at)
    from public.support_messages m
    where m.ticket_id = p_ticket and m.from_staff
    order by m.created_at desc
    limit 1
  );
end;
$$;
revoke all on function public.admin_latest_staff_message(uuid) from public, anon;
grant execute on function public.admin_latest_staff_message(uuid) to authenticated;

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
  v_number integer;
  v_subject text := trim(coalesce(p_subject, ''));
  v_body text := trim(coalesce(p_body, ''));
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  if length(v_subject) < 3 or length(v_body) < 3 then raise exception 'subject and message required'; end if;
  select c.user_id, u.email, p.full_name into v_user, v_email, v_name
  from public.cases c
  join auth.users u on u.id = c.user_id
  join public.profiles p on p.id = c.user_id
  where c.id = p_case;
  if v_user is null then raise exception 'case not found'; end if;
  insert into public.support_tickets (number, user_id, email, name, subject, topic, platform, status, case_id, user_unread)
  values ((select coalesce(max(number), 1000) + 1 from public.support_tickets), v_user, v_email, v_name, left(v_subject, 200), 'other', 'web', 'waiting', p_case, true)
  returning id, number into v_ticket, v_number;
  insert into public.support_messages (ticket_id, from_staff, author_id, body)
  values (v_ticket, true, auth.uid(), left(v_body, 10000));
  perform public.admin_log('support.opened_from_case', 'case', p_case::text, null, jsonb_build_object('ticket', v_ticket), v_subject, null);
  return jsonb_build_object('id', v_ticket, 'number', v_number, 'email', v_email, 'name', v_name, 'subject', v_subject);
end;
$$;
revoke all on function public.admin_open_case_ticket(uuid, text, text) from public, anon;
grant execute on function public.admin_open_case_ticket(uuid, text, text) to authenticated;

-- Suspension columns stay writable only through the admin function.
create or replace function private.guard_suspended_columns()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if (new.suspended_at is distinct from old.suspended_at or new.suspended_reason is distinct from old.suspended_reason)
     and current_setting('tib.allow_suspend', true) is distinct from '1' then
    raise exception 'account pause can only be changed by an admin';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_suspended on public.profiles;
create trigger profiles_guard_suspended
  before update on public.profiles
  for each row execute function private.guard_suspended_columns();

create or replace function private.refuse_suspended_write()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if exists (
    select 1 from public.profiles p
    where p.id = new.user_id and p.suspended_at is not null and not coalesce(p.is_admin, false)
  ) then
    raise exception 'This account is paused.';
  end if;
  return new;
end;
$$;
drop trigger if exists cases_refuse_suspended on public.cases;
create trigger cases_refuse_suspended before insert on public.cases
  for each row execute function private.refuse_suspended_write();
drop trigger if exists letters_refuse_suspended on public.letters;
create trigger letters_refuse_suspended before insert on public.letters
  for each row execute function private.refuse_suspended_write();
drop trigger if exists sends_refuse_suspended on public.sends;
create trigger sends_refuse_suspended before insert on public.sends
  for each row execute function private.refuse_suspended_write();

create or replace function public.admin_badges()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'marketing', 'readonly']);
  return jsonb_build_object(
    'open_support', (select count(*)::int from public.support_tickets where status = 'open'),
    'needs_help', (select count(*)::int from public.cases where status = 'needs_help' and not coalesce(is_demo, false)),
    'stuck', (select count(*)::int from public.cases where status = 'analyzing' and updated_at < now() - interval '15 minutes'),
    'past_due', (select count(*)::int from public.profiles where plan_status in ('past_due', 'unpaid')),
    'errors_7d', (select count(*)::int from public.app_errors where created_at > now() - interval '7 days'),
    'privacy_open', (select count(*)::int from public.support_tickets where topic in ('privacy', 'delete_account', 'data_request') and status <> 'closed')
  );
end;
$$;

create or replace function public.admin_search(p_q text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_q text := lower(trim(coalesce(p_q, '')));
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  if length(v_q) < 2 then
    return jsonb_build_object('users', '[]'::jsonb, 'cases', '[]'::jsonb, 'tickets', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'users', coalesce((
      select jsonb_agg(to_jsonb(u))
      from (
        select p.id, au.email, p.full_name, p.plan, p.plan_status
        from public.profiles p
        join auth.users au on au.id = p.id
        where lower(coalesce(au.email, '')) like '%' || v_q || '%'
           or lower(coalesce(p.full_name, '')) like '%' || v_q || '%'
           or p.id::text like v_q || '%'
        order by p.created_at desc
        limit 8
      ) u
    ), '[]'::jsonb),
    'cases', coalesce((
      select jsonb_agg(to_jsonb(c))
      from (
        select c.id, c.category, c.status, c.title, au.email
        from public.cases c
        join auth.users au on au.id = c.user_id
        where not coalesce(c.is_demo, false)
          and (
            c.id::text like v_q || '%'
            or lower(coalesce(c.title, '')) like '%' || v_q || '%'
            or lower(coalesce(au.email, '')) like '%' || v_q || '%'
          )
        order by c.updated_at desc
        limit 8
      ) c
    ), '[]'::jsonb),
    'tickets', coalesce((
      select jsonb_agg(to_jsonb(t))
      from (
        select id, number, subject, email, status
        from public.support_tickets
        where number::text = v_q
           or lower(coalesce(email, '')) like '%' || v_q || '%'
           or lower(coalesce(subject, '')) like '%' || v_q || '%'
        order by last_message_at desc nulls last
        limit 8
      ) t
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_user_suspend(p_user uuid, p_suspend boolean, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_before jsonb;
  v_after jsonb;
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  if p_user = auth.uid() then raise exception 'You cannot pause your own account.'; end if;
  if exists (select 1 from public.admin_roles where user_id = p_user)
     or exists (select 1 from public.profiles where id = p_user and is_admin) then
    raise exception 'Admin accounts cannot be paused.';
  end if;
  select jsonb_build_object('suspended_at', suspended_at, 'suspended_reason', suspended_reason) into v_before from public.profiles where id = p_user;
  if v_before is null then raise exception 'user not found'; end if;
  perform set_config('tib.allow_suspend', '1', true);
  if p_suspend then
    update public.profiles set suspended_at = now(), suspended_reason = v_reason where id = p_user;
  else
    update public.profiles set suspended_at = null, suspended_reason = null where id = p_user;
  end if;
  select jsonb_build_object('suspended_at', suspended_at, 'suspended_reason', suspended_reason) into v_after from public.profiles where id = p_user;
  perform public.admin_log(case when p_suspend then 'user_suspend' else 'user_unsuspend' end, 'user', p_user::text, v_before, v_after, v_reason, null);
  return jsonb_build_object('ok', true, 'after', v_after);
end;
$$;

create or replace function public.admin_release_stuck(p_case uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_status text;
  v_updated timestamptz;
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  select status, coalesce(updated_at, created_at) into v_status, v_updated from public.cases where id = p_case;
  if v_status is null then raise exception 'case not found'; end if;
  if v_status <> 'analyzing' or v_updated >= now() - interval '15 minutes' then
    raise exception 'case is not stuck reading';
  end if;
  update public.cases
    set status = 'your_move',
        summary = coalesce(summary, 'We saved your document but couldn''t finish reading it. Open the case to add the details, or scan it again.'),
        updated_at = now()
    where id = p_case;
  perform public.admin_log('case_release_stuck', 'case', p_case::text, jsonb_build_object('status', v_status), jsonb_build_object('status', 'your_move'), v_reason, null);
  return jsonb_build_object('ok', true);
end;
$$;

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
    'deadlines', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.due_date)
      from (select id, title, due_date, owner, done, rule_note from public.deadlines where case_id = p_case) d
    ), '[]'::jsonb),
    'letters', coalesce((
      select jsonb_agg(to_jsonb(l) order by l.created_at desc)
      from (select id, kind, recipient, subject, status, sent_at, sent_method, created_at from public.letters where case_id = p_case) l
    ), '[]'::jsonb),
    'sends', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.created_at desc)
      from (select id, letter_id, method, status, price_cents, error, created_at, updated_at from public.sends where case_id = p_case) s
    ), '[]'::jsonb),
    'documents', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.created_at desc)
      from (select id, kind, label, file_name, mime_type, created_at from public.documents where case_id = p_case) d
    ), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at desc)
      from (select id, body, created_at from public.admin_notes where case_id = p_case) n
    ), '[]'::jsonb),
    'ai_failure', (
      select to_jsonb(e) from (
        select area, left(message, 240) as message, created_at
        from public.app_errors
        where path like '%/app/cases/' || p_case::text || '%'
        order by created_at desc
        limit 1
      ) e
    )
  );
end;
$$;

create or replace function public.admin_letter_detail(p_letter uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  perform public.admin_log('letter_view', 'letter', p_letter::text, null, null, 'Opened letter text', null);
  return (
    select to_jsonb(r) from (
      select l.id, l.case_id, l.user_id, u.email, l.kind, l.recipient, l.subject, l.body, l.status, l.sent_at, l.sent_method, l.created_at
      from public.letters l join auth.users u on u.id = l.user_id
      where l.id = p_letter
    ) r
  );
end;
$$;

create or replace function public.admin_list_cases(
  p_search text default '',
  p_category text default 'all',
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
  v_cat text := lower(trim(coalesce(p_category, 'all')));
  v_status text := lower(trim(coalesce(p_status, 'all')));
  v_lim integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_off integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  select count(*)::int into v_total
  from public.cases c
  join auth.users u on u.id = c.user_id
  where not coalesce(c.is_demo, false)
    and (v_cat = 'all' or c.category = v_cat)
    and (
      v_status = 'all'
      or c.status = v_status
      or (v_status = 'stuck' and c.status = 'analyzing' and c.updated_at < now() - interval '15 minutes')
      or (v_status = 'open' and c.status not in ('won', 'settled', 'closed'))
    )
    and (
      v_q = ''
      or c.id::text like v_q || '%'
      or lower(coalesce(c.title, '')) like '%' || v_q || '%'
      or lower(coalesce(u.email, '')) like '%' || v_q || '%'
    );
  return jsonb_build_object(
    'total', v_total,
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.updated_at desc)
      from (
        select c.id, c.user_id, u.email, c.category, c.status, c.title, c.user_state, c.amount_at_stake,
          c.created_at, c.updated_at, c.red_flag,
          (c.status = 'analyzing' and c.updated_at < now() - interval '15 minutes') as stuck
        from public.cases c
        join auth.users u on u.id = c.user_id
        where not coalesce(c.is_demo, false)
          and (v_cat = 'all' or c.category = v_cat)
          and (
            v_status = 'all'
            or c.status = v_status
            or (v_status = 'stuck' and c.status = 'analyzing' and c.updated_at < now() - interval '15 minutes')
            or (v_status = 'open' and c.status not in ('won', 'settled', 'closed'))
          )
          and (
            v_q = ''
            or c.id::text like v_q || '%'
            or lower(coalesce(c.title, '')) like '%' || v_q || '%'
            or lower(coalesce(u.email, '')) like '%' || v_q || '%'
          )
        order by c.updated_at desc
        limit v_lim offset v_off
      ) r
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_roadmap_save(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_title text := trim(coalesce(p->>'title', ''));
  v_lane text;
  v_priority text;
  v_before jsonb;
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if v_id is null then
    if length(v_title) < 2 then raise exception 'title required'; end if;
    v_lane := coalesce(nullif(p->>'lane', ''), 'later');
    v_priority := coalesce(nullif(p->>'priority', ''), 'normal');
    if v_lane not in ('now', 'next', 'later', 'done', 'declined') then raise exception 'invalid lane'; end if;
    if v_priority not in ('critical', 'high', 'normal', 'low') then raise exception 'invalid priority'; end if;
    insert into public.roadmap_items (title, detail, lane, priority, area, sort, target_on, blocked_reason, declined_reason, done_at)
    values (
      v_title, nullif(p->>'detail', ''), v_lane, v_priority, nullif(p->>'area', ''),
      coalesce((p->>'sort')::int, 0), nullif(p->>'target_on', '')::date, nullif(p->>'blocked_reason', ''),
      nullif(p->>'declined_reason', ''), case when v_lane = 'done' then now() else null end
    ) returning id into v_id;
    perform public.admin_log('roadmap_create', 'roadmap', v_id::text, null, p, v_title, null);
  else
    select to_jsonb(r) into v_before from public.roadmap_items r where id = v_id;
    if v_before is null then raise exception 'roadmap item not found'; end if;
    v_title := case when p ? 'title' then trim(coalesce(p->>'title', '')) else v_before->>'title' end;
    v_lane := case when p ? 'lane' then coalesce(nullif(p->>'lane', ''), v_before->>'lane') else v_before->>'lane' end;
    v_priority := case when p ? 'priority' then coalesce(nullif(p->>'priority', ''), v_before->>'priority') else v_before->>'priority' end;
    if length(v_title) < 2 then raise exception 'title required'; end if;
    if v_lane not in ('now', 'next', 'later', 'done', 'declined') then raise exception 'invalid lane'; end if;
    if v_priority not in ('critical', 'high', 'normal', 'low') then raise exception 'invalid priority'; end if;
    update public.roadmap_items set
      title = v_title,
      detail = case when p ? 'detail' then nullif(p->>'detail', '') else detail end,
      lane = v_lane,
      priority = v_priority,
      area = case when p ? 'area' then nullif(p->>'area', '') else area end,
      sort = case when p ? 'sort' then coalesce((p->>'sort')::int, sort) else sort end,
      target_on = case when p ? 'target_on' then nullif(p->>'target_on', '')::date else target_on end,
      blocked_reason = case when p ? 'blocked_reason' then nullif(p->>'blocked_reason', '') else blocked_reason end,
      declined_reason = case when p ? 'declined_reason' then nullif(p->>'declined_reason', '') else declined_reason end,
      done_at = case when v_lane = 'done' then coalesce(done_at, now()) else null end,
      updated_at = now()
    where id = v_id;
    perform public.admin_log('roadmap_update', 'roadmap', v_id::text, v_before, p, v_title, null);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.admin_settings_save(p_key text, p_value text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_key text := trim(coalesce(p_key, ''));
  v_reason text := trim(coalesce(p_reason, ''));
  v_value text := trim(coalesce(p_value, ''));
  v_before text;
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  select value into v_before from public.app_settings where key = v_key;
  if v_before is null then raise exception 'unknown setting'; end if;
  if v_key in ('min_supported_version_ios', 'min_supported_version_android')
     and v_value !~ '^[0-9]+(\.[0-9]+){1,3}$' then
    raise exception 'version must look like 1.2.3';
  end if;
  update public.app_settings set value = v_value, updated_at = now() where key = v_key;
  perform public.admin_log('settings_save', 'setting', v_key, jsonb_build_object('value', v_before), jsonb_build_object('value', v_value), v_reason, null);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_agency_lead_update(p_id uuid, p_stage text, p_notes text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_stage text := trim(coalesce(p_stage, ''));
  v_before jsonb;
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing']);
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  if v_stage <> '' and v_stage not in ('new', 'contacted', 'quoted', 'won', 'lost') then
    raise exception 'invalid stage';
  end if;
  select to_jsonb(l) into v_before from public.agency_leads l where id = p_id;
  if v_before is null then raise exception 'lead not found'; end if;
  update public.agency_leads
    set stage = coalesce(nullif(v_stage, ''), stage),
        notes = case when p_notes is null then notes else p_notes end,
        updated_at = now()
    where id = p_id;
  perform public.admin_log('agency_lead_update', 'agency_lead', p_id::text, v_before, jsonb_build_object('stage', p_stage, 'notes', p_notes), v_reason, null);
  return jsonb_build_object('ok', true);
end;
$$;

drop function if exists public.admin_email_log(integer);
create or replace function public.admin_email_log(
  p_limit integer default 50,
  p_offset integer default 0,
  p_search text default ''
)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_q text := lower(trim(coalesce(p_search, '')));
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_off integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  return jsonb_build_object(
    'total', (
      select count(*)::int from public.email_log e
      where v_q = '' or lower(e.to_email) like '%' || v_q || '%' or lower(e.subject) like '%' || v_q || '%'
    ),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.created_at desc)
      from (
        select id, created_at, to_email, subject, provider_id, status, error
        from public.email_log
        where v_q = '' or lower(to_email) like '%' || v_q || '%' or lower(subject) like '%' || v_q || '%'
        order by created_at desc
        limit v_lim offset v_off
      ) e
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_email_log(integer, integer, text) from public, anon;
grant execute on function public.admin_email_log(integer, integer, text) to authenticated;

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
        select area, left(message, 180) as message, count(*)::int as n, max(created_at) as last_at
        from public.app_errors
        where area in ('analyze', 'reply', 'letter') and created_at > now() - interval '7 days'
        group by area, left(message, 180)
        order by count(*) desc
        limit 20
      ) g
    ), '[]'::jsonb),
    'other_errors', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.n desc)
      from (
        select area, left(message, 180) as message, count(*)::int as n, max(created_at) as last_at
        from public.app_errors
        where area not in ('analyze', 'reply', 'letter') and created_at > now() - interval '7 days'
        group by area, left(message, 180)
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

create or replace function public.admin_billing_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  return jsonb_build_object(
    'premium', (select count(*)::int from public.profiles where plan = 'premium' and plan_status in ('active', 'trialing', 'past_due')),
    'trialing', (select count(*)::int from public.profiles where plan_status = 'trialing'),
    'past_due', (select count(*)::int from public.profiles where plan_status in ('past_due', 'unpaid')),
    'canceled', (select count(*)::int from public.profiles where plan_status = 'canceled'),
    'monthly', (select count(*)::int from public.profiles where plan = 'premium' and plan_status = 'active' and plan_interval = 'month' and billing_source in ('stripe', 'apple', 'google')),
    'yearly', (select count(*)::int from public.profiles where plan = 'premium' and plan_status = 'active' and plan_interval = 'year' and billing_source in ('stripe', 'apple', 'google')),
    'stripe', (select count(*)::int from public.profiles where billing_source = 'stripe' and plan = 'premium' and plan_status in ('active', 'trialing', 'past_due')),
    'apple', (select count(*)::int from public.profiles where billing_source = 'apple' and plan = 'premium' and plan_status in ('active', 'trialing', 'past_due')),
    'google', (select count(*)::int from public.profiles where billing_source = 'google' and plan = 'premium' and plan_status in ('active', 'trialing', 'past_due')),
    'comped', (select count(*)::int from public.profiles where plan = 'premium' and plan_status in ('active', 'trialing', 'past_due') and coalesce(billing_source, '') not in ('stripe', 'apple', 'google')),
    'case_passes_active', (select count(*)::int from public.case_passes where revoked_at is null and expires_at > now()),
    'mrr_cents', (
      (select count(*) from public.profiles where plan = 'premium' and plan_status = 'active' and plan_interval = 'month' and billing_source in ('stripe', 'apple', 'google')) * 1499
      + (select count(*) from public.profiles where plan = 'premium' and plan_status = 'active' and plan_interval = 'year' and billing_source in ('stripe', 'apple', 'google')) * 492
    ),
    'past_due_users', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.current_period_end)
      from (
        select p.id, u.email, p.full_name, p.plan_status, p.billing_source, p.current_period_end
        from public.profiles p join auth.users u on u.id = p.id
        where p.plan_status in ('past_due', 'unpaid')
        order by p.current_period_end nulls last
        limit 50
      ) r
    ), '[]'::jsonb),
    'recent_passes', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select cp.id, cp.user_id, u.email, cp.case_id, cp.source, cp.ref, cp.amount_cents, cp.expires_at, cp.revoked_at, cp.created_at
        from public.case_passes cp join auth.users u on u.id = cp.user_id
        order by cp.created_at desc limit 25
      ) r
    ), '[]'::jsonb)
  );
end;
$$;

drop function if exists public.admin_retry_send(uuid, text);

-- Period-end cancel is logged without dropping Premium. Immediate cancel still uses admin_billing_adjust.
create or replace function public.admin_billing_note(p_user uuid, p_action text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if p_action not in ('cancel_at_period_end', 'extend_stripe') then raise exception 'invalid action'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason required'; end if;
  perform public.admin_log('billing_' || p_action, 'user', p_user::text, null, null, trim(p_reason), null);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_billing_note(uuid, text, text) from public, anon;
grant execute on function public.admin_billing_note(uuid, text, text) to authenticated;
