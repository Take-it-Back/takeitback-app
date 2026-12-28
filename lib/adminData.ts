import "server-only";
import { isAdminLocalPreview, previewSeed } from "@/lib/adminPreview";
import type { createClient } from "@/lib/supabase/server";

type Sb = Awaited<ReturnType<typeof createClient>>;

export type RpcResult<T> = { data: T | null; error: string | null; missing: boolean };

function missingFn(message: string | undefined) {
  return Boolean(message && /could not find the function|schema cache|does not exist/i.test(message));
}

export async function adminRpc<T>(supabase: Sb | null, fn: string, args: Record<string, unknown> = {}): Promise<RpcResult<T>> {
  if (isAdminLocalPreview()) return { data: previewFor(fn, args) as T, error: null, missing: false };
  if (!supabase) return { data: null, error: "Admin data is unavailable.", missing: false };
  const { data, error } = await (supabase as unknown as { rpc: (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> }).rpc(fn, args);
  if (error) return { data: null, error: error.message, missing: missingFn(error.message) };
  return { data: data as T, error: null, missing: false };
}

function previewFor(fn: string, args: Record<string, unknown>): unknown {
  switch (fn) {
    case "admin_overview":
      return { ...previewSeed.overview, users: previewSeed.users, recent_cases: previewSeed.cases, ai_failures: previewSeed.health.ai_failures, stuck_cases: previewSeed.health.stuck, errors: previewSeed.health.other_errors };
    case "admin_ai_costs":
      return [{ kind: "analyze", calls: 12, avg_in: 1800, avg_out: 400, model: "preview" }];
    case "admin_badges":
      return previewSeed.badges;
    case "admin_list_users":
    case "admin_list_users_page": {
      const q = String(args.p_search || "").toLowerCase();
      const include = Boolean(args.p_include_test);
      const rows = previewSeed.users.filter((u) => (include || !u.email.toLowerCase().includes("zz test")) && (!q || u.email.includes(q) || (u.full_name || "").toLowerCase().includes(q)));
      return fn === "admin_list_users" ? rows : { total: rows.length, rows };
    }
    case "admin_user_detail": {
      const user = previewSeed.users.find((u) => u.id === args.p_user) || previewSeed.users[0];
      return { user, cases: previewSeed.cases.filter((c) => c.user_id === user.id), passes: previewSeed.billing.recent_passes.filter((p) => p.user_id === user.id), tickets: previewSeed.tickets.filter((t) => t.email === user.email), notes: [], audit: previewSeed.audit };
    }
    case "admin_list_cases": {
      const q = String(args.p_search || "").toLowerCase();
      const cat = String(args.p_category || "all");
      const status = String(args.p_status || "all");
      const rows = previewSeed.cases.filter((c) => (cat === "all" || c.category === cat) && (status === "all" || c.status === status || (status === "stuck" && c.stuck) || (status === "open" && !["won", "settled", "closed"].includes(c.status))) && (!q || c.title.toLowerCase().includes(q) || c.email.includes(q) || c.id.startsWith(q)));
      return { total: rows.length, rows };
    }
    case "admin_case_detail": {
      const c = previewSeed.cases.find((x) => x.id === args.p_case) || previewSeed.cases[0];
      return {
        case: { ...c, full_name: "Maria Lopez", counterparty: "Riverside Medical", summary: "Possible duplicate ER charges.", outcome_amount: null, red_flag_reason: c.red_flag ? "Balance looks higher than the itemized lines." : null, closed_at: null },
        deadlines: [{ id: "d1", title: "Send dispute letter", due_date: "2026-12-30", owner: "you", done: false, rule_note: "Plain language default, waiting on lawyer review." }],
        letters: previewSeed.letters.filter((l) => l.case_id === c.id),
        sends: previewSeed.sends.filter((s) => s.case_id === c.id),
        documents: [{ id: "doc1", kind: "bill", label: "ER statement", file_name: "er-bill.pdf", mime_type: "application/pdf", created_at: c.created_at }],
        notes: [],
      };
    }
    case "admin_list_letters":
      return { total: previewSeed.letters.length, rows: previewSeed.letters };
    case "admin_letter_detail":
      return { ...previewSeed.letters[0], body: "Please send an itemized bill and pause collection while this is reviewed." };
    case "admin_list_sends":
      const status = String(args.p_status || "all");
      const rows = previewSeed.sends.filter((s) => status === "all" || s.status === status);
      return { total: rows.length, rows };
    case "admin_billing_overview":
      return previewSeed.billing;
    case "admin_health":
      return previewSeed.health;
    case "admin_audit_list":
    case "admin_audit_recent":
      return fn === "admin_audit_recent" ? previewSeed.audit : { total: previewSeed.audit.length, rows: previewSeed.audit };
    case "admin_roadmap_list":
      return previewSeed.roadmap;
    case "admin_settings_list":
      return previewSeed.settings;
    case "admin_team":
      return previewSeed.team;
    case "admin_waitlist":
      return previewSeed.waitlist;
    case "admin_agency_leads":
      return previewSeed.leads;
    case "admin_email_log_legacy":
      return previewSeed.emails;
    case "admin_announcements":
      return previewSeed.announcements;
    case "admin_retention_cohorts":
      return previewSeed.retention;
    case "admin_compliance_overview":
      return previewSeed.compliance;
    case "admin_marketing":
      return { from: "2026-11-28", channels: [{ channel: "direct", signups: 5, activated: 2, trials: 0, paid: 1 }], daily: [{ date: "2026-12-27", signups: 1, trials: 0, spend_cents: 0, active: 2 }], campaigns: [], spend: [], attributed_share: 40, new_paying: 1, campaign_list: [] };
    case "support_admin_list":
      return { counts: { open: 2, waiting: 0, closed: 0 }, tickets: previewSeed.tickets };
    case "support_admin_thread": {
      const t = previewSeed.tickets.find((x) => x.id === args.p_ticket) || previewSeed.tickets[0];
      return { ...t, page: "/app/scan", case_id: previewSeed.cases[0].id, plan: "premium", created_at: t.last_message_at, messages: [{ id: "m1", from_staff: false, body: t.last_body, created_at: t.last_message_at }] };
    }
    case "admin_search":
      return { users: previewSeed.users.slice(0, 2), cases: previewSeed.cases.slice(0, 2), tickets: previewSeed.tickets };
    case "uptime_status":
      return { checked_at: "2026-12-28T18:25:00.000Z", parts: [{ name: "Website", up: true, uptime_24h: 100, uptime_30d: 99.9 }, { name: "App", up: true, uptime_24h: 100, uptime_30d: 99.8 }, { name: "Admin", up: true, uptime_24h: 100, uptime_30d: 100 }], incidents: [] };
    case "admin_job_runs":
      return { runs: [{ job: "uptime", source: "cron", started_at: "2026-12-28T18:25:00.000Z", finished_at: "2026-12-28T18:25:00.000Z", ok: true, error: null }], pg_cron: [{ name: "takeitback-daily-metrics", schedule: "30 1 * * *", active: true }] };
    case "admin_review_notes":
      return [{ at: "2026-12-28T18:25:00.000Z", admin_email: "owner@takeitback.local", reason: "Counsel is reviewing the deposit table." }];
    case "admin_email_log":
      return { total: previewSeed.emails.length, rows: previewSeed.emails };
    default:
      return null;
  }
}
