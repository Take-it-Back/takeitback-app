/** Local screenshot and layout preview. Impossible on Vercel, in production, or on a live host. */
export function isAdminLocalPreview(): boolean {
  if (process.env.ADMIN_LOCAL_PREVIEW !== "1") return false;
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) return false;
  const site = `${process.env.NEXT_PUBLIC_SITE_URL || ""} ${process.env.VERCEL_URL || ""}`;
  if (/takeitback\.app|vercel\.app/i.test(site) && String(process.env.NODE_ENV) === "production") return false;
  return true;
}

export const PREVIEW_ADMIN = {
  role: "owner" as const,
  email: "owner@takeitback.local",
};

const now = "2026-12-28T18:25:00.000Z";

export const previewSeed = {
  badges: { open_support: 2, needs_help: 1, stuck: 1, past_due: 1, errors_7d: 3, privacy_open: 1 },
  overview: {
    totals: {
      users: 8, premium: 2, trialing: 0, cases: 11, cases_30d: 4, open_cases: 10, needs_help: 1,
      letters: 13, letters_sent: 4, taken_back: 1340, in_play: 21734.44, ai_24h: 6, ai_7d: 18, ai_failed_7d: 3, stuck: 1, errors_7d: 3,
    },
    funnel: { signed_up: 8, scanned: 3, wrote_letter: 3, sent_letter: 1, premium: 2 },
    by_category: { medical: 5, insurance: 2, landlord: 2, debt: 2 },
  },
  users: [
    { id: "11111111-1111-4111-8111-111111111111", email: "maria@example.com", full_name: "Maria Lopez", plan: "premium", plan_status: "active", plan_interval: "year", billing_source: "stripe", current_period_end: "2027-12-01T00:00:00.000Z", stripe_customer_id: "cus_preview", stripe_subscription_id: "sub_preview", created_at: "2026-11-02T15:00:00.000Z", last_sign_in_at: now, state: "TX", suspended_at: null, cases_count: 3, letters_sent: 2 },
    { id: "22222222-2222-4222-8222-222222222222", email: "james@example.com", full_name: "James Chen", plan: "free", plan_status: null, plan_interval: null, billing_source: null, current_period_end: null, stripe_customer_id: null, stripe_subscription_id: null, created_at: "2026-12-10T15:00:00.000Z", last_sign_in_at: "2026-12-27T12:00:00.000Z", state: "CA", suspended_at: null, cases_count: 2, letters_sent: 1 },
    { id: "33333333-3333-4333-8333-333333333333", email: "ZZ test preview@example.com", full_name: "ZZ Test", plan: "free", plan_status: null, plan_interval: null, billing_source: null, current_period_end: null, stripe_customer_id: null, stripe_subscription_id: null, created_at: "2026-12-20T15:00:00.000Z", last_sign_in_at: null, state: "NY", suspended_at: null, cases_count: 0, letters_sent: 0 },
  ],
  cases: [
    { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", user_id: "11111111-1111-4111-8111-111111111111", email: "maria@example.com", category: "medical", status: "needs_help", title: "Riverside Medical ER bill", user_state: "TX", amount_at_stake: 1840, created_at: "2026-12-20T15:00:00.000Z", updated_at: now, red_flag: true, stuck: false },
    { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", user_id: "22222222-2222-4222-8222-222222222222", email: "james@example.com", category: "landlord", status: "analyzing", title: "Sunset Properties deposit", user_state: "CA", amount_at_stake: 2200, created_at: "2026-12-27T15:00:00.000Z", updated_at: "2026-12-27T15:10:00.000Z", red_flag: false, stuck: true },
    { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", user_id: "11111111-1111-4111-8111-111111111111", email: "maria@example.com", category: "debt", status: "waiting", title: "Midland collection letter", user_state: "TX", amount_at_stake: 640, created_at: "2026-12-12T15:00:00.000Z", updated_at: "2026-12-21T15:00:00.000Z", red_flag: false, stuck: false },
  ],
  letters: [
    { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", case_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", user_id: "11111111-1111-4111-8111-111111111111", email: "maria@example.com", kind: "dispute", recipient: "Riverside Medical", subject: "Itemized bill request", status: "sent", sent_at: "2026-12-21T16:00:00.000Z", sent_method: "mail", created_at: "2026-12-20T18:00:00.000Z" },
    { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", case_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", user_id: "11111111-1111-4111-8111-111111111111", email: "maria@example.com", kind: "validation", recipient: "Midland Credit", subject: "Debt validation", status: "draft", sent_at: null, sent_method: null, created_at: "2026-12-13T18:00:00.000Z" },
  ],
  sends: [
    { id: "ffffffff-ffff-4fff-8fff-ffffffffffff", case_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", letter_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", user_id: "11111111-1111-4111-8111-111111111111", email: "maria@example.com", method: "mail", status: "sent", price_cents: 899, to_name: "Riverside Medical", error: null, created_at: "2026-12-21T16:05:00.000Z", updated_at: "2026-12-22T10:00:00.000Z" },
    { id: "abababab-abab-4aba-8aba-abababababab", case_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", letter_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", user_id: "11111111-1111-4111-8111-111111111111", email: "maria@example.com", method: "fax", status: "failed", price_cents: 199, to_name: "Midland Credit", error: "Fax line busy", created_at: "2026-12-22T16:05:00.000Z", updated_at: "2026-12-22T16:10:00.000Z" },
  ],
  tickets: [
    { id: "99999999-9999-4999-8999-999999999999", number: 1042, email: "maria@example.com", name: "Maria Lopez", topic: "scan", subject: "My scan is stuck", status: "open", platform: "ios", signed_in: true, last_message_at: now, last_body: "It still says reading.", last_from_staff: false, messages: 1 },
    { id: "88888888-8888-4888-8888-888888888888", number: 1043, email: "james@example.com", name: "James Chen", topic: "privacy", subject: "Please delete my account", status: "open", platform: "web", signed_in: true, last_message_at: "2026-12-27T18:00:00.000Z", last_body: "I want my data deleted.", last_from_staff: false, messages: 1 },
  ],
  billing: {
    premium: 2, trialing: 0, past_due: 1, canceled: 0, monthly: 1, yearly: 1, stripe: 1, apple: 1, google: 0,
    case_passes_active: 1, mrr_cents: 1991,
    past_due_users: [{ id: "44444444-4444-4444-8444-444444444444", email: "pat@example.com", full_name: "Pat Nguyen", plan_status: "past_due", billing_source: "stripe", current_period_end: "2026-12-20T00:00:00.000Z" }],
    recent_passes: [{ id: "77777777-7777-4777-8777-777777777777", user_id: "22222222-2222-4222-8222-222222222222", email: "james@example.com", case_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", source: "stripe", amount_cents: 2499, expires_at: "2027-02-25T00:00:00.000Z", revoked_at: null, created_at: "2026-12-27T16:00:00.000Z" }],
  },
  health: {
    ai_failures: [{ area: "analyze", message: "The document reader timed out", n: 2, last_at: now }, { area: "letter", message: "Letter draft came back empty", n: 1, last_at: "2026-12-26T12:00:00.000Z" }],
    other_errors: [{ area: "billing", message: "Stripe webhook signature missing", n: 1, last_at: "2026-12-25T12:00:00.000Z" }],
    stuck: [{ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", category: "landlord", updated_at: "2026-12-27T15:10:00.000Z" }],
    errors_24h: 1, errors_7d: 3, ai_24h: 6,
  },
  audit: [
    { id: 1, at: now, admin_email: "owner@takeitback.local", action: "billing_extend", target_type: "user", target_id: "11111111-1111-4111-8111-111111111111", reason: "Goodwill extension after a stuck scan" },
  ],
  roadmap: [
    { id: "r1", title: "Lawyer review of state rules", detail: "Waiting on counsel before treating rules as reviewed.", lane: "now", priority: "critical", area: "Legal", sort: 1, target_on: null, blocked_reason: "Waiting on lawyer review", declined_reason: null, done_at: null },
    { id: "r2", title: "Turn on live Stripe", detail: "Test mode until live keys are added.", lane: "next", priority: "high", area: "Billing", sort: 2, target_on: null, blocked_reason: "Waiting on live Stripe keys", declined_reason: null, done_at: null },
  ],
  settings: [
    { key: "min_supported_version_ios", value: "0.0.0", note: "Oldest iPhone app version still allowed.", updated_at: now },
    { key: "min_supported_version_android", value: "0.0.0", note: "Oldest Android app version still allowed.", updated_at: now },
  ],
  team: [
    { user_id: "00000000-0000-4000-8000-000000000000", email: "owner@takeitback.local", role: "owner", added: "2026-11-01T00:00:00.000Z", last_sign_in: now, mfa: false },
  ],
  waitlist: [{ id: 1, email: "wait@example.com", platform: "ios", created_at: now }],
  leads: [{ id: "l1", name: "Alex Rivera", email: "alex@example.com", company: "Help desk", stage: "new", source: "site", budget: null, timeline: null, notes: null, created_at: now, updated_at: now }],
  emails: [{ id: 1, created_at: now, to_email: "maria@example.com", subject: "Welcome to Take it back", provider_id: "re_preview", status: "sent", error: null }],
  announcements: [{ id: "a1", title: "Holiday support hours", body: "We reply within one business day.", level: "info", active: true, created_at: now, updated_at: now }],
  retention: [{ cohort_week: "2026-12-21", signups: 3, activated_7d: 1, active_w1: 1, active_w2: 0, active_w4: 0, paid: 1 }],
  compliance: { total_users: 8, health_consented: 6, sms_consented: 2, data_tickets_open: 1, data_tickets_closed: 0, recent_data_tickets: [{ id: "88888888-8888-4888-8888-888888888888", number: 1043, email: "james@example.com", topic: "privacy", subject: "Please delete my account", status: "open", created_at: "2026-12-27T18:00:00.000Z" }], recent_compliance_audit: [] },
};
