import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { AUDIT_VIEW_ROLES } from "@/lib/adminNav";
import { formatWhen } from "@/lib/adminFormat";
import { actionLabel, targetLabel } from "@/lib/adminLabels";
import { Empty, LoadError, MissingMigration, PageHead } from "@/components/admin/AdminBits";

export const metadata: Metadata = { title: "Audit log", robots: { index: false } };
export const dynamic = "force-dynamic";

type Row = { id: number; at: string; admin_email: string | null; action: string; target_type: string | null; target_id: string | null; reason: string | null };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase } = await requireAdminPage(AUDIT_VIEW_ROLES);
  const sp = await searchParams;
  const list = await adminRpc<{ total: number; rows: Row[] }>(supabase, "admin_audit_list", { p_search: sp.q || "", p_limit: 50, p_offset: 0 });
  return (
    <div className="admin-stack">
      <PageHead title="Audit log" purpose="Every admin change. Entries cannot be edited or deleted." />
      <form className="admin-filters" method="get">
        <input type="search" name="q" defaultValue={sp.q || ""} placeholder="Admin, action, or reason" />
        <button className="admin-btn" type="submit">Search</button>
      </form>
      {list.missing ? <MissingMigration /> : null}
      {list.error && !list.missing ? <LoadError what="the audit log" retryHref="/app/admin/audit" /> : null}
      {list.data && !list.data.rows.length ? <Empty>No admin changes recorded yet.</Empty> : null}
      {list.data?.rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>When</th><th>Who</th><th>What</th><th>On</th><th>Why</th></tr></thead>
            <tbody>
              {list.data.rows.map((e) => (
                <tr key={e.id}>
                  <td data-label="When">{formatWhen(e.at)}</td>
                  <td data-label="Who">{e.admin_email || "System"}</td>
                  <td data-label="What">{actionLabel(e.action)}</td>
                  <td data-label="On">{targetLabel(e.target_type)}</td>
                  <td data-label="Why">{e.reason || "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
