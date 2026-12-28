import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { CASES_VIEW_ROLES } from "@/lib/adminNav";
import { formatWhen } from "@/lib/adminFormat";
import { letterStatusLabel, sendMethodLabel } from "@/lib/adminLabels";
import { Empty, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import AdminDrawer from "@/components/admin/AdminDrawer";

export const metadata: Metadata = { title: "Letters", robots: { index: false } };
export const dynamic = "force-dynamic";

type Letter = { id: string; case_id: string; user_id?: string; email: string; kind: string; recipient: string | null; subject: string | null; status: string; sent_at: string | null; sent_method: string | null; created_at: string; body?: string };

export default async function LettersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; id?: string }> }) {
  const { supabase, role } = await requireAdminPage(CASES_VIEW_ROLES);
  const sp = await searchParams;
  const canOpen = role === "owner" || role === "admin" || role === "support";
  const list = await adminRpc<{ total: number; rows: Letter[] }>(supabase, "admin_list_letters", { p_search: sp.q || "", p_status: sp.status || "all", p_limit: 25, p_offset: 0 });
  const detail = canOpen && sp.id ? await adminRpc<Letter>(supabase, "admin_letter_detail", { p_letter: sp.id }) : null;
  return (
    <div className="admin-stack">
      <PageHead title="Letters" purpose="See every letter the app wrote, whether it was sent, and how it went out." />
      <form className="admin-filters" method="get">
        <input type="search" name="q" defaultValue={sp.q || ""} placeholder="Subject or email" />
        <select name="status" defaultValue={sp.status || "all"} aria-label="Status">
          <option value="all">All letters</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
        </select>
        <button className="admin-btn" type="submit">Filter</button>
      </form>
      {list.missing ? <MissingMigration /> : null}
      {list.error && !list.missing ? <LoadError what="letters" retryHref="/app/admin/letters" /> : null}
      {detail?.error ? <LoadError what="this letter" retryHref="/app/admin/letters" /> : null}
      {list.data && !list.data.rows.length ? <Empty>No letters yet. They appear after someone writes one from a case.</Empty> : null}
      {list.data?.rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Letter</th><th>Status</th><th>Sent</th><th>Created</th></tr></thead>
            <tbody>
              {list.data.rows.map((l) => (
                <tr key={l.id}>
                  <td data-label="Letter">{canOpen ? <a href={`/app/admin/letters?id=${l.id}`}>{l.subject || l.kind}<div className="admin-muted">{l.email} · {l.recipient || "No recipient"}</div></a> : <>{l.subject || l.kind}<div className="admin-muted">{l.email}</div></>}</td>
                  <td data-label="Status"><Pill status={l.status}>{letterStatusLabel(l.status)}</Pill></td>
                  <td data-label="Sent">{l.sent_method ? sendMethodLabel(l.sent_method) : "Not sent"}</td>
                  <td data-label="Created">{formatWhen(l.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {detail?.data ? (
        <AdminDrawer title={detail.data.subject || detail.data.kind} titleId="letter-drawer-title" closeHref="/app/admin/letters">
            <p className="admin-muted"><a href={`/app/admin/users?q=${encodeURIComponent(detail.data.email)}`}>{detail.data.email}</a> · <a href={`/app/admin/cases?id=${detail.data.case_id}`}>Open the case</a></p>
            <p>Opening the letter text is written to the audit log.</p>
            <div style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>{detail.data.body || "No letter text."}</div>
        </AdminDrawer>
      ) : null}
    </div>
  );
}
