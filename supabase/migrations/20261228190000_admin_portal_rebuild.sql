-- Admin portal rebuild: case, letter, send, billing, health, roadmap, notes, and settings RPCs.
-- Every function checks the admin role on the server. Mutations write admin_audit_log.
-- Backward compatible: existing admin RPCs and the currently deployed portal keep working.

alter table public.profiles add column if not exists suspended_at timestamptz;
alter table public.profiles add column if not exists suspended_reason text;

create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  case_id uuid references public.cases (id) on delete cascade,
  body text not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint admin_notes_target check (user_id is not null or case_id is not null)
);
alter table public.admin_notes enable row level security;
revoke all on table public.admin_notes from public, anon, authenticated;

create table if not exists public.email_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  to_email text not null,
  subject text not null,
  provider_id text,
  status text not null default 'sent',
  error text
);
alter table public.email_log enable row level security;
revoke all on table public.email_log from public, anon, authenticated;

create index if not exists admin_notes_user_idx on public.admin_notes (user_id, created_at desc);
create index if not exists admin_notes_case_idx on public.admin_notes (case_id, created_at desc);
create index if not exists email_log_created_idx on public.email_log (created_at desc);

create or replace function private.admin_is_test_email(p_email text)
returns boolean language sql immutable set search_path to '' as $$
  select coalesce(p_email, '') ~* '(^zz test|@example\.|@test\.invalid|\+test@|preview@)';
$$;

