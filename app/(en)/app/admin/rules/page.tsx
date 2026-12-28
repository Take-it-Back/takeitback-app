import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { TABLES, RULES_CHECKED } from "@/lib/stateLaw";
import { DEPOSIT_RULES } from "@/lib/deposits";
import compliance from "@/lib/state-law/compliance.json";
import { PageHead, WaitingOn } from "@/components/admin/AdminBits";
import ActionForm from "@/components/admin/ActionForm";
import ReadableValue from "@/components/admin/ReadableValue";
import { readableText } from "@/lib/readable";
import { saveReviewNote } from "../actions";
import { adminRpc } from "@/lib/adminData";
import { formatWhen } from "@/lib/adminFormat";
import { LoadError } from "@/components/admin/AdminBits";

export const metadata: Metadata = { title: "State rules", robots: { index: false } };

const NAMES: Record<string, string> = {
  deposit: "Deposit return deadlines",
  debt: "Debt: time limit to sue",
  smallclaims: "Small claims court",
  landlord: "Tenant rights",
  medical: "Medical debt",
  insurance: "Insurance appeals and Medicaid hearings",
};

export default async function RulesReview({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { supabase, role } = await requireAdminPage();
  const notes = role === "marketing" ? { data: [], error: null } : await adminRpc<{ at: string; admin_email: string | null; reason: string | null }[]>(supabase, "admin_review_notes", { p_action: "rules_review_note" });
  const { t = "debt" } = await searchParams;
  const all: Record<string, Record<string, unknown>> = { deposit: DEPOSIT_RULES as Record<string, unknown>, ...(TABLES as Record<string, Record<string, unknown>>) };
  const table = all[t] || all.debt;
  const meta = table._meta as Record<string, unknown> | undefined;
  const rows = Object.entries(table).filter(([k]) => k !== "_meta") as [string, Record<string, unknown>][];
  const cols = Array.from(new Set(rows.flatMap(([, r]) => Object.keys(r))));

  return (
    <div className="admin-stack">
      <PageHead title="State rules" purpose={`Every state rule the app shows people, with its source, checked ${RULES_CHECKED}. These are review only.`} />
      <WaitingOn what="lawyer review of these rules" who="counsel" />
      <nav className="admin-row" aria-label="Rule tables">
        {Object.keys(all).map((k) => <a key={k} href={`?t=${k}`} className={`admin-btn${k === t ? " primary" : ""}`}>{NAMES[k] || k}</a>)}
      </nav>
      {meta ? (
        <section className="admin-card">
          <h2>Sources and caveats</h2>
          <ReadableValue value={meta} />
        </section>
      ) : null}
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>State</th>{cols.map((c) => <th key={c}>{c.replace(/_/g, " ")}</th>)}</tr></thead>
          <tbody>
            {rows.map(([state, r]) => (
              <tr key={state}>
                <td data-label="State">{state}</td>
                {cols.map((c) => (
                  <td key={c} data-label={c}>
                    {typeof r[c] === "string" && /^https?:\/\//.test(String(r[c])) ? <a href={String(r[c])} target="_blank" rel="noopener noreferrer">Source</a> : readableText(r[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="admin-card">
        <h2>Compliance notes</h2>
        <ReadableValue value={compliance} />
      </section>
      <section className="admin-card">
        <h2>Review notes</h2>
        {notes.error ? <LoadError what="review notes" retryHref="/app/admin/rules" /> : null}
        {(notes.data || []).map((n, i) => <p key={i}>{n.reason}<span className="admin-muted"> · {n.admin_email || "Admin"} · {formatWhen(n.at)}</span></p>)}
        {role !== "readonly" ? (
          <>
            <p className="admin-muted">Record what counsel said. This does not change the rules in the app.</p>
            <ActionForm action={saveReviewNote} submitLabel="Save review note">
              <input type="hidden" name="action" value="rules_review_note" />
              <input type="hidden" name="target" value="state-rules" />
              <label className="admin-field"><span>Note</span><textarea name="body" required minLength={3} /></label>
            </ActionForm>
          </>
        ) : null}
      </section>
    </div>
  );
}
