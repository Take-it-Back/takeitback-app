import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { USERS_VIEW_ROLES } from "@/lib/adminNav";
import { canRunBillingAction } from "@/lib/adminBilling";
import { formatDay, formatWhen, planLabel, moneyCents } from "@/lib/adminFormat";
import { caseStatusLabel } from "@/lib/adminLabels";
import { readIntegrations, runAdminOp } from "@/lib/adminOps";
import { isAdminLocalPreview } from "@/lib/adminPreview";
import { ActionRow, Empty, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import { IntegrationWait } from "@/components/admin/IntegrationWait";
import ActionForm from "@/components/admin/ActionForm";
import AdminDrawer from "@/components/admin/AdminDrawer";
import { addAdminNote, endComplimentary, grantCasePassAction, runAdminBillingAction, sendPasswordReset, suspendUser } from "../actions";

export const metadata: Metadata = { title: "Users", robots: { index: false } };
export const dynamic = "force-dynamic";

type UserRow = {
  id: string; email: string | null; full_name: string | null; plan: string | null; plan_status: string | null;
  billing_source: string | null; current_period_end: string | null; created_at: string; last_sign_in_at: string | null;
  cases_count: number; letters_sent: number; suspended_at?: string | null;
};
type Charge = { id: string; amount: number; created: number; paid: boolean; refunded: boolean; description: string | null };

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
  const detail = sp.id ? await adminRpc<{ user: UserRow & { suspended_reason?: string | null }; cases: { id: string; title: string; status: string }[]; tickets: { id: string; number: number; subject: string }[]; notes: { id: string; body: string; created_at: string }[] }>(supabase, "admin_user_detail", { p_user: sp.id }) : null;
  const canBill = canRunBillingAction(role);
  const integrations = canBill ? await readIntegrations() : null;
  const charges = canBill && sp.id ? await runAdminOp({ op: "billing_charges", userId: sp.id }) : null;
  const chargeRows = (charges?.ok ? charges.data : []) as Charge[];
  const source = detail?.data?.user.billing_source;
  const preview = isAdminLocalPreview();
  const liveCheck = canBill && sp.id && !preview ? await runAdminOp({ op: "billing_live", userId: sp.id }) : null;
  const stripeLive = preview
    ? source === "stripe" && ["active", "trialing", "past_due"].includes(detail?.data?.user.plan_status || "")
    : Boolean(liveCheck?.ok && (liveCheck.data as { live?: boolean } | undefined)?.live);
  const extendLabel = stripeLive ? "Extend Stripe subscription" : "Grant complimentary Premium";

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
            <thead><tr><th>Person</th><th>Plan</th><th className="num">Cases</th><th>Joined</th><th>Last sign-in</th></tr></thead>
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

      {detail?.error ? <LoadError what="this account" retryHref="/app/admin/users" /> : null}
      {detail?.data?.user ? (
        <AdminDrawer title={detail.data.user.full_name || detail.data.user.email || "Account"} titleId="user-drawer-title" closeHref="/app/admin/users">
          <p className="admin-muted">{detail.data.user.email}</p>
          <p><Pill status={detail.data.user.plan_status || detail.data.user.plan}>{planLabel(detail.data.user.plan, detail.data.user.plan_status)}</Pill></p>
          <section className="admin-stack"><h3>Cases</h3>
          {detail.data.cases.length ? detail.data.cases.map((c) => <div key={c.id}><a href={`/app/admin/cases?id=${c.id}`}>{c.title}</a> · {caseStatusLabel(c.status)}</div>) : <Empty>This person has no cases yet.</Empty>}
          </section>
          {canBill && detail.data.cases.length ? (
            <details className="admin-fold"><summary>Grant a case pass</summary>
            <ActionForm action={grantCasePassAction} submitLabel="Grant case pass" confirm="Grant a 60-day case pass for the selected case?">
              <input type="hidden" name="userId" value={detail.data.user.id} />
              <label className="admin-field"><span>Case</span>
                <select name="caseId" required>
                  {detail.data.cases.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </label>
              <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
            </ActionForm>
            </details>
          ) : null}
          <section className="admin-stack"><h3>Support</h3>
          {detail.data.tickets.length ? detail.data.tickets.map((t) => <div key={t.id}><a href={`/app/admin/support/${t.id}`}>#{t.number} {t.subject}</a></div>) : <Empty>No support requests.</Empty>}
          </section>
          <section className="admin-stack"><h3>Notes</h3>
          {detail.data.notes.map((n) => <p key={n.id}>{n.body}<span className="admin-muted"> · {formatWhen(n.created_at)}</span></p>)}
          {role !== "readonly" && role !== "marketing" ? (
            <div className="admin-note-form">
            <ActionForm action={addAdminNote} submitLabel="Save note">
              <input type="hidden" name="userId" value={detail.data.user.id} />
              <label className="admin-field"><span>Note</span><textarea name="body" required minLength={2} /></label>
            </ActionForm>
            </div>
          ) : null}
          </section>
          {role === "support" ? (
            <section className="admin-stack">
              <h3>Account</h3>
              <div className="admin-actions">
              <ActionRow title="Send password reset" group="user-account-action">
              <ActionForm action={sendPasswordReset} submitLabel="Send password reset">
                <input type="hidden" name="userId" value={detail.data.user.id} />
                <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
              </ActionForm>
              </ActionRow>
              </div>
            </section>
          ) : null}
          {canBill ? (
            <>
            <section className="admin-stack">
              <h3>Billing</h3>
              {source === "apple" || source === "google" ? (
                <p>{source === "apple" ? "Apple handles this subscription. Cancel or refund it in the App Store." : "Google handles this subscription. Cancel or refund it in Google Play."}</p>
              ) : (
                <div className="admin-actions">
                  {integrations && !preview ? <IntegrationWait status={integrations} keys={["stripe"]} /> : null}
                  {liveCheck && !liveCheck.ok ? <p className="admin-error">{liveCheck.message}</p> : null}
                  <ActionRow title={extendLabel} group="user-billing-action">
                  <ActionForm action={runAdminBillingAction} submitLabel={extendLabel} confirm={`${extendLabel}?`}>
                    <input type="hidden" name="userId" value={detail.data.user.id} />
                    <input type="hidden" name="action" value="extend" />
                    <label className="admin-field"><span>Days to extend</span><input name="days" type="number" min={1} max={365} defaultValue={30} /></label>
                    <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                  </ActionForm>
                  </ActionRow>
                  {stripeLive ? (
                    <>
                      <ActionRow title="Cancel at period end" group="user-billing-action" danger>
                      <ActionForm action={runAdminBillingAction} submitLabel="Cancel at period end" confirm="Cancel at the end of the paid period? Premium stays until then." danger>
                        <input type="hidden" name="userId" value={detail.data.user.id} />
                        <input type="hidden" name="action" value="cancel_period" />
                        <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                      </ActionForm>
                      </ActionRow>
                      <ActionRow title="Cancel now" group="user-billing-action" danger>
                      <ActionForm action={runAdminBillingAction} submitLabel="Cancel now" confirm="Cancel immediately and end Premium now?" danger>
                        <input type="hidden" name="userId" value={detail.data.user.id} />
                        <input type="hidden" name="action" value="cancel_now" />
                        <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                      </ActionForm>
                      </ActionRow>
                    </>
                  ) : null}
                  {chargeRows.some((c) => c.paid && !c.refunded) ? (
                    <ActionRow title="Refund selected charge" group="user-billing-action" danger>
                    <ActionForm action={runAdminBillingAction} submitLabel="Refund selected charge" confirm="Refund the selected charge?" danger>
                      <input type="hidden" name="userId" value={detail.data.user.id} />
                      <input type="hidden" name="action" value="refund" />
                      <label className="admin-field"><span>Charge</span>
                        <select name="chargeId" required defaultValue="">
                          <option value="">Pick a charge</option>
                          {chargeRows.filter((c) => c.paid && !c.refunded).map((c) => (
                            <option key={c.id} value={c.id}>{moneyCents(c.amount)} · {formatDay(new Date(c.created * 1000).toISOString())}</option>
                          ))}
                        </select>
                      </label>
                      <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                    </ActionForm>
                    </ActionRow>
                  ) : null}
                  {!source && detail.data.user.plan === "premium" ? (
                    <ActionRow title="End complimentary access" group="user-billing-action" danger>
                    <ActionForm action={endComplimentary} submitLabel="End complimentary access" confirm="End complimentary Premium now?" danger>
                      <input type="hidden" name="userId" value={detail.data.user.id} />
                      <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                    </ActionForm>
                    </ActionRow>
                  ) : null}
                </div>
              )}
            </section>
            <section className="admin-stack">
              <h3>Account</h3>
              <div className="admin-actions">
              <ActionRow title="Send password reset" group="user-account-action">
              <ActionForm action={sendPasswordReset} submitLabel="Send password reset">
                <input type="hidden" name="userId" value={detail.data.user.id} />
                <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
              </ActionForm>
              </ActionRow>
              <ActionRow title={detail.data.user.suspended_at ? "Unsuspend account" : "Suspend account"} group="user-account-action" danger>
              <ActionForm action={suspendUser} submitLabel={detail.data.user.suspended_at ? "Unsuspend account" : "Suspend account"} confirm={detail.data.user.suspended_at ? "Restore this account?" : "Pause this account? They cannot start cases, letters, or sends."} danger>
                <input type="hidden" name="userId" value={detail.data.user.id} />
                <input type="hidden" name="suspend" value={detail.data.user.suspended_at ? "0" : "1"} />
                <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
              </ActionForm>
              </ActionRow>
              </div>
            </section>
            </>
          ) : null}
        </AdminDrawer>
      ) : null}
    </div>
  );
}
