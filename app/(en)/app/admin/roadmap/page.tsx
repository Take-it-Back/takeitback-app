import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { ROADMAP_VIEW_ROLES } from "@/lib/adminNav";
import { Empty, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import { laneLabel, priorityLabel } from "@/lib/adminLabels";
import ActionForm from "@/components/admin/ActionForm";
import { saveRoadmapItem } from "../actions";

export const metadata: Metadata = { title: "Roadmap", robots: { index: false } };
export const dynamic = "force-dynamic";

type Item = { id: string; title: string; detail: string | null; lane: string; priority: string; area: string | null; blocked_reason: string | null };

export default async function RoadmapPage() {
  const { supabase, role } = await requireAdminPage(ROADMAP_VIEW_ROLES);
  const list = await adminRpc<Item[]>(supabase, "admin_roadmap_list");
  const lanes = ["now", "next", "later", "done", "declined"];
  return (
    <div className="admin-stack">
      <PageHead title="Roadmap" purpose="The Take it Back roadmap. This is the same list the Squared Away Labs hub syncs." />
      {list.missing ? <MissingMigration /> : null}
      {list.error && !list.missing ? <LoadError what="the roadmap" retryHref="/app/admin/roadmap" /> : null}
      {lanes.map((lane) => {
        const items = (list.data || []).filter((i) => i.lane === lane);
        return (
          <section key={lane} className="admin-card">
            <h2>{laneLabel(lane)}</h2>
            {items.length ? items.map((i) => (
              <div key={i.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <div className="admin-row" style={{ justifyContent: "space-between" }}>
                  <strong>{i.title}</strong>
                  <Pill status={i.priority}>{priorityLabel(i.priority)}</Pill>
                </div>
                <p className="admin-muted">{i.detail || i.area || ""}{i.blocked_reason ? ` · ${i.blocked_reason}` : ""}</p>
              </div>
            )) : <Empty>Nothing in {laneLabel(lane)}.</Empty>}
          </section>
        );
      })}
      {role === "owner" || role === "admin" ? (
        <section className="admin-card">
          <h2>Add or update an item</h2>
          <ActionForm action={saveRoadmapItem} submitLabel="Save roadmap item">
            <label className="admin-field"><span>Existing id, if updating</span><input name="id" /></label>
            <label className="admin-field"><span>Title</span><input name="title" required /></label>
            <label className="admin-field"><span>Detail</span><textarea name="detail" /></label>
            <label className="admin-field"><span>Lane</span>
              <select name="lane" defaultValue="later">{lanes.map((l) => <option key={l} value={l}>{laneLabel(l)}</option>)}</select>
            </label>
            <label className="admin-field"><span>Priority</span>
              <select name="priority" defaultValue="normal"><option value="critical">Critical</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select>
            </label>
            <label className="admin-field"><span>Area</span><input name="area" /></label>
            <label className="admin-field"><span>Blocked reason</span><input name="blocked_reason" /></label>
          </ActionForm>
        </section>
      ) : null}
    </div>
  );
}
