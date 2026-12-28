import Link from "next/link";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { USERS_VIEW_ROLES } from "@/lib/adminNav";
import { canRunBillingAction } from "@/lib/adminBilling";
import { formatDay, formatWhen, planLabel } from "@/lib/adminFormat";
import { caseStatusLabel } from "@/lib/adminLabels";
import { stripeConfigured } from "@/lib/stripe";
import { Empty, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import ActionForm from "@/components/admin/ActionForm";
import { addAdminNote, runAdminBillingAction, sendPasswordReset, suspendUser } from "../actions";

export const metadata: Metadata = { title: "Users", robots: { index: false } };
export const dynamic = "force-dynamic";

type UserRow = {
  id: string; email: string | null; full_name: string | null; plan: string | null; plan_status: string | null;
  billing_source: string | null; current_period_end: string | null; created_at: string; last_sign_in_at: string | null;
  cases_count: number; letters_sent: number; suspended_at?: string | null; stripe_customer_id?: string | null; stripe_subscription_id?: string | null;
};

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; plan?: string; test?: string; id?: string; page?: string }> }) {
  const { supabase, role } = await requireAdminPage(USERS_VIEW_ROLES);
  const sp = await searchParams;
  const q = (sp.q || "").trim();
  const plan = sp.plan || "all";
  const includeTest = sp.test === "1";
  const page = Math.max(1, Number(sp.page) || 1);
  const limit = 25;
  const list = await adminRpc<{ total: number; rows: UserRow[] }>(supabase, "admin_list_users_page", {
    p_search: q, p_plan: plan, p_include_test: includeTest, p_limit: limit, p_offset: (page - 1) * limit,
  });
  const detail = sp.id ? await adminRpc<{ user: UserRow & { suspended_reason?: string | null; health_consent_at?: string | null }; cases: { id: string; title: string; status: string }[]; tickets: { id: string; number: number; subject: string }[]; notes: { id: string; body: string; created_at: string }[]; audit: { at: string; action: string; reason: string | null }[] }>(supabase, "admin_user_detail", { p_user: sp.id }) : null;
  const canBill = canRunBillingAction(role);

  return (
    <div className="admin-stack">
      <PageHead title="Users" purpose="Find any account, open the record, and fix billing or access." />
      <form className="admin-filters" method="get">
        <input type="search" name="q" defaultValue={q} placeholder="Email, name, or user id" />
        <select name="plan" defaultValue={plan} aria-label="Filter by plan">
          <option value="all">All plans</option>
          <option value="premium">Premium</option>
          <option value="free">Free</option>
          <option value="trialing">Trial</option>
          <option value="past_due">Past due</option>
          <option value="suspended">Suspended</option>
        </select>
        <label className="admin-row"><input type="checkbox" name="test" value="1" defaultChecked={includeTest} /> Include test accounts</label>
        <button className="admin-btn" type="submit">Search</button>
      </form>
      {list.missing ? <MissingMigration /> : null}
      {list.error && !list.missing ? <LoadError what="users" retryHref="/app/admin/users" /> : null}
      {list.data && !list.data.rows.length ? <Empty>No accounts matched. Try a different search, or include test accounts.</Empty> : null}
      {list.data?.rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Person</th><th>Plan</th><th>Cases</th><th>Joined</th><th>Last sign-in</th></tr></thead>
            <tbody>
              {list.data.rows.map((u) => (
                <tr key={u.id}>
                  <td data-label="Person"><a href={`/app/admin/users?id=${u.id}&q=${encodeURIComponent(q)}&plan=${plan}${includeTest ? "&test=1" : ""}`}>{u.full_name || u.email || "Account"}<div className="admin-muted">{u.email}</div></a></td>
                  <td data-label="Plan"><Pill status={u.suspended_at ? "suspended" : u.plan_status || u.plan}>{u.suspended_at ? "Suspended" : planLabel(u.plan, u.plan_status)}</Pill></td>
                  <td data-label="Cases" className="num">{u.cases_count}</td>
                  <td data-label="Joined">{formatDay(u.created_at)}</td>
                  <td data-label="Last sign-in">{u.last_sign_in_at ? formatDay(u.last_sign_in_at) : "Never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {list.data ? <p className="admin-muted">{list.data.total === 1 ? "1 account" : `${list.data.total} accounts`}</p> : null}

      {detail?.data?.user ? (
        <>
          <a className="admin-drawer-back" href="/app/admin/users" aria-label="Close user" />
          <aside className="admin-drawer" role="dialog" aria-modal="true" aria-labelledby="user-drawer-title">
            <div className="admin-row" style={{ justifyContent: "space-between" }}>
              <h2 id="user-drawer-title" style={{ margin: 0 }}>{detail.data.user.full_name || detail.data.user.email}</h2>
              <Link className="admin-btn" href="/app/admin/users">Close</Link>
            </div>
            <p className="admin-muted">{detail.data.user.email}</p>
            <p><Pill status={detail.data.user.plan_status || detail.data.user.plan}>{planLabel(detail.data.user.plan, detail.data.user.plan_status)}</Pill></p>
            <h3>Cases</h3>
            {detail.data.cases.length ? detail.data.cases.map((c) => <div key={c.id}><a href={`/app/admin/cases?id=${c.id}`}>{c.title}</a> · {caseStatusLabel(c.status)}</div>) : <Empty>This person has no cases yet.</Empty>}
            <h3>Support</h3>
            {detail.data.tickets.length ? detail.data.tickets.map((t) => <div key={t.id}><a href={`/app/admin/support/${t.id}`}>#{t.number} {t.subject}</a></div>) : <Empty>No support requests.</Empty>}
            <h3>Notes</h3>
            {detail.data.notes.map((n) => <p key={n.id}>{n.body}<span className="admin-muted"> · {formatWhen(n.created_at)}</span></p>)}
            {role !== "readonly" && role !== "marketing" ? (
              <ActionForm action={addAdminNote} submitLabel="Save note">
                <input type="hidden" name="userId" value={detail.data.user.id} />
                <label className="admin-field"><span>Note</span><textarea name="body" required minLength={2} /></label>
              </ActionForm>
            ) : null}
            {canBill ? (
              <>
                <h3>Billing</h3>
                <ActionForm action={runAdminBillingAction} submitLabel="Apply billing change">
                  <input type="hidden" name="userId" value={detail.data.user.id} />
                  <input type="hidden" name="stripeSubId" value={detail.data.user.stripe_subscription_id || ""} />
                  <input type="hidden" name="stripeCustomerId" value={detail.data.user.stripe_customer_id || ""} />
                  <label className="admin-field"><span>Action</span>
                    <select name="action" defaultValue="extend">
                      <option value="extend">Extend access</option>
                      <option value="cancel">Cancel plan</option>
                      <option value="refund" disabled={!stripeConfigured() || !detail.data.user.stripe_customer_id}>Refund latest Stripe charge</option>
                    </select>
                  </label>
                  <label className="admin-field"><span>Days to extend</span><input name="days" type="number" min={1} max={365} defaultValue={30} /></label>
                  <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                </ActionForm>
                {!stripeConfigured() ? <p className="admin-wait">Waiting on: Stripe secret key (owner)</p> : null}
                <h3>Account</h3>
                <ActionForm action={sendPasswordReset} submitLabel="Send password reset">
                  <input type="hidden" name="userId" value={detail.data.user.id} />
                  <input type="hidden" name="email" value={detail.data.user.email || ""} />
                  <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                </ActionForm>
                <ActionForm action={suspendUser} submitLabel={detail.data.user.suspended_at ? "Unsuspend account" : "Suspend account"} danger>
                  <input type="hidden" name="userId" value={detail.data.user.id} />
                  <input type="hidden" name="suspend" value={detail.data.user.suspended_at ? "0" : "1"} />
                  <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                </ActionForm>
              </>
            ) : null}
          </aside>
        </>
      ) : null}
    </div>
  );
}
