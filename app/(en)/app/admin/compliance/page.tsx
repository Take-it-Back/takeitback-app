import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { COMPLIANCE_VIEW_ROLES } from "@/lib/adminNav";
import { formatDay, formatWhen } from "@/lib/adminFormat";
import { Empty, Kpi, LoadError, PageHead, Pill } from "@/components/admin/AdminBits";
import { actionLabel, supportStatusLabel, topicLabel } from "@/lib/adminLabels";
import ActionForm from "@/components/admin/ActionForm";
import { saveReviewNote } from "../actions";

export const metadata: Metadata = { title: "Compliance", robots: { index: false } };
export const dynamic = "force-dynamic";

type Overview = {
  total_users: number; health_consented: number; sms_consented: number; data_tickets_open: number; data_tickets_closed: number;
  recent_data_tickets: { id: string; number: number; email: string; topic: string; subject: string; status: string; created_at: string }[];
  recent_compliance_audit?: { at: string; admin_email: string | null; action: string; reason: string | null }[];
};

export default async function CompliancePage() {
  const { supabase, role } = await requireAdminPage(COMPLIANCE_VIEW_ROLES);
  const ov = await adminRpc<Overview>(supabase, "admin_compliance_overview");
  const notes = await adminRpc<{ at: string; admin_email: string | null; reason: string | null }[]>(supabase, "admin_review_notes", { p_action: "compliance_note" });
  return (
    <div className="admin-stack">
      <PageHead title="Compliance" purpose="Health and SMS consent, plus privacy, export, and deletion requests." />
      <section className="admin-card">
        <h2>Retention</h2>
        <p>Closed cases and their files are kept for 24 months after the case is closed. A daily job warns the person 30 days before deletion, then deletes the case and its files.</p>
      </section>
      {ov.error ? <LoadError what="compliance" retryHref="/app/admin/compliance" /> : null}
      {ov.data ? (
        <>
          <div className="admin-kpis">
            <Kpi label="Health consent" value={`${ov.data.health_consented} / ${ov.data.total_users}`} />
            <Kpi label="SMS consent" value={`${ov.data.sms_consented} / ${ov.data.total_users}`} />
            <Kpi label="Open data requests" value={String(ov.data.data_tickets_open)} />
            <Kpi label="Closed data requests" value={String(ov.data.data_tickets_closed)} />
          </div>
          <section className="admin-card">
            <h2>Privacy, export, and deletion tickets</h2>
            {ov.data.recent_data_tickets.length ? ov.data.recent_data_tickets.map((t) => (
              <div key={t.id} className="admin-row" style={{ justifyContent: "space-between", padding: "8px 0" }}>
                <a href={`/app/admin/support?id=${t.id}`}>#{t.number} {t.subject} · {t.email}</a>
                <span className="admin-muted">{topicLabel(t.topic)} · <Pill status={t.status}>{supportStatusLabel(t.status)}</Pill> · {formatDay(t.created_at)}</span>
              </div>
            )) : <Empty>No privacy, export, or deletion tickets on file.</Empty>}
          </section>
          <section className="admin-card">
            <h2>Recent compliance and billing actions</h2>
            {(ov.data.recent_compliance_audit || []).length ? (ov.data.recent_compliance_audit || []).map((a, i) => (
              <div key={i} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
                <span>{actionLabel(a.action)} · {a.admin_email || "System"}</span>
                <span className="admin-muted">{formatWhen(a.at)}</span>
              </div>
            )) : <Empty>No compliance or billing actions recorded yet.</Empty>}
          </section>
          <section className="admin-card">
            <h2>Compliance notes</h2>
            {notes.error ? <LoadError what="compliance notes" retryHref="/app/admin/compliance" /> : null}
            {(notes.data || []).map((n, i) => <p key={i}>{n.reason}<span className="admin-muted"> · {n.admin_email || "Admin"} · {formatWhen(n.at)}</span></p>)}
            {role !== "readonly" ? (
              <ActionForm action={saveReviewNote} submitLabel="Save compliance note">
                <input type="hidden" name="action" value="compliance_note" />
                <input type="hidden" name="target" value="compliance" />
                <label className="admin-field"><span>Note</span><textarea name="body" required minLength={3} /></label>
              </ActionForm>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
