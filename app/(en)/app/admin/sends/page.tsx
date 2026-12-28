import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { CASES_VIEW_ROLES } from "@/lib/adminNav";
import { formatWhen, moneyCents } from "@/lib/adminFormat";
import { Empty, LoadError, MissingMigration, PageHead, Pill, WaitingOn } from "@/components/admin/AdminBits";
import { sendMethodLabel, sendStatusLabel } from "@/lib/adminLabels";
import ActionForm from "@/components/admin/ActionForm";
import { retrySend } from "../actions";

export const metadata: Metadata = { title: "Mail and fax", robots: { index: false } };
export const dynamic = "force-dynamic";

type Send = { id: string; case_id: string; email: string; method: string; status: string; price_cents: number | null; to_name: string | null; error: string | null; created_at: string };

export default async function SendsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { supabase, role } = await requireAdminPage(CASES_VIEW_ROLES);
  const sp = await searchParams;
  const list = await adminRpc<{ total: number; rows: Send[] }>(supabase, "admin_list_sends", { p_search: sp.q || "", p_status: sp.status || "all", p_limit: 50, p_offset: 0 });
  const mailOn = Boolean(process.env.LOB_API_KEY);
  const faxOn = Boolean(process.env.TELNYX_API_KEY);
  return (
    <div className="admin-stack">
      <PageHead title="Mail and fax" purpose="Certified mail and fax sends, including failures that need a retry." />
      {!mailOn ? <WaitingOn what="Lob API key for certified mail" who="owner" /> : null}
      {!faxOn ? <WaitingOn what="Telnyx API key for fax" who="owner" /> : null}
      <form className="admin-filters" method="get">
        <input type="search" name="q" defaultValue={sp.q || ""} placeholder="Email, recipient, or send id" />
        <select name="status" defaultValue={sp.status || "all"} aria-label="Status">
          <option value="all">All sends</option>
          <option value="pending">Pending</option>
          <option value="mailed">Mailed</option>
          <option value="failed">Failed</option>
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
                  <td data-label="Status"><Pill status={s.status}>{sendStatusLabel(s.status)}</Pill></td>
                  <td data-label="Price" className="num">{moneyCents(s.price_cents)}</td>
                  <td data-label="When">{formatWhen(s.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {role !== "readonly" && list.data?.rows.some((s) => s.status === "failed") ? (
        <section className="admin-card">
          <h2>Retry a failed send</h2>
          {list.data.rows.filter((s) => s.status === "failed").map((s) => (
            <ActionForm key={s.id} action={retrySend} submitLabel="Mark pending and retry">
              <input type="hidden" name="sendId" value={s.id} />
              <p>{s.to_name || s.email} · {sendMethodLabel(s.method)}</p>
              <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
            </ActionForm>
          ))}
        </section>
      ) : null}
    </div>
  );
}
