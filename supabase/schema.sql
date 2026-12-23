-- Take it Back (uzogyqreputvggefnxiy) public schema baseline snapshot.
-- Generated from live database metadata (schema DDL + indexes + RLS policies; zero row data, zero secrets).
-- Incremental migrations live in supabase/migrations/.

-- Table: public.admin_audit_log
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id bigint NOT NULL,
  at timestamp with time zone NOT NULL DEFAULT now(),
  admin_id uuid,
  admin_email text,
  action text NOT NULL,
  target_type text,
  target_id text,
  before jsonb,
  after jsonb,
  reason text,
  ip text
);
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX admin_audit_log_pkey ON public.admin_audit_log USING btree (id);

-- Table: public.admin_roles
CREATE TABLE IF NOT EXISTS public.admin_roles (
  user_id uuid NOT NULL,
  role text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by uuid
);
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX admin_roles_pkey ON public.admin_roles USING btree (user_id);

-- Table: public.agency_leads
CREATE TABLE IF NOT EXISTS public.agency_leads (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'intake'::text,
  lang text NOT NULL DEFAULT 'en'::text,
  stage text NOT NULL DEFAULT 'new'::text,
  name text NOT NULL,
  email text NOT NULL,
  company text,
  app_type text,
  platforms ARRAY NOT NULL DEFAULT '{}'::text[],
  features ARRAY NOT NULL DEFAULT '{}'::text[],
  timeline text,
  budget text,
  details text,
  estimate_low integer,
  estimate_high integer,
  weeks_low integer,
  weeks_high integer,
  value integer,
  lost_reason text,
  notes text,
  proposal jsonb,
  project jsonb
);
ALTER TABLE public.agency_leads ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX agency_leads_pkey ON public.agency_leads USING btree (id);
CREATE INDEX agency_leads_stage_idx ON public.agency_leads USING btree (stage, created_at DESC);

