import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { requireAdminRole } from "@/lib/adminRole";
import { canRunBillingAction, USERS_VIEW_ROLES } from "@/lib/adminBilling";
import { stripeConfigured } from "@/lib/stripe";
import UserActions from "./UserActions";

export const metadata: Metadata = { title: "Users and billing", robots: { index: false } };
export const dynamic = "force-dynamic";

type AdminUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  plan: string | null;
  plan_status: string | null;
  plan_interval: string | null;
  billing_source: string | null;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  cases_count: number;
  letters_sent: number;
};

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "None";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; plan?: string }>;
}) {
  const { supabase } = await requireUser();
  const { role } = await requireAdminRole(supabase, USERS_VIEW_ROLES);
  const sp = await searchParams;
  const q = (sp.q || "").trim();
  const plan = sp.plan === "premium" || sp.plan === "free" ? sp.plan : "all";

  const { data } = await supabase.rpc("admin_list_users", { p_search: q, p_plan: plan, p_limit: 100 });
  const users = (data as AdminUser[] | null) ?? [];
  const canEdit = canRunBillingAction(role);
  const stripeReady = stripeConfigured();

  return (
    <main id="main" className="app-main wide">
      <div className="stack g20">
        <Link href="/app/admin" className="small muted">Back to admin overview</Link>
        <div className="stack g8">
          <h1 className="serif" style={{ margin: 0 }}>Users and billing</h1>
          <p className="muted" style={{ margin: 0 }}>
            Search accounts, inspect subscription state, and run audited billing adjustments. Every change is written to the admin audit log.
          </p>
        </div>

        <form method="get" className="row g8" style={{ flexWrap: "wrap" }}>
          <input type="search" name="q" defaultValue={q} placeholder="Search email, name, or user ID" style={{ minWidth: 240 }} />
          <select name="plan" defaultValue={plan} aria-label="Filter by plan">
            <option value="all">All plans</option>
            <option value="premium">Premium active</option>
            <option value="free">Free</option>
          </select>
          <button type="submit" className="btn small">Search</button>
          {(q || plan !== "all") && <Link href="/app/admin/users" className="btn ghost small">Reset</Link>}
        </form>

        <section className="card">
          <p className="small muted" style={{ marginTop: 0 }}>Showing {users.length} account{users.length === 1 ? "" : "s"}.</p>
          <div style={{ overflowX: "auto" }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Plan</th>
                  <th>Source</th>
                  <th>Period end</th>
                  <th>Activity</th>
                  <th>Joined</th>
                  {canEdit && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{u.email || u.id.slice(0, 8)}</div>
                      {u.full_name && <div className="small muted">{u.full_name}</div>}
                    </td>
                    <td>
                      <div>{u.plan || "free"} ({u.plan_status || "none"})</div>
                      {u.plan_interval && <div className="small muted">{u.plan_interval === "year" ? "Yearly" : "Monthly"}</div>}
                    </td>
                    <td>{u.billing_source || "none"}</td>
                    <td>{day(u.current_period_end)}</td>
                    <td>{u.cases_count} cases, {u.letters_sent} sent</td>
                    <td>{day(u.created_at)}</td>
                    {canEdit && (
                      <td>
                        <UserActions
                          userId={u.id}
                          stripeSubId={u.stripe_subscription_id}
                          stripeCustomerId={u.stripe_customer_id}
                          stripeReady={stripeReady}
                        />
                      </td>
                    )}
                  </tr>
                ))}
                {!users.length && (
                  <tr>
                    <td colSpan={canEdit ? 7 : 6} className="muted">No accounts matched that filter.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
