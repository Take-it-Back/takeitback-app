import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { CASES_VIEW_ROLES } from "@/lib/adminNav";
import { formatDay, formatWhen, moneyDollars } from "@/lib/adminFormat";
import { areaLabel, caseStatusLabel, fightLabel, letterStatusLabel, sendMethodLabel, sendStatusLabel } from "@/lib/adminLabels";
import { plainError } from "@/lib/plainError";
import { CATEGORY_INFO, STATUS_INFO } from "@/lib/rules";
import type { CaseStatus, Category } from "@/lib/types";
import { ActionRow, Empty, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import ActionForm from "@/components/admin/ActionForm";
import AdminDrawer from "@/components/admin/AdminDrawer";
import { addAdminNote, messageCaseOwner, releaseStuckCase } from "../actions";

export const metadata: Metadata = { title: "Cases", robots: { index: false } };
export const dynamic = "force-dynamic";

type CaseRow = { id: string; user_id?: string; email: string; category: Category; status: CaseStatus; title: string; user_state: string | null; amount_at_stake: number | null; updated_at: string; stuck: boolean };

function fileType(mime: string | null) {
  if (!mime) return "File";
  if (mime.includes("pdf")) return "PDF";
  if (mime.startsWith("image/")) return "Photo";
  return mime;
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; status?: string; id?: string }> }) {
  const { supabase, role } = await requireAdminPage(CASES_VIEW_ROLES);
  const sp = await searchParams;
  const canOpen = role === "owner" || role === "admin" || role === "support";
  const list = await adminRpc<{ total: number; rows: CaseRow[] }>(supabase, "admin_list_cases", {
    p_search: sp.q || "", p_category: sp.category || "all", p_status: sp.status || "all", p_limit: 25, p_offset: 0,
  });
  const detail = canOpen && sp.id ? await adminRpc<{
    case: CaseRow & { summary: string | null; counterparty: string | null; red_flag_reason: string | null; full_name: string | null; user_id: string };
    deadlines: { id: string; title: string; due_date: string; done: boolean }[];
    letters: { id: string; subject: string | null; status: string; kind: string }[];
    sends: { id: string; method: string; status: string; error: string | null }[];
    documents: { id: string; file_name: string | null; kind: string; mime_type: string | null; created_at: string }[];
    notes: { id: string; body: string; created_at: string }[];
    ai_failure: { area: string; message: string; created_at: string } | null;
  }>(supabase, "admin_case_detail", { p_case: sp.id }) : null;

  return (
    <div className="admin-stack">
      <PageHead title="Cases" purpose="Find a fight, see deadlines, letters, sends, and document names. File contents stay closed unless support opens the letter." />
      <form className="admin-filters" method="get">
        <input type="search" name="q" defaultValue={sp.q || ""} placeholder="Title or email" />
        <select name="category" defaultValue={sp.category || "all"} aria-label="Fight type">
          <option value="all">All fights</option>
          {Object.entries(CATEGORY_INFO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select name="status" defaultValue={sp.status || "all"} aria-label="Status">
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="needs_help">Needs a person</option>
          <option value="stuck">Stuck reading</option>
          {Object.entries(STATUS_INFO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <button className="admin-btn" type="submit">Filter</button>
      </form>
      {list.missing ? <MissingMigration /> : null}
      {list.error && !list.missing ? <LoadError what="cases" retryHref="/app/admin/cases" /> : null}
      {list.data && !list.data.rows.length ? <Empty>No cases matched. New scans will appear here.</Empty> : null}
      {list.data?.rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Case</th><th>Fight</th><th>Status</th><th className="num">Amount</th><th>Updated</th></tr></thead>
            <tbody>
              {list.data.rows.map((c) => (
                <tr key={c.id}>
                  <td data-label="Case">{canOpen ? <a href={`/app/admin/cases?id=${c.id}`}>{c.title}<div className="admin-muted">{c.email}</div></a> : <>{c.title}<div className="admin-muted">{c.email}</div></>}</td>
                  <td data-label="Fight">{fightLabel(c.category)}</td>
                  <td data-label="Status"><Pill status={c.stuck ? "stuck" : c.status}>{c.stuck ? "Stuck reading" : caseStatusLabel(c.status)}</Pill></td>
                  <td data-label="Amount" className="num">{moneyDollars(c.amount_at_stake)}</td>
                  <td data-label="Updated">{formatDay(c.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {detail?.error ? <LoadError what="this case" retryHref="/app/admin/cases" /> : null}
      {detail?.data?.case ? (
        <AdminDrawer title={detail.data.case.title} titleId="case-drawer-title" closeHref="/app/admin/cases">
          <section className="admin-stack">
          <p className="admin-muted"><a href={`/app/admin/users?id=${detail.data.case.user_id}`}>{detail.data.case.full_name || detail.data.case.email}</a> · {fightLabel(detail.data.case.category)}</p>
          <p>{detail.data.case.summary || "No summary yet."}</p>
          {detail.data.ai_failure ? <p className="admin-error">AI failure: {areaLabel(detail.data.ai_failure.area)} · {plainError(detail.data.ai_failure.message)} · {formatWhen(detail.data.ai_failure.created_at)}</p> : null}
          </section>
          <section className="admin-stack"><h3>Deadlines</h3>
          {detail.data.deadlines.length ? detail.data.deadlines.map((d) => <div key={d.id}>{d.title} · {formatDay(d.due_date)}{d.done ? " · done" : ""}</div>) : <Empty>No deadlines on this case.</Empty>}
          </section>
          <section className="admin-stack"><h3>Letters</h3>
          {detail.data.letters.length ? detail.data.letters.map((l) => <div key={l.id}><a href={`/app/admin/letters?id=${l.id}`}>{l.subject || l.kind}</a> · {letterStatusLabel(l.status)}</div>) : <Empty>No letters yet.</Empty>}
          </section>
          <section className="admin-stack"><h3>Mail and fax</h3>
          {detail.data.sends.length ? detail.data.sends.map((s) => <div key={s.id}><a href={`/app/admin/sends?q=${encodeURIComponent(detail.data!.case.email)}`}>{sendMethodLabel(s.method)}</a> · {sendStatusLabel(s.status)}{s.error ? ` · ${s.error}` : ""}</div>) : <Empty>No paid sends.</Empty>}
          </section>
          <section className="admin-stack"><h3>Documents</h3>
          {detail.data.documents.length ? detail.data.documents.map((d) => <div key={d.id}>{d.file_name || d.kind} · {fileType(d.mime_type)} · {formatWhen(d.created_at)}</div>) : <Empty>No documents uploaded.</Empty>}
          </section>
          <section className="admin-stack"><h3>Notes</h3>
          {detail.data.notes.length ? detail.data.notes.map((n) => <p key={n.id}>{n.body}<span className="admin-muted"> · {formatWhen(n.created_at)}</span></p>) : <Empty>No notes on this case.</Empty>}
          </section>
          <section className="admin-stack">
            <h3>Actions</h3>
          <div className="admin-actions">
          {detail.data.case.stuck ? (
            <ActionRow title="Release stuck scan" group="case-action">
            <ActionForm action={releaseStuckCase} submitLabel="Release stuck scan">
              <input type="hidden" name="caseId" value={detail.data.case.id} />
              <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
            </ActionForm>
            </ActionRow>
          ) : null}
          <ActionRow title="Message the case owner" group="case-action">
          <ActionForm action={messageCaseOwner} submitLabel="Message the case owner">
            <input type="hidden" name="caseId" value={detail.data.case.id} />
            <label className="admin-field"><span>Subject</span><input name="subject" required minLength={3} defaultValue={`About ${detail.data.case.title}`} /></label>
            <label className="admin-field"><span>Message</span><textarea name="body" required minLength={3} /></label>
          </ActionForm>
          </ActionRow>
          <ActionRow title="Save note" group="case-action">
          <ActionForm action={addAdminNote} submitLabel="Save note">
            <input type="hidden" name="caseId" value={detail.data.case.id} />
            <label className="admin-field"><span>Note</span><textarea name="body" required minLength={2} /></label>
          </ActionForm>
          </ActionRow>
          </div>
          </section>
        </AdminDrawer>
      ) : null}
    </div>
  );
}
