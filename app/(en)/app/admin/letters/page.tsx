import Link from "next/link";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { CASES_VIEW_ROLES } from "@/lib/adminNav";
import { formatWhen } from "@/lib/adminFormat";
import { letterStatusLabel, sendMethodLabel } from "@/lib/adminLabels";
import { Empty, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";

export const metadata: Metadata = { title: "Letters", robots: { index: false } };
export const dynamic = "force-dynamic";

type Letter = { id: string; case_id: string; email: string; kind: string; recipient: string | null; subject: string | null; status: string; sent_at: string | null; sent_method: string | null; created_at: string; body?: string };

export default async function LettersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; id?: string }> }) {
  const { supabase } = await requireAdminPage(CASES_VIEW_ROLES);
  const sp = await searchParams;
  const list = await adminRpc<{ total: number; rows: Letter[] }>(supabase, "admin_list_letters", { p_search: sp.q || "", p_status: sp.status || "all", p_limit: 25, p_offset: 0 });
  const detail = sp.id ? await adminRpc<Letter>(supabase, "admin_letter_detail", { p_letter: sp.id }) : null;
  return (
    <div className="admin-stack">
      <PageHead title="Letters" purpose="See every letter the app wrote, whether it was sent, and how it went out." />
      <form className="admin-filters" method="get">
        <input type="search" name="q" defaultValue={sp.q || ""} placeholder="Subject, email, or letter id" />
        <select name="status" defaultValue={sp.status || "all"} aria-label="Status">
          <option value="all">All letters</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
        </select>
        <button className="admin-btn" type="submit">Filter</button>
      </form>
      {list.missing ? <MissingMigration /> : null}
      {list.error && !list.missing ? <LoadError what="letters" retryHref="/app/admin/letters" /> : null}
      {list.data && !list.data.rows.length ? <Empty>No letters yet. They appear after someone writes one from a case.</Empty> : null}
      {list.data?.rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Letter</th><th>Status</th><th>Sent</th><th>Created</th></tr></thead>
            <tbody>
              {list.data.rows.map((l) => (
                <tr key={l.id}>
                  <td data-label="Letter"><a href={`/app/admin/letters?id=${l.id}`}>{l.subject || l.kind}<div className="admin-muted">{l.email} · {l.recipient || "No recipient"}</div></a></td>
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
        <>
          <a className="admin-drawer-back" href="/app/admin/letters" aria-label="Close letter" />
          <aside className="admin-drawer" role="dialog" aria-modal="true">
            <div className="admin-row" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>{detail.data.subject || detail.data.kind}</h2>
              <Link className="admin-btn" href="/app/admin/letters">Close</Link>
            </div>
            <p className="admin-muted">{detail.data.email} · <a href={`/app/admin/cases?id=${detail.data.case_id}`}>Open the case</a></p>
            <p>Opening the letter text is written to the audit log.</p>
            <pre style={{ whiteSpace: "pre-wrap", fontFamily: "var(--sans)", fontSize: 14 }}>{detail.data.body || "No letter text."}</pre>
          </aside>
        </>
      ) : null}
    </div>
  );
}
