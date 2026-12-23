import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { requireAdminRole } from "@/lib/adminRole";
import { COMPLIANCE_VIEW_ROLES } from "@/lib/adminBilling";

export const metadata: Metadata = { title: "Compliance and data requests", robots: { index: false } };
export const dynamic = "force-dynamic";

type DataTicket = { id: string; number: number; email: string; topic: string; subject: string; status: string; created_at: string };
type AuditRow = { at: string; admin_email: string | null; action: string; target_type: string | null; target_id: string | null; reason: string | null };
type ComplianceOverview = {
  total_users: number;
  health_consented: number;
  sms_consented: number;
  data_tickets_open: number;
  data_tickets_closed: number;
  recent_data_tickets: DataTicket[];
  recent_compliance_audit: AuditRow[];
};

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function AdminCompliancePage() {
  const { supabase } = await requireUser();
  await requireAdminRole(supabase, COMPLIANCE_VIEW_ROLES);

  const { data } = await supabase.rpc("admin_compliance_overview");
  const ov = (data as ComplianceOverview | null) ?? {
    total_users: 0,
    health_consented: 0,
    sms_consented: 0,
    data_tickets_open: 0,
    data_tickets_closed: 0,
    recent_data_tickets: [],
    recent_compliance_audit: [],
  };

  return (
    <main id="main" className="app-main wide">
      <div className="stack g20">
        <Link href="/app/admin" className="small muted">Back to admin overview</Link>
        <div className="stack g8">
          <h1 className="serif" style={{ margin: 0 }}>Compliance and data requests</h1>
          <p className="muted" style={{ margin: 0 }}>
            Consent coverage, privacy/deletion/export tickets, and recent admin compliance actions.
          </p>
        </div>

        <div className="grid3">
          <div className="card">
            <div className="small muted">Health data consent</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{ov.health_consented} / {ov.total_users}</div>
          </div>
          <div className="card">
            <div className="small muted">SMS reminder consent</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{ov.sms_consented} / {ov.total_users}</div>
          </div>
          <div className="card">
            <div className="small muted">Data & deletion requests</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{ov.data_tickets_open} open · {ov.data_tickets_closed} closed</div>
          </div>
        </div>

        <section className="card">
          <h2 style={{ marginTop: 0 }}>Recent privacy, export, and deletion tickets</h2>
          <div style={{ overflowX: "auto" }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Topic</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Opened</th>
                </tr>
              </thead>
              <tbody>
                {ov.recent_data_tickets.map((t) => (
                  <tr key={t.id}>
                    <td><Link href={`/app/admin/support/${t.id}`}>#{t.number}</Link></td>
                    <td>{t.topic}</td>
                    <td>{t.subject}</td>
                    <td>{t.status}</td>
                    <td>{day(t.created_at)}</td>
                  </tr>
                ))}
                {!ov.recent_data_tickets.length && (
                  <tr>
                    <td colSpan={5} className="muted">No privacy, export, or deletion tickets on file.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h2 style={{ marginTop: 0 }}>Recent compliance & billing audit trail</h2>
          <div style={{ overflowX: "auto" }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Admin</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {ov.recent_compliance_audit.map((a, i) => (
                  <tr key={`${a.at}-${i}`}>
                    <td>{day(a.at)}</td>
                    <td>{a.admin_email || "system"}</td>
                    <td>{a.action}</td>
                    <td>{a.target_type ? `${a.target_type}:${(a.target_id || "").slice(0, 8)}` : "none"}</td>
                    <td>{a.reason || "none"}</td>
                  </tr>
                ))}
                {!ov.recent_compliance_audit.length && (
                  <tr>
                    <td colSpan={5} className="muted">No compliance or billing audit actions recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
