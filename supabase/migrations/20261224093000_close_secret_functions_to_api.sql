-- Close the server-only billing, send and support functions to the public API.
-- SUPABASE_SECRET_KEY went live on the app and takeitback-site Vercel projects on Dec 24, 2026
-- (/api/health shows secret_key: true), so the server now calls these with the secret key
-- (lib/supabase/privileged.ts). Each function still checks BILLING_SECRET.
-- Moved here from supabase/pending/close_secret_functions_to_api.sql, and PUBLIC is included
-- because several of these functions also carry the default PUBLIC execute grant.
begin;
revoke execute on function public.billing_apply(text, uuid, text, text, text, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.billing_apply_apple(text, uuid, text, text, timestamptz, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.billing_apply_google(text, uuid, text, text, timestamptz, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.grant_case_pass(text, uuid, uuid, text, text, integer, integer) from public, anon, authenticated;
revoke execute on function public.revoke_case_pass(text, text) from public, anon, authenticated;
revoke execute on function public.referral_bank_month(text, uuid, integer) from public, anon, authenticated;
revoke execute on function public.referral_reward(text, uuid) from public, anon, authenticated;
revoke execute on function public.send_set_status(text, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.stripe_event_done(text, text, text) from public, anon, authenticated;
revoke execute on function public.stripe_event_seen(text, text) from public, anon, authenticated;
revoke execute on function public.support_inbound(text, text, text, text, text, text, text) from public, anon, authenticated;
commit;
