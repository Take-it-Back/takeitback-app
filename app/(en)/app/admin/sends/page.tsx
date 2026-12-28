import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { CASES_VIEW_ROLES } from "@/lib/adminNav";
import { formatWhen, moneyCents } from "@/lib/adminFormat";
import { ActionRow, Empty, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import { IntegrationWait } from "@/components/admin/IntegrationWait";
import { readIntegrations } from "@/lib/adminOps";
import { sendMethodLabel, sendStatusLabel } from "@/lib/adminLabels";
import ActionForm from "@/components/admin/ActionForm";
import { refundSend, retrySend } from "../actions";

export const metadata: Metadata = { title: "Mail and fax", robots: { index: false } };
export const dynamic = "force-dynamic";

type Send = { id: string; case_id: string; email: string; method: string; status: string; price_cents: number | null; to_name: string | null; error: string | null; refunded_at?: string | null; created_at: string };

export default async function SendsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const { supabase, role } = await requireAdminPage(CASES_VIEW_ROLES);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const list = await adminRpc<{ total: number; rows: Send[] }>(supabase, "admin_list_sends", { p_search: sp.q || "", p_status: sp.status || "all", p_limit: 25, p_offset: (page - 1) * 25 });
  const integrations = await readIntegrations();
  const canRetry = role === "owner" || role === "admin" || role === "support";
  const canRefund = role === "owner" || role === "admin";
  const providerOn = (method: string) => integrations.checked && (method === "fax" ? integrations.telnyx : integrations.lob);
  return (
    <div className="admin-stack">
      <PageHead title="Mail and fax" purpose="Certified mail and fax sends, including failures that need a retry." />
      <IntegrationWait status={integrations} keys={["lob", "telnyx"]} />
      <form className="admin-filters" method="get">
        <input type="search" name="q" defaultValue={sp.q || ""} placeholder="Email or recipient" />
        <select name="status" defaultValue={sp.status || "all"} aria-label="Status">
          <option value="all">All sends</option>
          <option value="pending_payment">Waiting for payment</option>
          <option value="paid">Paid</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
        <button className="admin-btn" type="submit">Filter</button>
      </form>
      {list.missing ? <MissingMigration /> : null}
      {list.error && !list.missing ? <LoadError what="sends" retryHref="/app/admin/sends" /> : null}
      {list.data && !list.data.rows.length ? <Empty>No mail or fax sends yet. They appear after someone pays to send a letter.</Empty> : null}
      {list.data?.rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Send</th><th>Method</th><th>Status</th><th>Price</th><th>When</th></tr></thead>
            <tbody>
              {list.data.rows.map((s) => (
                <tr key={s.id}>
                  <td data-label="Send"><a href={`/app/admin/cases?id=${s.case_id}`}>{s.to_name || s.email}<div className="admin-muted">{s.email}{s.error ? ` · ${s.error}` : ""}</div></a></td>
                  <td data-label="Method">{sendMethodLabel(s.method)}</td>
                  <td data-label="Status"><Pill status={s.refunded_at ? "failed" : s.status}>{s.refunded_at ? "Refunded" : sendStatusLabel(s.status)}</Pill></td>
                  <td data-label="Price" className="num">{moneyCents(s.price_cents)}</td>
                  <td data-label="When">{formatWhen(s.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {list.data ? <p className="admin-muted">{list.data.total} sends</p> : null}
      {page > 1 ? <a className="admin-btn" href={`/app/admin/sends?page=${page - 1}&status=${sp.status || "all"}&q=${encodeURIComponent(sp.q || "")}`}>Previous</a> : null}
      {list.data && page * 25 < list.data.total ? <a className="admin-btn" href={`/app/admin/sends?page=${page + 1}&status=${sp.status || "all"}&q=${encodeURIComponent(sp.q || "")}`}>Next</a> : null}
      {(canRetry || canRefund) && list.data?.rows.some((s) => s.status === "failed" && !s.refunded_at) ? (
        <section className="admin-card">
          <h2>Failed sends</h2>
          {list.data.rows.filter((s) => s.status === "failed" && !s.refunded_at).map((s) => (
            <div key={s.id} className="admin-stack" style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <p>{s.to_name || s.email} · {sendMethodLabel(s.method)}</p>
              <div className="admin-actions">
              {canRetry && providerOn(s.method) ? (
                <ActionRow title="Retry send" group={`send-action-${s.id}`}>
                <ActionForm action={retrySend} submitLabel="Retry send" confirm="Retry this paid send now?">
                  <input type="hidden" name="sendId" value={s.id} />
                  <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                </ActionForm>
                </ActionRow>
              ) : canRetry ? <p className="admin-muted">Retry is off until the {s.method === "fax" ? "fax" : "mail"} provider key is set.</p> : null}
              {canRefund ? (
                <ActionRow title="Refund this send" group={`send-action-${s.id}`} danger>
                <ActionForm action={refundSend} submitLabel="Refund this send" confirm="Refund the payment for this send?" danger>
                  <input type="hidden" name="sendId" value={s.id} />
                  <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                </ActionForm>
                </ActionRow>
              ) : null}
              </div>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
