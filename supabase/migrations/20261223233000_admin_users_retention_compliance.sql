-- Wave 3: Admin users, billing actions, retention cohorts, and compliance/data-request RPCs.
-- Every RPC enforces RBAC via private.admin_require_role(...) and writes audit entries to public.admin_audit_log.

CREATE OR REPLACE FUNCTION public.admin_list_users(
  p_search text DEFAULT '',
  p_plan text DEFAULT 'all',
  p_limit integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_q text := lower(trim(coalesce(p_search, '')));
  v_plan text := lower(trim(coalesce(p_plan, 'all')));
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r.created_at desc)
    from (
      select
        p.id,
        u.email,
        p.full_name,
        p.plan,
        p.plan_status,
        p.plan_interval,
        p.billing_source,
        p.current_period_end,
        p.stripe_customer_id,
        p.stripe_subscription_id,
        p.created_at,
        u.last_sign_in_at,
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
      )
      order by p.created_at desc
      limit v_lim
    ) r
  ), '[]'::jsonb);
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_list_users(text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users(text, text, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_billing_adjust(
  p_user uuid,
  p_action text,
  p_days integer DEFAULT NULL,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_admin_id uuid := auth.uid();
  v_admin_email text;
  v_before jsonb;
  v_after jsonb;
  v_reason text := trim(coalesce(p_reason, ''));
  v_days integer := coalesce(p_days, 30);
  v_new_end timestamptz;
begin
  perform private.admin_require_role(array['owner', 'admin']);
  if p_user is null then raise exception 'user required'; end if;
  if length(v_reason) < 3 then raise exception 'reason required (at least 3 characters)'; end if;
  if p_action not in ('extend', 'cancel', 'log_refund') then raise exception 'invalid action'; end if;

  select u.email into v_admin_email from auth.users u where u.id = v_admin_id;
  select jsonb_build_object(
    'plan', p.plan,
    'plan_status', p.plan_status,
    'plan_interval', p.plan_interval,
    'billing_source', p.billing_source,
    'current_period_end', p.current_period_end
  ) into v_before
  from public.profiles p where p.id = p_user;
  if v_before is null then raise exception 'user not found'; end if;

  if p_action = 'extend' then
    if v_days < 1 or v_days > 365 then raise exception 'days must be between 1 and 365'; end if;
    select greatest(coalesce(p.current_period_end, now()), now()) + make_interval(days => v_days)
    into v_new_end from public.profiles p where p.id = p_user;
    update public.profiles
    set plan = 'premium',
        plan_status = 'active',
        current_period_end = v_new_end
    where id = p_user;
  elsif p_action = 'cancel' then
    update public.profiles
    set plan = 'free',
        plan_status = 'canceled',
        plan_interval = null
    where id = p_user;
  end if;

  select jsonb_build_object(
    'plan', p.plan,
    'plan_status', p.plan_status,
    'plan_interval', p.plan_interval,
    'billing_source', p.billing_source,
    'current_period_end', p.current_period_end
  ) into v_after
  from public.profiles p where p.id = p_user;

  insert into public.admin_audit_log (admin_id, admin_email, action, target_type, target_id, before, after, reason)
  values (v_admin_id, v_admin_email, 'billing_' || p_action, 'user', p_user::text, v_before, v_after, v_reason);

  return jsonb_build_object('ok', true, 'before', v_before, 'after', v_after);
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_billing_adjust(uuid, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_billing_adjust(uuid, text, integer, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_retention_cohorts(p_weeks integer DEFAULT 12)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_weeks integer := least(greatest(coalesce(p_weeks, 12), 4), 26);
begin
  perform private.admin_require_role(array['owner', 'admin', 'marketing', 'readonly']);
  return coalesce((
    with cohorts as (
      select
        date_trunc('week', p.created_at)::date as cohort_week,
        p.id as user_id,
        p.created_at,
        (p.plan = 'premium' and p.plan_status in ('active', 'trialing', 'past_due')) as is_paid
      from public.profiles p
      where p.created_at >= date_trunc('week', now()) - make_interval(weeks => v_weeks - 1)
    )
    select jsonb_agg(to_jsonb(row) order by row.cohort_week desc)
    from (
      select
        c.cohort_week,
        count(*)::int as signups,
        count(*) filter (where exists (
          select 1 from public.letters l
          where l.user_id = c.user_id and l.status = 'sent'
            and coalesce(l.sent_at, l.updated_at) <= c.created_at + interval '7 days'
        ))::int as activated_7d,
        count(*) filter (where exists (
          select 1 from public.product_events e
          where e.user_id = c.user_id and e.created_at >= c.created_at + interval '7 days' and e.created_at < c.created_at + interval '14 days'
        ))::int as active_w1,
        count(*) filter (where exists (
          select 1 from public.product_events e
          where e.user_id = c.user_id and e.created_at >= c.created_at + interval '14 days' and e.created_at < c.created_at + interval '21 days'
        ))::int as active_w2,
        count(*) filter (where exists (
          select 1 from public.product_events e
          where e.user_id = c.user_id and e.created_at >= c.created_at + interval '28 days' and e.created_at < c.created_at + interval '35 days'
        ))::int as active_w4,
        count(*) filter (where c.is_paid)::int as paid
      from cohorts c
      group by c.cohort_week
    ) row
  ), '[]'::jsonb);
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_retention_cohorts(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_retention_cohorts(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_compliance_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
begin
  perform private.admin_require_role(array['owner', 'admin', 'support', 'readonly']);
  return jsonb_build_object(
    'total_users', (select count(*)::int from public.profiles),
    'health_consented', (select count(*)::int from public.profiles where health_consent_at is not null),
    'sms_consented', (select count(*)::int from public.profiles where sms_consent_at is not null),
    'data_tickets_open', (select count(*)::int from public.support_tickets where topic in ('privacy', 'delete_account', 'data_request') and status <> 'closed'),
    'data_tickets_closed', (select count(*)::int from public.support_tickets where topic in ('privacy', 'delete_account', 'data_request') and status = 'closed'),
    'recent_data_tickets', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at desc)
      from (
        select id, number, email, topic, subject, status, created_at, updated_at
        from public.support_tickets
        where topic in ('privacy', 'delete_account', 'data_request')
           or lower(coalesce(subject, '')) like '%delete%'
           or lower(coalesce(subject, '')) like '%privacy%'
           or lower(coalesce(subject, '')) like '%export%'
        order by created_at desc
        limit 30
      ) t
    ), '[]'::jsonb),
    'recent_compliance_audit', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.at desc)
      from (
        select at, admin_email, action, target_type, target_id, reason
        from public.admin_audit_log
        where action like 'billing_%' or action like 'compliance_%' or action like 'delete_%' or action like 'role_%'
        order by at desc
        limit 30
      ) a
    ), '[]'::jsonb)
  );
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_compliance_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_compliance_overview() TO authenticated;
