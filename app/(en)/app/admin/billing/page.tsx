import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { BILLING_VIEW_ROLES } from "@/lib/adminNav";
import { formatDay, moneyCents } from "@/lib/adminFormat";
import { PRICES, CASE_PASS } from "@/lib/planRules";
import { stripeConfigured } from "@/lib/stripe";
import { Empty, Kpi, LoadError, MissingMigration, PageHead, Pill, WaitingOn } from "@/components/admin/AdminBits";

export const metadata: Metadata = { title: "Billing and revenue", robots: { index: false } };
export const dynamic = "force-dynamic";

type Billing = {
  premium: number; trialing: number; past_due: number; canceled: number; monthly: number; yearly: number;
  stripe: number; apple: number; google: number; case_passes_active: number; mrr_cents: number;
  past_due_users: { id: string; email: string; full_name: string | null; plan_status: string; billing_source: string | null; current_period_end: string | null }[];
  recent_passes: { id: string; email: string; case_id: string; source: string; amount_cents: number | null; expires_at: string; revoked_at: string | null }[];
};

export default async function BillingPage() {
  const { supabase } = await requireAdminPage(BILLING_VIEW_ROLES);
  const data = await adminRpc<Billing>(supabase, "admin_billing_overview");
  return (
    <div className="admin-stack">
      <PageHead title="Billing and revenue" purpose="Plans, trials, failed payments, case passes, and where people paid." />
      {!stripeConfigured() ? <WaitingOn what="Stripe secret key" who="owner" /> : null}
      {!process.env.APPLE_APP_ID ? <WaitingOn what="Apple App Store numeric app id for production receipts" who="owner" /> : null}
      {data.missing ? <MissingMigration /> : null}
      {data.error && !data.missing ? <LoadError what="billing" retryHref="/app/admin/billing" /> : null}
      {data.data ? (
        <>
          <div className="admin-kpis">
            <Kpi label="Estimated MRR" value={moneyCents(data.data.mrr_cents)} sub="Yearly plans counted as one twelfth" />
            <Kpi label="Premium" value={String(data.data.premium)} sub={`${data.data.trialing} on trial`} />
            <Kpi label="Past due" value={String(data.data.past_due)} />
            <Kpi label="Active case passes" value={String(data.data.case_passes_active)} />
          </div>
          <section className="admin-card">
            <h2>Plans and prices</h2>
            <p>Premium {PRICES.monthly.label} a month or {PRICES.yearly.label} a year. Case pass {CASE_PASS.label} for {CASE_PASS.days} days.</p>
            <p className="admin-muted">Prices live in the app code. Changing live prices needs the owner and is not done from this screen.</p>
            <p>Paid through Stripe: {data.data.stripe}. Apple: {data.data.apple}. Google: {data.data.google}.</p>
            <WaitingOn what="discount codes in Stripe" who="owner, after Stripe is connected" />
          </section>
          <section className="admin-card">
            <h2>Past due</h2>
            {data.data.past_due_users.length ? data.data.past_due_users.map((u) => (
              <div key={u.id} className="admin-row" style={{ justifyContent: "space-between", padding: "8px 0" }}>
                <a href={`/app/admin/users?id=${u.id}`}>{u.full_name || u.email}</a>
                <Pill status="past_due">{u.plan_status}</Pill>
              </div>
            )) : <Empty>No past due subscriptions.</Empty>}
          </section>
          <section className="admin-card">
            <h2>Recent case passes</h2>
            {data.data.recent_passes.length ? data.data.recent_passes.map((p) => (
              <div key={p.id} className="admin-row" style={{ justifyContent: "space-between", padding: "8px 0" }}>
                <a href={`/app/admin/cases?id=${p.case_id}`}>{p.email}</a>
                <span>{p.source} · {moneyCents(p.amount_cents)} · ends {formatDay(p.expires_at)}</span>
              </div>
            )) : <Empty>No case passes yet.</Empty>}
          </section>
        </>
      ) : null}
    </div>
  );
}