-- Record an outbound app email. Called from the server after Resend accepts or rejects a send.
create or replace function public.email_log_write(
  p_to text,
  p_subject text,
  p_provider_id text default null,
  p_status text default 'sent',
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  insert into public.email_log (to_email, subject, provider_id, status, error)
  values (left(coalesce(p_to, ''), 320), left(coalesce(p_subject, ''), 200), left(p_provider_id, 80), left(coalesce(p_status, 'sent'), 20), left(p_error, 300));
end;
$$;
revoke all on function public.email_log_write(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.email_log_write(text, text, text, text, text) to service_role;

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
    'open_support', (select count(*)::int from public.support_tickets where lower(coalesce(status, 'open')) not in ('closed', 'resolved', 'archived', 'spam')),
    'needs_help', (select count(*)::int from public.cases where status = 'needs_help' and not coalesce(is_demo, false)),
    'stuck', (select count(*)::int from public.cases where status = 'analyzing' and updated_at < now() - interval '10 minutes'),
    'past_due', (select count(*)::int from public.profiles where plan_status in ('past_due', 'unpaid')),
    'errors_7d', (select count(*)::int from public.app_errors where created_at > now() - interval '7 days'),
    'privacy_open', (select count(*)::int from public.support_tickets where topic in ('privacy', 'delete_account', 'data_request') and status <> 'closed')
  );
end;
$$;
revoke all on function public.admin_badges() from public, anon;
grant execute on function public.admin_badges() to authenticated;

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
  perform private.admin_require_role(array['owner', 'admin', 'support', 'marketing', 'readonly']);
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
revoke all on function public.admin_search(text) from public, anon;
grant execute on function public.admin_search(text) to authenticated;

create or replace function public.admin_list_users_page(
  p_search text default '',
  p_plan text default 'all',
  p_include_test boolean default false,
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
  v_plan text := lower(trim(coalesce(p_plan, 'all')));
  v_lim integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_off integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  select count(*)::int into v_total
  from public.profiles p
  join auth.users u on u.id = p.id
  where (
      v_q = ''
      or lower(coalesce(u.email, '')) like '%' || v_q || '%'
      or lower(coalesce(p.full_name, '')) like '%' || v_q || '%'
      or p.id::text like v_q || '%'
    )
    and (
      v_plan = 'all'
      or (v_plan = 'premium' and p.plan = 'premium' and p.plan_status in ('active', 'trialing', 'past_due'))
      or (v_plan = 'free' and (p.plan is distinct from 'premium' or p.plan_status not in ('active', 'trialing', 'past_due')))
      or (v_plan = 'past_due' and p.plan_status in ('past_due', 'unpaid'))
      or (v_plan = 'trialing' and p.plan_status = 'trialing')
      or (v_plan = 'suspended' and p.suspended_at is not null)
    )
    and (p_include_test or not private.admin_is_test_email(u.email));

  return jsonb_build_object(
    'total', v_total,
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select
          p.id, u.email, p.full_name, p.plan, p.plan_status, p.plan_interval, p.billing_source,
          p.current_period_end, p.stripe_customer_id, p.stripe_subscription_id, p.created_at,
          u.last_sign_in_at, p.state, p.suspended_at, p.health_consent_at,
          (select count(*)::int from public.cases c where c.user_id = p.id and not coalesce(c.is_demo, false)) as cases_count,
          (select count(*)::int from public.letters l where l.user_id = p.id and l.status = 'sent') as letters_sent
        from public.profiles p
        join auth.users u on u.id = p.id
        where (
            v_q = ''
            or lower(coalesce(u.email, '')) like '%' || v_q || '%'
            or lower(coalesce(p.full_name, '')) like '%' || v_q || '%'
            or p.id::text like v_q || '%'
          )
          and (
            v_plan = 'all'
            or (v_plan = 'premium' and p.plan = 'premium' and p.plan_status in ('active', 'trialing', 'past_due'))
            or (v_plan = 'free' and (p.plan is distinct from 'premium' or p.plan_status not in ('active', 'trialing', 'past_due')))
            or (v_plan = 'past_due' and p.plan_status in ('past_due', 'unpaid'))
            or (v_plan = 'trialing' and p.plan_status = 'trialing')
            or (v_plan = 'suspended' and p.suspended_at is not null)
          )
          and (p_include_test or not private.admin_is_test_email(u.email))
        order by p.created_at desc
        limit v_lim offset v_off
      ) r
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_list_users_page(text, text, boolean, integer, integer) from public, anon;
grant execute on function public.admin_list_users_page(text, text, boolean, integer, integer) to authenticated;

create or replace function public.admin_user_detail(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_role text;
begin
  v_role := private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  if p_user is null then raise exception 'user required'; end if;
  perform public.admin_log('user_view', 'user', p_user::text, null, null, 'Opened user record', null);
  return jsonb_build_object(
    'user', (
      select to_jsonb(r) from (
        select p.id, u.email, p.full_name, p.plan, p.plan_status, p.plan_interval, p.billing_source,
          p.current_period_end, p.stripe_customer_id, p.stripe_subscription_id, p.created_at, u.last_sign_in_at,
          p.state, p.language, p.suspended_at, p.suspended_reason, p.health_consent_at, p.sms_consent_at,
          p.referral_code, p.apple_original_transaction_id is not null as has_apple, p.google_purchase_token is not null as has_google
        from public.profiles p join auth.users u on u.id = p.id
        where p.id = p_user
      ) r
    ),
    'cases', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.created_at desc)
      from (
        select id, category, status, title, created_at, updated_at, amount_at_stake
        from public.cases where user_id = p_user and not coalesce(is_demo, false)
        order by created_at desc limit 50
      ) c
    ), '[]'::jsonb),
    'passes', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.created_at desc)
      from (
        select id, case_id, source, amount_cents, expires_at, revoked_at, created_at
        from public.case_passes where user_id = p_user
        order by created_at desc limit 20
      ) p
    ), '[]'::jsonb),
    'tickets', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at desc)
      from (
        select id, number, subject, topic, status, created_at
        from public.support_tickets
        where user_id = p_user or email = (select email from auth.users where id = p_user)
        order by created_at desc limit 20
      ) t
    ), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at desc)
      from (
        select id, body, created_at, created_by
        from public.admin_notes where user_id = p_user
        order by created_at desc limit 50
      ) n
    ), '[]'::jsonb),
    'audit', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.at desc)
      from (
        select at, admin_email, action, reason
        from public.admin_audit_log
        where target_type = 'user' and target_id = p_user::text
        order by at desc limit 30
      ) a
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_user_detail(uuid) from public, anon;
grant execute on function public.admin_user_detail(uuid) to authenticated;

