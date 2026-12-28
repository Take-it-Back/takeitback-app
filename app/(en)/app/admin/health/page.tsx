import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { HEALTH_VIEW_ROLES } from "@/lib/adminNav";
import { formatWhen } from "@/lib/adminFormat";
import { areaLabel, fightLabel } from "@/lib/adminLabels";
import type { Category } from "@/lib/types";
import { Empty, Kpi, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import ActionForm from "@/components/admin/ActionForm";
import { releaseStuckCase } from "../actions";

export const metadata: Metadata = { title: "System health and jobs", robots: { index: false } };
export const dynamic = "force-dynamic";

const JOBS = [
  ["Uptime check", "Every minute"],
  ["Release stuck scans", "Every 15 minutes"],
  ["Daily reminders", "6:30 PM UTC"],
  ["Daily metrics", "1:30 AM UTC"],
  ["Data retention", "3:00 AM UTC"],
];

export default async function HealthPage() {
  const { supabase, role } = await requireAdminPage(HEALTH_VIEW_ROLES);
  const health = await adminRpc<{ ai_failures: { area: string; message: string; n: number; last_at: string }[]; other_errors: { area: string; message: string; n: number; last_at: string }[]; stuck: { id: string; category: Category; updated_at: string }[]; errors_24h: number; errors_7d: number; ai_24h: number }>(supabase, "admin_health");
  const uptime = await adminRpc<{ ok?: boolean }>(supabase, "uptime_status");
  const services = [
    ["AI reading", Boolean(process.env.ANTHROPIC_API_KEY)],
    ["Stripe", Boolean(process.env.STRIPE_SECRET_KEY)],
    ["Resend email", Boolean(process.env.RESEND_API_KEY)],
    ["Browser push", Boolean(process.env.VAPID_PRIVATE_KEY)],
    ["Certified mail", Boolean(process.env.LOB_API_KEY)],
    ["Fax", Boolean(process.env.TELNYX_API_KEY)],
    ["Cron secret", Boolean(process.env.CRON_SECRET)],
  ] as const;
  return (
    <div className="admin-stack">
      <PageHead title="System health and jobs" purpose="Uptime, grouped errors, stuck scans, scheduled jobs, and which services are switched on." />
      {health.missing ? <MissingMigration /> : null}
      {health.error && !health.missing ? <LoadError what="health" retryHref="/app/admin/health" /> : null}
      {health.data ? (
        <div className="admin-kpis">
          <Kpi label="Errors, 24 hours" value={String(health.data.errors_24h)} />
          <Kpi label="Errors, 7 days" value={String(health.data.errors_7d)} />
          <Kpi label="AI runs, 24 hours" value={String(health.data.ai_24h)} />
          <Kpi label="Uptime" value={uptime.data?.ok === false ? "Needs a check" : "OK"} />
        </div>
      ) : null}
      <section className="admin-card">
        <h2>Stuck scans</h2>
        {health.data?.stuck.length ? health.data.stuck.map((c) => (
          <div key={c.id} className="admin-stack" style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
            <div className="admin-row" style={{ justifyContent: "space-between" }}>
              <a href={`/app/admin/cases?id=${c.id}`}>{fightLabel(c.category)} stuck reading</a>
              <span className="admin-muted">{formatWhen(c.updated_at)}</span>
            </div>
            {role !== "readonly" ? (
              <ActionForm action={releaseStuckCase} submitLabel="Release stuck scan">
                <input type="hidden" name="caseId" value={c.id} />
                <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
              </ActionForm>
            ) : null}
          </div>
        )) : <Empty>No scans are stuck.</Empty>}
      </section>
      <section className="admin-card">
        <h2>AI failures, grouped</h2>
        {health.data?.ai_failures.length ? health.data.ai_failures.map((f) => (
          <div key={`${f.area}-${f.message}`} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
            <span>{areaLabel(f.area)}: {f.message}</span><Pill status="failed">{f.n}</Pill>
          </div>
        )) : <Empty>No AI failures this week.</Empty>}
      </section>
      <section className="admin-card">
        <h2>Other errors, grouped</h2>
        {health.data?.other_errors.length ? health.data.other_errors.map((f) => (
          <div key={`${f.area}-${f.message}`} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
            <span>{areaLabel(f.area)}: {f.message}</span><Pill status="failed">{f.n}</Pill>
          </div>
        )) : <Empty>No other errors this week.</Empty>}
      </section>
      <section className="admin-card">
        <h2>Scheduled jobs</h2>
        {JOBS.map(([name, when]) => <div key={name} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}><span>{name}</span><span className="admin-muted">{when}</span></div>)}
        <p className="admin-muted">Jobs reject any call that does not carry the cron secret.</p>
      </section>
      <section className="admin-card">
        <h2>Integrations</h2>
        {services.map(([name, on]) => <div key={name} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}><span>{name}</span><Pill status={on ? "active" : "waiting"}>{on ? "On" : "Waiting on key"}</Pill></div>)}
      </section>
    </div>
  );
}
