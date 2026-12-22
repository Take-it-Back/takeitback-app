-- The support inbox follows admin_roles. Before this it only looked at profiles.is_admin, so a read-only or
-- support admin was refused, and an is_admin account with a read-only role could still reply.
--   view:              owner, admin, support, readonly
--   reply, set status: owner, admin, support
-- private.admin_role() still treats is_admin without a role row as owner.

create or replace function private.support_is_staff()
returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce(private.admin_role() in ('owner', 'admin', 'support'), false);
$$;

create or replace function private.support_can_view()
returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce(private.admin_role() in ('owner', 'admin', 'support', 'readonly'), false);
$$;
revoke all on function private.support_can_view() from public, anon, authenticated;

-- The two read functions: same bodies, new check.
create or replace function public.support_admin_list(p_status text default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.support_can_view() then raise exception 'not allowed' using errcode = '42501'; end if;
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
end $$;

create or replace function public.support_admin_thread(p_ticket uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.support_can_view() then raise exception 'not allowed' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'id', t.id, 'number', t.number, 'email', t.email, 'name', t.name, 'topic', t.topic, 'subject', t.subject, 'status', t.status,
    'platform', t.platform, 'page', t.page, 'case_id', t.case_id, 'signed_in', t.user_id is not null, 'created_at', t.created_at,
    'plan', (select p.plan || coalesce(' (' || p.plan_status || ')', '') from public.profiles p where p.id = t.user_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('from_staff', m.from_staff, 'body', m.body, 'created_at', m.created_at) order by m.created_at)
                          from public.support_messages m where m.ticket_id = t.id), '[]'::jsonb))
  from public.support_tickets t where t.id = p_ticket);
end $$;

-- A refused change now raises. It used to update nothing and report success, which let the app write an audit
-- entry for a change that never happened.
create or replace function public.support_set_status(p_ticket uuid, p_status text, p_token text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if p_status not in ('open','waiting','closed') then raise exception 'bad status' using errcode = '22023'; end if;
  if private.support_is_staff() then
    update public.support_tickets set status = p_status, updated_at = now() where id = p_ticket;
  elsif p_status in ('open','closed') then
    update public.support_tickets set status = p_status, updated_at = now()
    where id = p_ticket and (coalesce(v_uid is not null and user_id = v_uid, false) or coalesce(p_token is not null and guest_token = p_token, false));
    if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  else
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;