create or replace function public.admin_note_add(p_user uuid, p_case uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid;
  v_body text := trim(coalesce(p_body, ''));
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  if length(v_body) < 2 or length(v_body) > 2000 then raise exception 'note must be 2 to 2000 characters'; end if;
  insert into public.admin_notes (user_id, case_id, body, created_by)
  values (p_user, p_case, v_body, auth.uid())
  returning id into v_id;
  perform public.admin_log('note_add', case when p_case is not null then 'case' else 'user' end, coalesce(p_case, p_user)::text, null, jsonb_build_object('note_id', v_id), left(v_body, 200), null);
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.admin_note_add(uuid, uuid, text) from public, anon;
grant execute on function public.admin_note_add(uuid, uuid, text) to authenticated;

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
  select jsonb_build_object('suspended_at', suspended_at, 'suspended_reason', suspended_reason) into v_before from public.profiles where id = p_user;
  if v_before is null then raise exception 'user not found'; end if;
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
revoke all on function public.admin_user_suspend(uuid, boolean, text) from public, anon;
grant execute on function public.admin_user_suspend(uuid, boolean, text) to authenticated;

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
      or (v_status = 'stuck' and c.status = 'analyzing' and c.updated_at < now() - interval '10 minutes')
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
          (c.status = 'analyzing' and c.updated_at < now() - interval '10 minutes') as stuck
        from public.cases c
        join auth.users u on u.id = c.user_id
        where not coalesce(c.is_demo, false)
          and (v_cat = 'all' or c.category = v_cat)
          and (
            v_status = 'all'
            or c.status = v_status
            or (v_status = 'stuck' and c.status = 'analyzing' and c.updated_at < now() - interval '10 minutes')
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
revoke all on function public.admin_list_cases(text, text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_cases(text, text, text, integer, integer) to authenticated;

create or replace function public.admin_case_detail(p_case uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  if p_case is null then raise exception 'case required'; end if;
  perform public.admin_log('case_view', 'case', p_case::text, null, null, 'Opened case record', null);
  return jsonb_build_object(
    'case', (
      select to_jsonb(r) from (
        select c.id, c.user_id, u.email, p.full_name, c.category, c.status, c.title, c.counterparty, c.user_state,
          c.amount_at_stake, c.outcome_amount, c.summary, c.red_flag, c.red_flag_reason, c.created_at, c.updated_at,
          c.closed_at, (c.status = 'analyzing' and c.updated_at < now() - interval '10 minutes') as stuck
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
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_case_detail(uuid) from public, anon;
grant execute on function public.admin_case_detail(uuid) to authenticated;

create or replace function public.admin_release_stuck(p_case uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_status text;
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  select status into v_status from public.cases where id = p_case;
  if v_status is null then raise exception 'case not found'; end if;
  if v_status <> 'analyzing' then raise exception 'case is not stuck reading'; end if;
  update public.cases set status = 'your_move', updated_at = now() where id = p_case;
  perform public.admin_log('case_release_stuck', 'case', p_case::text, jsonb_build_object('status', v_status), jsonb_build_object('status', 'your_move'), v_reason, null);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_release_stuck(uuid, text) from public, anon;
grant execute on function public.admin_release_stuck(uuid, text) to authenticated;

create or replace function public.admin_list_letters(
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
  from public.letters l
  join auth.users u on u.id = l.user_id
  where (v_status = 'all' or l.status = v_status)
    and (v_q = '' or l.id::text like v_q || '%' or lower(coalesce(l.subject, '')) like '%' || v_q || '%' or lower(coalesce(u.email, '')) like '%' || v_q || '%');
  return jsonb_build_object(
    'total', v_total,
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select l.id, l.case_id, l.user_id, u.email, l.kind, l.recipient, l.subject, l.status, l.sent_at, l.sent_method, l.created_at
        from public.letters l
        join auth.users u on u.id = l.user_id
        where (v_status = 'all' or l.status = v_status)
          and (v_q = '' or l.id::text like v_q || '%' or lower(coalesce(l.subject, '')) like '%' || v_q || '%' or lower(coalesce(u.email, '')) like '%' || v_q || '%')
        order by l.created_at desc
        limit v_lim offset v_off
      ) r
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_list_letters(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_letters(text, text, integer, integer) to authenticated;

create or replace function public.admin_letter_detail(p_letter uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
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
revoke all on function public.admin_letter_detail(uuid) from public, anon;
grant execute on function public.admin_letter_detail(uuid) to authenticated;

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
  where (v_status = 'all' or s.status = v_status)
    and (v_q = '' or s.id::text like v_q || '%' or lower(coalesce(u.email, '')) like '%' || v_q || '%' or lower(coalesce(s.to_name, '')) like '%' || v_q || '%');
  return jsonb_build_object(
    'total', v_total,
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select s.id, s.case_id, s.letter_id, s.user_id, u.email, s.method, s.status, s.price_cents, s.to_name, s.error, s.created_at, s.updated_at
        from public.sends s
        join auth.users u on u.id = s.user_id
        where (v_status = 'all' or s.status = v_status)
          and (v_q = '' or s.id::text like v_q || '%' or lower(coalesce(u.email, '')) like '%' || v_q || '%' or lower(coalesce(s.to_name, '')) like '%' || v_q || '%')
        order by s.created_at desc
        limit v_lim offset v_off
      ) r
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_list_sends(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_sends(text, text, integer, integer) to authenticated;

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
    'monthly', (select count(*)::int from public.profiles where plan = 'premium' and plan_status in ('active', 'trialing', 'past_due') and plan_interval = 'month'),
    'yearly', (select count(*)::int from public.profiles where plan = 'premium' and plan_status in ('active', 'trialing', 'past_due') and plan_interval = 'year'),
    'stripe', (select count(*)::int from public.profiles where billing_source = 'stripe' and plan = 'premium' and plan_status in ('active', 'trialing', 'past_due')),
    'apple', (select count(*)::int from public.profiles where billing_source = 'apple' and plan = 'premium' and plan_status in ('active', 'trialing', 'past_due')),
    'google', (select count(*)::int from public.profiles where billing_source = 'google' and plan = 'premium' and plan_status in ('active', 'trialing', 'past_due')),
    'case_passes_active', (select count(*)::int from public.case_passes where revoked_at is null and expires_at > now()),
    'mrr_cents', (
      (select count(*) from public.profiles where plan = 'premium' and plan_status in ('active', 'past_due') and plan_interval = 'month') * 1499
      + (select count(*) from public.profiles where plan = 'premium' and plan_status in ('active', 'past_due') and plan_interval = 'year') * 492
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
        select cp.id, cp.user_id, u.email, cp.case_id, cp.source, cp.amount_cents, cp.expires_at, cp.revoked_at, cp.created_at
        from public.case_passes cp join auth.users u on u.id = cp.user_id
        order by cp.created_at desc limit 25
      ) r
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_billing_overview() from public, anon;
grant execute on function public.admin_billing_overview() to authenticated;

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
        where status = 'analyzing' and updated_at < now() - interval '10 minutes'
        order by updated_at limit 25
      ) s
    ), '[]'::jsonb),
    'errors_24h', (select count(*)::int from public.app_errors where created_at > now() - interval '24 hours'),
    'errors_7d', (select count(*)::int from public.app_errors where created_at > now() - interval '7 days'),
    'ai_24h', (select count(*)::int from public.ai_usage where created_at > now() - interval '24 hours')
  );
end;
$$;
revoke all on function public.admin_health() from public, anon;
grant execute on function public.admin_health() to authenticated;

create or replace function public.admin_audit_list(
  p_search text default '',
  p_limit integer default 50,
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
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_off integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
begin
  perform private.admin_require_role(array['owner', 'admin']);
  select count(*)::int into v_total from public.admin_audit_log
  where v_q = '' or lower(coalesce(admin_email, '')) like '%' || v_q || '%' or lower(action) like '%' || v_q || '%' or lower(coalesce(target_id, '')) like '%' || v_q || '%';
  return jsonb_build_object(
    'total', v_total,
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.at desc)
      from (
        select id, at, admin_email, action, target_type, target_id, reason
        from public.admin_audit_log
        where v_q = '' or lower(coalesce(admin_email, '')) like '%' || v_q || '%' or lower(action) like '%' || v_q || '%' or lower(coalesce(target_id, '')) like '%' || v_q || '%'
        order by at desc
        limit v_lim offset v_off
      ) r
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_audit_list(text, integer, integer) from public, anon;
grant execute on function public.admin_audit_list(text, integer, integer) to authenticated;

create or replace function public.admin_roadmap_list()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'marketing', 'readonly']);
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r.sort, r.created_at)
    from (
      select id, title, detail, lane, priority, area, sort, target_on, blocked_reason, declined_reason, done_at, created_at, updated_at
      from public.roadmap_items
    ) r
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_roadmap_list() from public, anon;
grant execute on function public.admin_roadmap_list() to authenticated;

create or replace function public.admin_roadmap_save(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_title text := trim(coalesce(p->>'title', ''));
  v_lane text := coalesce(nullif(p->>'lane', ''), 'later');
  v_priority text := coalesce(nullif(p->>'priority', ''), 'normal');
  v_before jsonb;
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if length(v_title) < 2 then raise exception 'title required'; end if;
  if v_lane not in ('now', 'next', 'later', 'done', 'declined') then raise exception 'invalid lane'; end if;
  if v_priority not in ('critical', 'high', 'normal', 'low') then raise exception 'invalid priority'; end if;
  if v_id is null then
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
    update public.roadmap_items set
      title = v_title,
      detail = nullif(p->>'detail', ''),
      lane = v_lane,
      priority = v_priority,
      area = nullif(p->>'area', ''),
      sort = coalesce((p->>'sort')::int, sort),
      target_on = nullif(p->>'target_on', '')::date,
      blocked_reason = nullif(p->>'blocked_reason', ''),
      declined_reason = nullif(p->>'declined_reason', ''),
      done_at = case when v_lane = 'done' then coalesce(done_at, now()) else null end,
      updated_at = now()
    where id = v_id;
    perform public.admin_log('roadmap_update', 'roadmap', v_id::text, v_before, p, v_title, null);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.admin_roadmap_save(jsonb) from public, anon;
grant execute on function public.admin_roadmap_save(jsonb) to authenticated;

create or replace function public.admin_settings_list()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'readonly']);
  return coalesce((select jsonb_agg(to_jsonb(s) order by s.key) from public.app_settings s), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_settings_list() from public, anon;
grant execute on function public.admin_settings_list() to authenticated;

create or replace function public.admin_settings_save(p_key text, p_value text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_key text := trim(coalesce(p_key, ''));
  v_reason text := trim(coalesce(p_reason, ''));
  v_before text;
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if v_key = '' or length(v_key) > 80 then raise exception 'invalid setting'; end if;
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  select value into v_before from public.app_settings where key = v_key;
  insert into public.app_settings (key, value, updated_at)
  values (v_key, coalesce(p_value, ''), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.admin_log('settings_save', 'setting', v_key, jsonb_build_object('value', v_before), jsonb_build_object('value', p_value), v_reason, null);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_settings_save(text, text, text) from public, anon;
grant execute on function public.admin_settings_save(text, text, text) to authenticated;

create or replace function public.admin_waitlist()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing', 'readonly']);
  return coalesce((
    select jsonb_agg(to_jsonb(w) order by w.created_at desc)
    from (select id, email, platform, created_at from public.app_waitlist order by created_at desc limit 200) w
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_waitlist() from public, anon;
grant execute on function public.admin_waitlist() to authenticated;

create or replace function public.admin_agency_leads()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing', 'readonly']);
  return coalesce((
    select jsonb_agg(to_jsonb(l) order by l.created_at desc)
    from (
      select id, name, email, company, stage, source, budget, timeline, notes, created_at, updated_at
      from public.agency_leads
      order by created_at desc limit 200
    ) l
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_agency_leads() from public, anon;
grant execute on function public.admin_agency_leads() to authenticated;

create or replace function public.admin_agency_lead_update(p_id uuid, p_stage text, p_notes text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_before jsonb;
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing']);
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  select to_jsonb(l) into v_before from public.agency_leads l where id = p_id;
  if v_before is null then raise exception 'lead not found'; end if;
  update public.agency_leads set stage = coalesce(nullif(p_stage, ''), stage), notes = coalesce(p_notes, notes), updated_at = now() where id = p_id;
  perform public.admin_log('agency_lead_update', 'agency_lead', p_id::text, v_before, jsonb_build_object('stage', p_stage, 'notes', p_notes), v_reason, null);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_agency_lead_update(uuid, text, text, text) from public, anon;
grant execute on function public.admin_agency_lead_update(uuid, text, text, text) to authenticated;

create or replace function public.admin_email_log(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  return coalesce((
    select jsonb_agg(to_jsonb(e) order by e.created_at desc)
    from (
      select id, created_at, to_email, subject, provider_id, status, error
      from public.email_log
      order by created_at desc
      limit least(greatest(coalesce(p_limit, 50), 1), 200)
    ) e
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_email_log(integer) from public, anon;
grant execute on function public.admin_email_log(integer) to authenticated;

create or replace function public.admin_announcements()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing', 'readonly']);
  return coalesce((
    select jsonb_agg(to_jsonb(a) order by a.updated_at desc)
    from public.sal_hub_announcements a
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_announcements() from public, anon;
grant execute on function public.admin_announcements() to authenticated;

create or replace function public.admin_announcement_save(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_title text := trim(coalesce(p->>'title', ''));
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing']);
  if length(v_title) < 2 then raise exception 'title required'; end if;
  if v_id is null then
    insert into public.sal_hub_announcements (title, body, level, active)
    values (v_title, coalesce(p->>'body', ''), coalesce(nullif(p->>'level', ''), 'info'), coalesce((p->>'active')::boolean, true))
    returning id into v_id;
    perform public.admin_log('announcement_create', 'announcement', v_id::text, null, p, v_title, null);
  else
    update public.sal_hub_announcements
      set title = v_title, body = coalesce(p->>'body', ''), level = coalesce(nullif(p->>'level', ''), level),
          active = coalesce((p->>'active')::boolean, active), updated_at = now()
    where id = v_id;
    perform public.admin_log('announcement_update', 'announcement', v_id::text, null, p, v_title, null);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.admin_announcement_save(jsonb) from public, anon;
grant execute on function public.admin_announcement_save(jsonb) to authenticated;

create or replace function public.admin_retry_send(p_send uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_status text;
begin
  perform private.admin_require_role(array['owner', 'admin', 'support']);
  if length(v_reason) < 3 then raise exception 'reason required'; end if;
  select status into v_status from public.sends where id = p_send;
  if v_status is null then raise exception 'send not found'; end if;
  update public.sends set status = 'pending', error = null, updated_at = now() where id = p_send;
  perform public.admin_log('send_retry', 'send', p_send::text, jsonb_build_object('status', v_status), jsonb_build_object('status', 'pending'), v_reason, null);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_retry_send(uuid, text) from public, anon;
grant execute on function public.admin_retry_send(uuid, text) to authenticated;

-- Keep admin sign-in without an authenticator step. The owner removed that check on purpose.