-- Table: public.ai_calls
CREATE TABLE IF NOT EXISTS public.ai_calls (
  id bigint NOT NULL,
  user_id uuid DEFAULT auth.uid(),
  kind text NOT NULL,
  model text,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_calls ENABLE ROW LEVEL SECURITY;
CREATE INDEX ai_calls_created_idx ON public.ai_calls USING btree (created_at);
CREATE UNIQUE INDEX ai_calls_pkey ON public.ai_calls USING btree (id);
CREATE INDEX ai_calls_user ON public.ai_calls USING btree (user_id);
CREATE POLICY "Record own AI calls" ON public.ai_calls AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

-- Table: public.ai_usage
CREATE TABLE IF NOT EXISTS public.ai_usage (
  id bigint NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX ai_usage_pkey ON public.ai_usage USING btree (id);
CREATE INDEX ai_usage_user_time_idx ON public.ai_usage USING btree (user_id, created_at DESC);
CREATE POLICY "own usage insert" ON public.ai_usage AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own usage select" ON public.ai_usage AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Table: public.app_daily_metrics
CREATE TABLE IF NOT EXISTS public.app_daily_metrics (
  date date NOT NULL,
  app text NOT NULL DEFAULT 'takeitback'::text,
  mrr_cents bigint NOT NULL DEFAULT 0,
  new_mrr_cents bigint NOT NULL DEFAULT 0,
  churned_mrr_cents bigint NOT NULL DEFAULT 0,
  paying_customers integer NOT NULL DEFAULT 0,
  new_signups integer NOT NULL DEFAULT 0,
  active_users integer NOT NULL DEFAULT 0,
  trials_started integer NOT NULL DEFAULT 0,
  spend_cents bigint NOT NULL DEFAULT 0,
  tickets_open integer NOT NULL DEFAULT 0,
  refunds_cents bigint NOT NULL DEFAULT 0,
  computed_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.app_daily_metrics ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX app_daily_metrics_pkey ON public.app_daily_metrics USING btree (date);

-- Table: public.app_errors
CREATE TABLE IF NOT EXISTS public.app_errors (
  id bigint NOT NULL,
  user_id uuid DEFAULT auth.uid(),
  area text NOT NULL,
  message text NOT NULL,
  path text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.app_errors ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX app_errors_pkey ON public.app_errors USING btree (id);
CREATE INDEX app_errors_time_idx ON public.app_errors USING btree (created_at DESC);
CREATE INDEX app_errors_user_idx ON public.app_errors USING btree (user_id);
CREATE POLICY "log own errors" ON public.app_errors AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

-- Table: public.app_settings
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text NOT NULL,
  value text NOT NULL,
  note text,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX app_settings_pkey ON public.app_settings USING btree (key);
CREATE POLICY "Anyone can read app settings" ON public.app_settings AS PERMISSIVE FOR SELECT TO anon, authenticated USING (true);

-- Table: public.app_waitlist
CREATE TABLE IF NOT EXISTS public.app_waitlist (
  id bigint NOT NULL,
  email text NOT NULL,
  platform text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.app_waitlist ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX app_waitlist_email_platform_key ON public.app_waitlist USING btree (email, platform);
CREATE UNIQUE INDEX app_waitlist_pkey ON public.app_waitlist USING btree (id);
CREATE POLICY "Anyone can join the app waitlist" ON public.app_waitlist AS PERMISSIVE FOR INSERT TO anon, authenticated WITH CHECK (true);

-- Table: public.campaigns
CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  channel text NOT NULL DEFAULT 'paid'::text,
  platform text,
  objective text,
  budget_cents bigint,
  daily_budget_cents bigint,
  target_cac_cents bigint,
  utm_campaign text,
  start_date date,
  end_date date,
  owner text,
  status text NOT NULL DEFAULT 'active'::text,
  creative_url text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX campaigns_pkey ON public.campaigns USING btree (id);
CREATE UNIQUE INDEX campaigns_utm_campaign_key ON public.campaigns USING btree (utm_campaign);

-- Table: public.case_passes
CREATE TABLE IF NOT EXISTS public.case_passes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL,
  user_id uuid NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  source text NOT NULL,
  ref text NOT NULL,
  amount_cents integer,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.case_passes ENABLE ROW LEVEL SECURITY;
CREATE INDEX case_passes_case ON public.case_passes USING btree (case_id);
CREATE UNIQUE INDEX case_passes_pkey ON public.case_passes USING btree (id);
CREATE UNIQUE INDEX case_passes_ref_key ON public.case_passes USING btree (ref);
CREATE INDEX case_passes_user ON public.case_passes USING btree (user_id);
CREATE POLICY "see own case passes" ON public.case_passes AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Table: public.case_shares
CREATE TABLE IF NOT EXISTS public.case_shares (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL,
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  helper_email text NOT NULL,
  helper_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  accepted_at timestamp with time zone
);
ALTER TABLE public.case_shares ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX case_shares_case_id_helper_email_key ON public.case_shares USING btree (case_id, helper_email);
CREATE INDEX case_shares_case_idx ON public.case_shares USING btree (case_id);
CREATE INDEX case_shares_helper_idx ON public.case_shares USING btree (helper_id);
CREATE INDEX case_shares_owner_idx ON public.case_shares USING btree (owner_id);
CREATE UNIQUE INDEX case_shares_pkey ON public.case_shares USING btree (id);
CREATE POLICY "helper leaves share" ON public.case_shares AS PERMISSIVE FOR DELETE TO authenticated USING ((helper_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "helper sees own shares" ON public.case_shares AS PERMISSIVE FOR SELECT TO authenticated USING ((helper_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "owner manages shares" ON public.case_shares AS PERMISSIVE FOR ALL TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid))) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) AND is_case_owner(case_id)));

-- Table: public.cases
CREATE TABLE IF NOT EXISTS public.cases (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  category text NOT NULL DEFAULT 'medical'::text,
  title text NOT NULL DEFAULT 'New case'::text,
  counterparty text,
  amount_at_stake numeric,
  status text NOT NULL DEFAULT 'your_move'::text,
  stage integer NOT NULL DEFAULT 1,
  received_date date,
  insured text,
  paid text,
  user_state text,
  summary text,
  findings jsonb NOT NULL DEFAULT '[]'::jsonb,
  potential_savings numeric,
  red_flag boolean NOT NULL DEFAULT false,
  red_flag_reason text,
  next_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  outcome_amount numeric,
  closed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  is_demo boolean NOT NULL DEFAULT false,
  last_payment_on date,
  pending_deadlines jsonb
);
ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX cases_pkey ON public.cases USING btree (id);
CREATE INDEX cases_user_id_idx ON public.cases USING btree (user_id);
CREATE POLICY "helpers select" ON public.cases AS PERMISSIVE FOR SELECT TO authenticated USING (is_case_helper(id));
CREATE POLICY "helpers update" ON public.cases AS PERMISSIVE FOR UPDATE TO authenticated USING (is_case_helper(id)) WITH CHECK (is_case_helper(id));
CREATE POLICY "own rows delete" ON public.cases AS PERMISSIVE FOR DELETE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows insert" ON public.cases AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows select" ON public.cases AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows update" ON public.cases AS PERMISSIVE FOR UPDATE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

-- Table: public.deadlines
CREATE TABLE IF NOT EXISTS public.deadlines (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL,
  user_id uuid NOT NULL,
  title text NOT NULL,
  due_date date NOT NULL,
  owner text NOT NULL DEFAULT 'you'::text,
  done boolean NOT NULL DEFAULT false,
  rule_note text,
  last_reminded_on date,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.deadlines ENABLE ROW LEVEL SECURITY;
CREATE INDEX deadlines_case_id_idx ON public.deadlines USING btree (case_id);
CREATE UNIQUE INDEX deadlines_pkey ON public.deadlines USING btree (id);
CREATE INDEX deadlines_user_due_idx ON public.deadlines USING btree (user_id, due_date) WHERE (NOT done);
CREATE POLICY "case rows delete" ON public.deadlines AS PERMISSIVE FOR DELETE TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows insert" ON public.deadlines AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (owns_case(case_id));
CREATE POLICY "case rows select" ON public.deadlines AS PERMISSIVE FOR SELECT TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows update" ON public.deadlines AS PERMISSIVE FOR UPDATE TO authenticated USING (owns_case(case_id)) WITH CHECK (owns_case(case_id));
CREATE POLICY "own rows delete" ON public.deadlines AS PERMISSIVE FOR DELETE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows insert" ON public.deadlines AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
CREATE POLICY "own rows select" ON public.deadlines AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows update" ON public.deadlines AS PERMISSIVE FOR UPDATE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));

-- Table: public.device_tokens
CREATE TABLE IF NOT EXISTS public.device_tokens (
  token text NOT NULL,
  user_id uuid NOT NULL,
  platform text NOT NULL DEFAULT 'ios'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  last_seen_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX device_tokens_pkey ON public.device_tokens USING btree (token);
CREATE INDEX device_tokens_user ON public.device_tokens USING btree (user_id);
CREATE POLICY "own device tokens" ON public.device_tokens AS PERMISSIVE FOR ALL TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

-- Table: public.documents
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'original'::text,
  storage_path text NOT NULL,
  file_name text,
  mime_type text,
  label text,
  analysis jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE INDEX documents_case_id_idx ON public.documents USING btree (case_id);
CREATE UNIQUE INDEX documents_pkey ON public.documents USING btree (id);
CREATE INDEX documents_user_id_idx ON public.documents USING btree (user_id);
CREATE POLICY "case rows delete" ON public.documents AS PERMISSIVE FOR DELETE TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows insert" ON public.documents AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (owns_case(case_id));
CREATE POLICY "case rows select" ON public.documents AS PERMISSIVE FOR SELECT TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows update" ON public.documents AS PERMISSIVE FOR UPDATE TO authenticated USING (owns_case(case_id)) WITH CHECK (owns_case(case_id));
CREATE POLICY "own rows delete" ON public.documents AS PERMISSIVE FOR DELETE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows insert" ON public.documents AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
CREATE POLICY "own rows select" ON public.documents AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows update" ON public.documents AS PERMISSIVE FOR UPDATE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));

-- Table: public.events
CREATE TABLE IF NOT EXISTS public.events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'event'::text,
  title text NOT NULL,
  detail text,
  happened_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE INDEX events_case_id_idx ON public.events USING btree (case_id, happened_at DESC);
CREATE UNIQUE INDEX events_pkey ON public.events USING btree (id);
CREATE INDEX events_user_id_idx ON public.events USING btree (user_id);
CREATE POLICY "case rows delete" ON public.events AS PERMISSIVE FOR DELETE TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows insert" ON public.events AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (owns_case(case_id));
CREATE POLICY "case rows select" ON public.events AS PERMISSIVE FOR SELECT TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows update" ON public.events AS PERMISSIVE FOR UPDATE TO authenticated USING (owns_case(case_id)) WITH CHECK (owns_case(case_id));
CREATE POLICY "own rows delete" ON public.events AS PERMISSIVE FOR DELETE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows insert" ON public.events AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
CREATE POLICY "own rows select" ON public.events AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows update" ON public.events AS PERMISSIVE FOR UPDATE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));

-- Table: public.letters
CREATE TABLE IF NOT EXISTS public.letters (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'dispute'::text,
  recipient text,
  subject text,
  body text NOT NULL DEFAULT ''::text,
  status text NOT NULL DEFAULT 'draft'::text,
  sent_at timestamp with time zone,
  sent_method text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.letters ENABLE ROW LEVEL SECURITY;
CREATE INDEX letters_case_id_idx ON public.letters USING btree (case_id);
CREATE UNIQUE INDEX letters_pkey ON public.letters USING btree (id);
CREATE INDEX letters_user_id_idx ON public.letters USING btree (user_id);
CREATE POLICY "case rows delete" ON public.letters AS PERMISSIVE FOR DELETE TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows insert" ON public.letters AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (owns_case(case_id));
CREATE POLICY "case rows select" ON public.letters AS PERMISSIVE FOR SELECT TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows update" ON public.letters AS PERMISSIVE FOR UPDATE TO authenticated USING (owns_case(case_id)) WITH CHECK (owns_case(case_id));
CREATE POLICY "own rows delete" ON public.letters AS PERMISSIVE FOR DELETE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows insert" ON public.letters AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));
CREATE POLICY "own rows select" ON public.letters AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own rows update" ON public.letters AS PERMISSIVE FOR UPDATE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND owns_case(case_id)));

-- Table: public.marketing_spend_daily
CREATE TABLE IF NOT EXISTS public.marketing_spend_daily (
  date date NOT NULL,
  platform text NOT NULL,
  campaign_key text NOT NULL DEFAULT ''::text,
  campaign_id uuid,
  spend_cents bigint NOT NULL DEFAULT 0,
  impressions bigint NOT NULL DEFAULT 0,
  clicks bigint NOT NULL DEFAULT 0,
  conversions bigint NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD'::text,
  source text NOT NULL DEFAULT 'csv'::text,
  imported_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.marketing_spend_daily ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX marketing_spend_daily_pkey ON public.marketing_spend_daily USING btree (date, platform, campaign_key);

-- Table: public.portfolio_goals
CREATE TABLE IF NOT EXISTS public.portfolio_goals (
  metric text NOT NULL,
  target numeric NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.portfolio_goals ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX portfolio_goals_pkey ON public.portfolio_goals USING btree (metric);

-- Table: public.portfolio_issues
CREATE TABLE IF NOT EXISTS public.portfolio_issues (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title text NOT NULL,
  details text,
  fix text,
  app text NOT NULL DEFAULT 'portfolio'::text,
  category text NOT NULL DEFAULT 'bug'::text,
  severity text NOT NULL DEFAULT 'medium'::text,
  status text NOT NULL DEFAULT 'open'::text,
  source text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  resolved_at timestamp with time zone
);
ALTER TABLE public.portfolio_issues ENABLE ROW LEVEL SECURITY;
CREATE INDEX portfolio_issues_created_idx ON public.portfolio_issues USING btree (created_at DESC);
CREATE UNIQUE INDEX portfolio_issues_pkey ON public.portfolio_issues USING btree (id);

-- Table: public.portfolio_messages
CREATE TABLE IF NOT EXISTS public.portfolio_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  topic text NOT NULL DEFAULT 'general'::text,
  app text,
  company text,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'new'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.portfolio_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX portfolio_messages_created_idx ON public.portfolio_messages USING btree (created_at DESC);
CREATE UNIQUE INDEX portfolio_messages_pkey ON public.portfolio_messages USING btree (id);

-- Table: public.portfolio_plan
CREATE TABLE IF NOT EXISTS public.portfolio_plan (
  id text NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.portfolio_plan ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX portfolio_plan_pkey ON public.portfolio_plan USING btree (id);

-- Table: public.product_events
CREATE TABLE IF NOT EXISTS public.product_events (
  id bigint NOT NULL,
  user_id uuid,
  name text NOT NULL,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.product_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX product_events_name_created ON public.product_events USING btree (name, created_at);
CREATE UNIQUE INDEX product_events_pkey ON public.product_events USING btree (id);
CREATE INDEX product_events_user ON public.product_events USING btree (user_id, created_at);

-- Table: public.profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid NOT NULL,
  full_name text,
  state text,
  remind_email boolean NOT NULL DEFAULT true,
  morning_briefing boolean NOT NULL DEFAULT true,
  plan text NOT NULL DEFAULT 'free'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  stripe_customer_id text,
  stripe_subscription_id text,
  plan_status text,
  current_period_end timestamp with time zone,
  is_admin boolean NOT NULL DEFAULT false,
  phone text,
  sms_opt_in boolean NOT NULL DEFAULT false,
  address_line1 text,
  address_line2 text,
  address_city text,
  address_state text,
  address_zip text,
  inbox_token text DEFAULT encode(gen_random_bytes(5), 'hex'::text),
  health_consent_at timestamp with time zone,
  sms_consent_at timestamp with time zone,
  renewal_consent_at timestamp with time zone,
  renewal_consent_text text,
  language text NOT NULL DEFAULT 'en'::text,
  referral_code text DEFAULT lower(substr(encode(gen_random_bytes(6), 'hex'::text), 1, 8)),
  referred_by uuid,
  referral_rewarded_at timestamp with time zone,
  referral_credit_months integer NOT NULL DEFAULT 0,
  welcome_sent_at timestamp with time zone,
  billing_source text,
  apple_original_transaction_id text,
  apple_signed_at timestamp with time zone,
  google_purchase_token text,
  google_signed_at timestamp with time zone,
  last_seen_at timestamp with time zone,
  signup_source text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  referrer text,
  landing_page text,
  click_ids jsonb,
  attributed_at timestamp with time zone,
  plan_interval text
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX profiles_apple_otx ON public.profiles USING btree (apple_original_transaction_id) WHERE (apple_original_transaction_id IS NOT NULL);
CREATE UNIQUE INDEX profiles_inbox_token_key ON public.profiles USING btree (inbox_token);
CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id);
CREATE UNIQUE INDEX profiles_referral_code_key ON public.profiles USING btree (referral_code);
CREATE INDEX profiles_referred_by_idx ON public.profiles USING btree (referred_by);
CREATE UNIQUE INDEX profiles_stripe_customer_idx ON public.profiles USING btree (stripe_customer_id) WHERE (stripe_customer_id IS NOT NULL);
CREATE POLICY "own profile insert" ON public.profiles AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own profile select" ON public.profiles AS PERMISSIVE FOR SELECT TO authenticated USING ((id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "own profile update" ON public.profiles AS PERMISSIVE FOR UPDATE TO authenticated USING ((id = ( SELECT auth.uid() AS uid))) WITH CHECK ((id = ( SELECT auth.uid() AS uid)));

-- Table: public.push_subscriptions
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamp with time zone DEFAULT now()
);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX push_subscriptions_endpoint_key ON public.push_subscriptions USING btree (endpoint);
CREATE UNIQUE INDEX push_subscriptions_pkey ON public.push_subscriptions USING btree (id);
CREATE INDEX push_subscriptions_user_id_idx ON public.push_subscriptions USING btree (user_id);
CREATE POLICY "Own push subscriptions: delete" ON public.push_subscriptions AS PERMISSIVE FOR DELETE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Own push subscriptions: insert" ON public.push_subscriptions AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Own push subscriptions: select" ON public.push_subscriptions AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Own push subscriptions: update" ON public.push_subscriptions AS PERMISSIVE FOR UPDATE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

-- Table: public.roadmap_items
CREATE TABLE IF NOT EXISTS public.roadmap_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title text NOT NULL,
  detail text,
  lane text NOT NULL DEFAULT 'next'::text,
  priority text NOT NULL DEFAULT 'normal'::text,
  area text,
  sort integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  done_at timestamp with time zone,
  target_on date,
  blocked_reason text,
  declined_reason text
);
ALTER TABLE public.roadmap_items ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX roadmap_items_pkey ON public.roadmap_items USING btree (id);

-- Table: public.sends
CREATE TABLE IF NOT EXISTS public.sends (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  case_id uuid NOT NULL,
  letter_id uuid NOT NULL,
  method text NOT NULL,
  to_name text,
  to_address jsonb,
  fax_number text,
  status text NOT NULL DEFAULT 'pending_payment'::text,
  provider_id text,
  stripe_session text,
  price_cents integer,
  error text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.sends ENABLE ROW LEVEL SECURITY;
CREATE INDEX sends_case_idx ON public.sends USING btree (case_id);
CREATE INDEX sends_letter_idx ON public.sends USING btree (letter_id);
CREATE UNIQUE INDEX sends_pkey ON public.sends USING btree (id);
CREATE INDEX sends_user_idx ON public.sends USING btree (user_id);
CREATE POLICY "case rows insert" ON public.sends AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (owns_case(case_id));
CREATE POLICY "case rows select" ON public.sends AS PERMISSIVE FOR SELECT TO authenticated USING (owns_case(case_id));
CREATE POLICY "case rows update" ON public.sends AS PERMISSIVE FOR UPDATE TO authenticated USING (owns_case(case_id)) WITH CHECK (owns_case(case_id));

-- Table: public.seo_daily_snapshots
CREATE TABLE IF NOT EXISTS public.seo_daily_snapshots (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  site_slug text NOT NULL,
  snapshot_date date NOT NULL,
  sessions integer,
  users integer,
  organic_sessions integer,
  engagement_rate numeric,
  clicks integer,
  impressions integer,
  ctr numeric,
  avg_position numeric,
  sitemap_urls_submitted integer,
  sitemap_errors integer,
  audit_score integer,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.seo_daily_snapshots ENABLE ROW LEVEL SECURITY;
CREATE INDEX seo_daily_snapshots_date_idx ON public.seo_daily_snapshots USING btree (snapshot_date DESC, site_slug);
CREATE UNIQUE INDEX seo_daily_snapshots_pkey ON public.seo_daily_snapshots USING btree (id);
CREATE UNIQUE INDEX seo_daily_snapshots_site_slug_snapshot_date_key ON public.seo_daily_snapshots USING btree (site_slug, snapshot_date);

-- Table: public.seo_page_edits
CREATE TABLE IF NOT EXISTS public.seo_page_edits (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  site_slug text NOT NULL,
  page_url text NOT NULL,
  edited_at timestamp with time zone NOT NULL DEFAULT now(),
  edit_type text NOT NULL,
  summary text NOT NULL,
  rationale text,
  pr_url text,
  commit_sha text,
  settle_until date,
  outcome_notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.seo_page_edits ENABLE ROW LEVEL SECURITY;
CREATE INDEX seo_page_edits_edited_idx ON public.seo_page_edits USING btree (edited_at DESC, site_slug);
CREATE UNIQUE INDEX seo_page_edits_pkey ON public.seo_page_edits USING btree (id);

-- Table: public.seo_sites
CREATE TABLE IF NOT EXISTS public.seo_sites (
  slug text NOT NULL,
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'paused'::text,
  is_pilot boolean NOT NULL DEFAULT false,
  ga4_property_id text NOT NULL,
  gsc_site_url text NOT NULL,
  notes text,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.seo_sites ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX seo_sites_pkey ON public.seo_sites USING btree (slug);

-- Table: public.support_messages
CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,
  from_staff boolean NOT NULL DEFAULT false,
  author_id uuid,
  body text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  external_id text
);
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX support_messages_author_idx ON public.support_messages USING btree (author_id);
CREATE UNIQUE INDEX support_messages_external_id_key ON public.support_messages USING btree (external_id);
CREATE UNIQUE INDEX support_messages_pkey ON public.support_messages USING btree (id);
CREATE INDEX support_messages_ticket_idx ON public.support_messages USING btree (ticket_id, created_at);
CREATE POLICY "own ticket messages" ON public.support_messages AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM support_tickets t
  WHERE ((t.id = support_messages.ticket_id) AND (t.user_id = ( SELECT auth.uid() AS uid))))));

-- Table: public.support_tickets
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number bigint NOT NULL,
  user_id uuid,
  email text NOT NULL,
  name text,
  topic text NOT NULL DEFAULT 'other'::text,
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'open'::text,
  platform text NOT NULL DEFAULT 'web'::text,
  page text,
  case_id uuid,
  guest_token text,
  user_unread boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  last_message_at timestamp with time zone NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'form'::text
);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
CREATE INDEX support_tickets_case_idx ON public.support_tickets USING btree (case_id);
CREATE INDEX support_tickets_email_idx ON public.support_tickets USING btree (lower(email), created_at DESC);
CREATE UNIQUE INDEX support_tickets_guest_token_key ON public.support_tickets USING btree (guest_token);
CREATE UNIQUE INDEX support_tickets_number_key ON public.support_tickets USING btree (number);
CREATE UNIQUE INDEX support_tickets_pkey ON public.support_tickets USING btree (id);
CREATE INDEX support_tickets_status_idx ON public.support_tickets USING btree (status, last_message_at DESC);
CREATE INDEX support_tickets_user_idx ON public.support_tickets USING btree (user_id, last_message_at DESC);
CREATE POLICY "own tickets" ON public.support_tickets AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Table: public.wins
CREATE TABLE IF NOT EXISTS public.wins (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  case_id uuid NOT NULL,
  category text NOT NULL,
  amount numeric,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.wins ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX wins_case_id_key ON public.wins USING btree (case_id);
CREATE UNIQUE INDEX wins_pkey ON public.wins USING btree (id);
CREATE INDEX wins_user_idx ON public.wins USING btree (user_id);
CREATE POLICY "Share your own win" ON public.wins AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND owns_case(case_id)));
CREATE POLICY "Unshare your own win" ON public.wins AS PERMISSIVE FOR DELETE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Wins are public" ON public.wins AS PERMISSIVE FOR SELECT TO anon, authenticated USING (true);

-- Public RPC & helper function inventory:
--   public.admin_activation()
--   public.admin_ai_costs()
--   public.admin_audit_recent(p_limit integer)
--   public.admin_campaign_save(p jsonb)
--   public.admin_db_stats()
--   public.admin_import_spend(p_rows jsonb)
--   public.admin_log(p_action text, p_target_type text, p_target_id text, p_before jsonb, p_after jsonb, p_reason text, p_ip text)
--   public.admin_marketing(p_days integer)
--   public.admin_overview()
--   public.admin_team()
--   public.admin_team_remove(p_user uuid, p_reason text)
--   public.admin_team_set(p_email text, p_role text, p_reason text)
--   public.admin_whoami()
--   public.billing_apply(p_secret text, p_user uuid, p_customer text, p_subscription text, p_status text, p_period_end timestamp with time zone, p_interval text)
--   public.billing_apply_apple(p_secret text, p_user uuid, p_original_tx text, p_status text, p_period_end timestamp with time zone)
--   public.billing_apply_apple(p_secret text, p_user uuid, p_original_tx text, p_status text, p_period_end timestamp with time zone, p_signed_at timestamp with time zone, p_interval text)
--   public.billing_apply_google(p_secret text, p_user uuid, p_token text, p_status text, p_period_end timestamp with time zone, p_signed_at timestamp with time zone, p_interval text)
--   public.case_folder_ok(p_name text)
--   public.case_pass_active(p_case uuid)
--   public.case_premium(p_case uuid)
--   public.claim_case_shares()
--   public.claim_device_token(p_token text, p_platform text)
--   public.claim_referral(p_code text)
--   public.consume_ai_quota(p_kind text, p_limit integer)
--   public.cron_daily_metrics(p_secret text)
--   public.cron_mark_reminded(p_secret text, p_ids uuid[])
--   public.cron_push_prune(p_secret text, p_user uuid, p_sub_ids uuid[], p_tokens text[])
--   public.cron_push_targets(p_secret text, p_user uuid)
--   public.cron_release_stuck_scans(p_secret text)
--   public.cron_reminder_batch(p_secret text)
--   public.cron_uptime_tick(p_secret text)
--   public.delete_my_account()
--   public.enforce_free_case_limit()
--   public.grant_case_pass(p_secret text, p_user uuid, p_case uuid, p_ref text, p_source text, p_days integer, p_amount integer)
--   public.guard_case_insert()
--   public.guard_send()
--   public.guard_share_insert()
--   public.guard_win_insert()
--   public.handle_new_user()
--   public.is_case_helper(p_case uuid)
--   public.is_case_owner(p_case uuid)
--   public.owns_case(p_case uuid)
--   public.record_attribution(p jsonb)
--   public.referral_bank_month(p_secret text, p_user uuid, p_delta integer)
--   public.referral_reward(p_secret text, p_user uuid)
--   public.revoke_case_pass(p_secret text, p_ref text)
--   public.save_apple_refresh_token(p_token text, p_client_id text)
--   public.send_set_status(p_secret text, p_id uuid, p_status text, p_provider text, p_error text)
--   public.set_case_owner()
--   public.set_health_consent(p_on boolean)
--   public.set_renewal_consent(p_text text)
--   public.set_sms_consent(p_on boolean, p_keep boolean)
--   public.stripe_event_done(p_secret text, p_id text, p_type text)
--   public.stripe_event_seen(p_secret text, p_id text)
--   public.support_admin_list(p_status text)
--   public.support_admin_thread(p_ticket uuid)
--   public.support_create(p_subject text, p_message text, p_topic text, p_platform text, p_page text, p_case_id uuid, p_email text, p_name text)
--   public.support_guest_thread(p_token text)
--   public.support_inbound(p_secret text, p_email_id text, p_from_email text, p_from_name text, p_subject text, p_body text, p_to text)
--   public.support_mark_read(p_ticket uuid)
--   public.support_reply(p_ticket uuid, p_body text, p_token text)
--   public.support_set_status(p_ticket uuid, p_status text, p_token text)
--   public.take_apple_refresh_token()
--   public.touch_last_seen()
--   public.touch_updated_at()
--   public.unlock_case_deadlines(p_case uuid)
--   public.uptime_status()
