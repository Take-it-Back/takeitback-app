import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { HEALTH_VIEW_ROLES } from "@/lib/adminNav";
import { formatWhen } from "@/lib/adminFormat";
import { areaLabel, fightLabel } from "@/lib/adminLabels";
import { SCHEDULED_JOBS, nextRunLabel, scheduleLabel, pgCronLabel, pgScheduleLabel } from "@/lib/adminJobs";
import { plainError } from "@/lib/plainError";
import { readIntegrations } from "@/lib/adminOps";
import type { Category } from "@/lib/types";
import { ActionRow, Empty, Kpi, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import { IntegrationList } from "@/components/admin/IntegrationWait";
import ActionForm from "@/components/admin/ActionForm";
import { releaseStuckCase, rerunJob } from "../actions";

export const metadata: Metadata = { title: "System health and jobs", robots: { index: false } };
export const dynamic = "force-dynamic";

type Uptime = { checked_at: string | null; parts: { name: string; up: boolean; uptime_24h: number | null; uptime_30d: number | null }[]; incidents: { part: string; began: string; ended: string; minutes: number; ongoing: boolean }[] };
type JobState = { runs: { job: string; source: string; started_at: string; finished_at: string | null; ok: boolean | null; error: string | null }[]; pg_cron: { name: string; schedule: string; active: boolean; last_status?: string | null; last_end?: string | null; last_message?: string | null }[] };

export default async function HealthPage() {
  const { supabase, role } = await requireAdminPage(HEALTH_VIEW_ROLES);
  const health = await adminRpc<{ ai_failures: { area: string; message: string; n: number; last_at: string }[]; other_errors: { area: string; message: string; n: number; last_at: string }[]; stuck: { id: string; category: Category; updated_at: string }[]; errors_24h: number; errors_7d: number; ai_24h: number }>(supabase, "admin_health");
  const uptime = await adminRpc<Uptime>(supabase, "uptime_status");
  const jobs = await adminRpc<JobState>(supabase, "admin_job_runs");
  const costs = role === "owner" || role === "admin" ? await adminRpc<{ kind: string; calls: number; avg_in: number; avg_out: number; model: string }[]>(supabase, "admin_ai_costs") : null;
  const pin = Number(process.env.AI_PRICE_IN || 2);
  const pout = Number(process.env.AI_PRICE_OUT || 10);
  const integrations = await readIntegrations();
  const parts = uptime.data?.parts || [];
  const down = parts.filter((p) => !p.up);
  const last = (id: string) => jobs.data?.runs.find((r) => r.job === id);
  return (
    <div className="admin-stack">
      <PageHead title="System health and jobs" purpose="Uptime, grouped errors, stuck scans, scheduled jobs, and which services are switched on." />
      {health.missing ? <MissingMigration /> : null}
      {health.error && !health.missing ? <LoadError what="health" retryHref="/app/admin/health" /> : null}
      {uptime.error ? <LoadError what="uptime" retryHref="/app/admin/health" /> : null}
      {health.data ? (
        <div className="admin-kpis">
          <Kpi label="Errors, 24 hours" value={String(health.data.errors_24h)} />
          <Kpi label="Errors, 7 days" value={String(health.data.errors_7d)} />
          <Kpi label="AI runs, 24 hours" value={String(health.data.ai_24h)} />
          <Kpi label="Uptime" value={!parts.length ? "Unknown" : down.length ? "Needs a check" : "OK"} sub={uptime.data?.checked_at ? `Checked ${formatWhen(uptime.data.checked_at)}` : undefined} />
        </div>
      ) : null}
      <section className="admin-card">
        <h2>Uptime parts</h2>
        {parts.length ? parts.map((p) => (
          <div key={p.name} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
            <span>{p.name}</span>
            <Pill status={p.up ? "active" : "failed"}>{p.up ? "Up" : "Down"} · {p.uptime_24h == null ? "n/a" : `${p.uptime_24h}%`} today · {p.uptime_30d == null ? "n/a" : `${p.uptime_30d}%`} over 30 days</Pill>
          </div>
        )) : <Empty>No uptime parts reported.</Empty>}
        {(uptime.data?.incidents || []).slice(0, 5).map((i) => (
          <p key={`${i.part}-${i.began}`} className="admin-muted">{i.part} · {i.ongoing ? "ongoing" : `${i.minutes} min`} · {formatWhen(i.began)}</p>
        ))}
      </section>
      <section className="admin-card">
        <h2>Stuck scans</h2>
        {health.data?.stuck.length ? health.data.stuck.map((c) => (
          <div key={c.id} className="admin-stack admin-list-item">
            <div className="admin-row" style={{ justifyContent: "space-between" }}>
              <a href={`/app/admin/cases?id=${c.id}`}>{fightLabel(c.category)} stuck reading</a>
              <span className="admin-muted">{formatWhen(c.updated_at)}</span>
            </div>
            {role === "owner" || role === "admin" || role === "support" ? (
              <ActionRow title="Release stuck scan">
              <ActionForm action={releaseStuckCase} submitLabel="Release stuck scan">
                <input type="hidden" name="caseId" value={c.id} />
                <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
              </ActionForm>
              </ActionRow>
            ) : null}
          </div>
        )) : <Empty>No scans are stuck.</Empty>}
      </section>
      <section className="admin-card">
        <h2>AI usage and cost, 30 days</h2>
        {costs?.error ? <LoadError what="AI usage" retryHref="/app/admin/health" /> : null}
        {costs?.data?.length ? costs.data.map((c) => {
          const cost = (Number(c.avg_in) * pin + Number(c.avg_out) * pout) / 1e6;
          return (
            <div key={c.kind} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
              <span>{areaLabel(c.kind)} · {c.model}</span>
              <span>{c.calls} calls · {Math.round(c.avg_in)} in · {Math.round(c.avg_out)} out · about ${cost.toFixed(3)} each</span>
            </div>
          );
        }) : costs ? <Empty>No AI calls in the last 30 days.</Empty> : <p className="admin-muted">AI cost is shown to an owner or admin.</p>}
        {costs?.data?.length ? <p className="admin-muted">Estimated at ${pin} in and ${pout} out per million tokens.</p> : null}
      </section>
      <section className="admin-card">
        <h2>AI failures, grouped</h2>
        {health.data?.ai_failures.length ? health.data.ai_failures.map((f) => (
          <div key={`${f.area}-${f.message}`} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
            <span>{areaLabel(f.area)}: {plainError(f.message)}</span><Pill status="failed">{f.n}</Pill>
          </div>
        )) : <Empty>No AI failures this week.</Empty>}
      </section>
      <section className="admin-card">
        <h2>Other errors, grouped</h2>
        {health.data?.other_errors.length ? health.data.other_errors.map((f) => (
          <div key={`${f.area}-${f.message}`} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
            <span>{areaLabel(f.area)}: {plainError(f.message)}</span><Pill status="failed">{f.n}</Pill>
          </div>
        )) : <Empty>No other errors this week.</Empty>}
      </section>
      <section className="admin-card">
        <h2>Scheduled jobs</h2>
        {jobs.missing ? <MissingMigration /> : null}
        {jobs.error && !jobs.missing ? <LoadError what="job runs" retryHref="/app/admin/health" /> : null}
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Job</th><th>Schedule</th><th>Last run</th><th>Result</th><th>Next run</th></tr></thead>
            <tbody>
              {SCHEDULED_JOBS.map((job) => {
                const run = last(job.id);
                return (
                  <tr key={job.id}>
                    <td data-label="Job">{job.name}</td>
                    <td data-label="Schedule">{scheduleLabel(job)}</td>
                    <td data-label="Last run">{run ? formatWhen(run.finished_at || run.started_at) : "No run recorded yet"}</td>
                    <td data-label="Result">{run ? (run.ok ? "Succeeded" : plainError(run.error) || "Failed") : "No result yet"}</td>
                    <td data-label="Next run">{nextRunLabel(job.id)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {(jobs.data?.pg_cron || []).length ? (
          <>
            <h3>Database jobs</h3>
            {jobs.data!.pg_cron.map((j) => <div key={j.name}>{pgCronLabel(j.name)} · {pgScheduleLabel(j.schedule)} · {j.active ? "On" : "Off"} · {j.last_status ? `${j.last_status}${j.last_end ? ` · ${formatWhen(j.last_end)}` : ""}` : "No database result yet"}</div>)}
          </>
        ) : null}
        {role === "owner" || role === "admin" ? SCHEDULED_JOBS.filter((j) => j.manual).map((job) => (
          <ActionForm key={job.id} action={rerunJob} submitLabel={`Run ${job.name} now`} confirm={`Run ${job.name} now?`}>
            <input type="hidden" name="job" value={job.id} />
            <input type="hidden" name="reason" value="Run now from System health" />
          </ActionForm>
        )) : null}
      </section>
      <section className="admin-card">
        <h2>Integrations</h2>
        <IntegrationList status={integrations} />
      </section>
    </div>
  );
}
