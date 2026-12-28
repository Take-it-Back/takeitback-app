import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { BILLING_VIEW_ROLES } from "@/lib/adminNav";
import { formatDay, moneyCents } from "@/lib/adminFormat";
import { PRICES, CASE_PASS } from "@/lib/planRules";
import { readIntegrations } from "@/lib/adminOps";
import { ActionRow, Empty, Kpi, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import { IntegrationWait } from "@/components/admin/IntegrationWait";
import ActionForm from "@/components/admin/ActionForm";
import { revokeCasePassAction } from "../actions";

export const metadata: Metadata = { title: "Billing and revenue", robots: { index: false } };
export const dynamic = "force-dynamic";

type Billing = {
  premium: number; trialing: number; past_due: number; canceled: number; monthly: number; yearly: number;
  stripe: number; apple: number; google: number; comped?: number; case_passes_active: number; mrr_cents: number;
  past_due_users: { id: string; email: string; full_name: string | null; plan_status: string; billing_source: string | null; current_period_end: string | null }[];
  recent_passes: { id: string; user_id: string; email: string; case_id: string; source: string; ref?: string; amount_cents: number | null; expires_at: string; revoked_at: string | null }[];
};

export default async function BillingPage() {
  const { supabase, role } = await requireAdminPage(BILLING_VIEW_ROLES);
  const data = await adminRpc<Billing>(supabase, "admin_billing_overview");
  const integrations = await readIntegrations();
  const canWrite = role === "owner" || role === "admin";
  return (
    <div className="admin-stack">
      <PageHead title="Billing and revenue" purpose="Plans, trials, failed payments, case passes, and where people paid." />
      <IntegrationWait status={integrations} keys={["stripe", "apple"]} />
      {data.missing ? <MissingMigration /> : null}
      {data.error && !data.missing ? <LoadError what="billing" retryHref="/app/admin/billing" /> : null}
      {data.data ? (
        <>
          <div className="admin-kpis">
            <Kpi label="MRR from paid plans" value={moneyCents(data.data.mrr_cents)} sub="Active paid subscriptions only. Yearly counted as one twelfth." />
            <Kpi label="Premium" value={String(data.data.premium)} sub={`${data.data.trialing} on trial`} />
            <Kpi label="Comped accounts" value={String(data.data.comped ?? 0)} sub="Premium without a store payment" />
            <Kpi label="Past due" value={String(data.data.past_due)} />
          </div>
          <section className="admin-card">
            <h2>Plans and prices</h2>
            <p>Premium {PRICES.monthly.label} a month or {PRICES.yearly.label} a year. Case pass {CASE_PASS.label} for {CASE_PASS.days} days.</p>
            <p>Paid through Stripe: {data.data.stripe}. Apple: {data.data.apple}. Google: {data.data.google}.</p>
          </section>
          <section className="admin-card">
            <h2>Past due</h2>
            {data.data.past_due_users.length ? data.data.past_due_users.map((u) => (
              <div key={u.id} className="admin-row" style={{ justifyContent: "space-between", padding: "8px 0" }}>
                <a href={`/app/admin/users?id=${u.id}`}>{u.full_name || u.email}</a>
                <Pill status="past_due">Past due</Pill>
              </div>
            )) : <Empty>No past due subscriptions.</Empty>}
          </section>
          <section className="admin-card">
            <h2>Recent case passes</h2>
            {data.data.recent_passes.length ? data.data.recent_passes.map((p) => (
              <div key={p.id} className="admin-stack" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <div className="admin-row" style={{ justifyContent: "space-between" }}>
                  <a href={`/app/admin/users?id=${p.user_id}`}>{p.email}</a>
                  <span>{p.source} · {moneyCents(p.amount_cents)} · ends {formatDay(p.expires_at)}{p.revoked_at ? " · revoked" : ""}</span>
                </div>
                {canWrite && !p.revoked_at && p.ref ? (
                  <ActionRow title="Revoke case pass" danger>
                  <ActionForm action={revokeCasePassAction} submitLabel="Revoke case pass" confirm="Revoke this case pass?" danger>
                    <input type="hidden" name="ref" value={p.ref} />
                    <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                  </ActionForm>
                  </ActionRow>
                ) : null}
              </div>
            )) : <Empty>No case passes yet.</Empty>}
            {canWrite ? <p className="admin-muted">Grant a case pass from the person’s account, after you open their case list.</p> : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
