import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { ROADMAP_VIEW_ROLES } from "@/lib/adminNav";
import { Empty, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import { laneLabel, priorityLabel } from "@/lib/adminLabels";
import { formatDay } from "@/lib/adminFormat";
import ActionForm from "@/components/admin/ActionForm";
import { saveRoadmapItem } from "../actions";

export const metadata: Metadata = { title: "Roadmap", robots: { index: false } };
export const dynamic = "force-dynamic";

type Item = { id: string; title: string; detail: string | null; lane: string; priority: string; area: string | null; blocked_reason: string | null; target_on: string | null; declined_reason: string | null };

function ItemForm({ item, lanes }: { item?: Item; lanes: string[] }) {
  return (
    <ActionForm action={saveRoadmapItem} submitLabel={item ? "Save changes" : "Add item"}>
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <label className="admin-field"><span>Title</span><input name="title" required defaultValue={item?.title || ""} /></label>
      <label className="admin-field"><span>Detail</span><textarea name="detail" defaultValue={item?.detail || ""} /></label>
      <label className="admin-field"><span>Lane</span>
        <select name="lane" defaultValue={item?.lane || "later"}>{lanes.map((l) => <option key={l} value={l}>{laneLabel(l)}</option>)}</select>
      </label>
      <label className="admin-field"><span>Priority</span>
        <select name="priority" defaultValue={item?.priority || "normal"}><option value="critical">Critical</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select>
      </label>
      <label className="admin-field"><span>Area</span><input name="area" defaultValue={item?.area || ""} /></label>
      <label className="admin-field"><span>Target date</span><input name="target_on" type="date" defaultValue={item?.target_on || ""} /></label>
      <label className="admin-field"><span>Blocked reason</span><input name="blocked_reason" defaultValue={item?.blocked_reason || ""} /></label>
      <label className="admin-field"><span>Declined reason</span><input name="declined_reason" defaultValue={item?.declined_reason || ""} /></label>
    </ActionForm>
  );
}

export default async function RoadmapPage() {
  const { supabase, role } = await requireAdminPage(ROADMAP_VIEW_ROLES);
  const list = await adminRpc<Item[]>(supabase, "admin_roadmap_list");
  const lanes = ["now", "next", "later", "done", "declined"];
  const canWrite = role === "owner" || role === "admin";
  const open = ["now", "next", "later"];
  return (
    <div className="admin-stack">
      <PageHead title="Roadmap" purpose="The Take it Back roadmap. This is the same list the Squared Away Labs hub syncs." />
      {list.missing ? <MissingMigration /> : null}
      {list.error && !list.missing ? <LoadError what="the roadmap" retryHref="/app/admin/roadmap" /> : null}
      {open.map((lane) => {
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
                <p className="admin-muted">{i.detail || i.area || ""}{i.target_on ? ` · ${formatDay(i.target_on)}` : ""}{i.blocked_reason ? ` · ${i.blocked_reason}` : ""}</p>
                {canWrite ? <details><summary className="admin-btn">Edit</summary><ItemForm item={i} lanes={lanes} /></details> : null}
              </div>
            )) : <Empty>Nothing in {laneLabel(lane)}.</Empty>}
          </section>
        );
      })}
      {["done", "declined"].map((lane) => {
        const items = (list.data || []).filter((i) => i.lane === lane);
        return (
          <details key={lane} className="admin-card">
            <summary><strong>{laneLabel(lane)}</strong> · {items.length}</summary>
            {items.map((i) => (
              <div key={i.id} style={{ padding: "8px 0" }}>
                <strong>{i.title}</strong>
                <p className="admin-muted">{i.declined_reason || i.detail || ""}</p>
                {canWrite ? <details><summary className="admin-btn">Edit</summary><ItemForm item={i} lanes={lanes} /></details> : null}
              </div>
            ))}
          </details>
        );
      })}
      {canWrite ? (
        <section className="admin-card">
          <h2>Add an item</h2>
          <ItemForm lanes={lanes} />
        </section>
      ) : null}
    </div>
  );
}
