import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { COMPLIANCE_VIEW_ROLES } from "@/lib/adminNav";
import { formatDay } from "@/lib/adminFormat";
import { Empty, Kpi, LoadError, PageHead, Pill, WaitingOn } from "@/components/admin/AdminBits";
import { supportStatusLabel, topicLabel } from "@/lib/adminLabels";
import ActionForm from "@/components/admin/ActionForm";
import { saveReviewNote } from "../actions";

export const metadata: Metadata = { title: "Compliance", robots: { index: false } };
export const dynamic = "force-dynamic";

type Overview = {
  total_users: number; health_consented: number; sms_consented: number; data_tickets_open: number; data_tickets_closed: number;
  recent_data_tickets: { id: string; number: number; email: string; topic: string; subject: string; status: string; created_at: string }[];
};

export default async function CompliancePage() {
  const { supabase, role } = await requireAdminPage(COMPLIANCE_VIEW_ROLES);
  const ov = await adminRpc<Overview>(supabase, "admin_compliance_overview");
  return (
    <div className="admin-stack">
      <PageHead title="Compliance" purpose="Health and SMS consent, plus privacy, export, and deletion requests." />
      <WaitingOn what="automatic retention purge approval" who="lawyer and owner" />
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
          {role !== "readonly" ? (
            <section className="admin-card">
              <h2>Compliance note</h2>
              <ActionForm action={saveReviewNote} submitLabel="Save compliance note">
                <input type="hidden" name="action" value="compliance_note" />
                <input type="hidden" name="target" value="compliance" />
                <label className="admin-field"><span>Note</span><textarea name="body" required minLength={3} /></label>
              </ActionForm>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
