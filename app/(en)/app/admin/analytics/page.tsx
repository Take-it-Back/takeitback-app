import Link from "next/link";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { RETENTION_VIEW_ROLES } from "@/lib/adminNav";
import { Empty, Kpi, LoadError, PageHead } from "@/components/admin/AdminBits";
import { DayChart } from "@/components/admin/AdminChart";
import { formatDay } from "@/lib/adminFormat";
import { platformLabel } from "@/lib/adminLabels";
import { ImportSpend, NewCampaign } from "../marketing/Forms";

export const metadata: Metadata = { title: "Analytics", robots: { index: false } };
export const dynamic = "force-dynamic";

type Cohort = { cohort_week: string; signups: number; activated_7d: number; active_w1: number; active_w2: number; active_w4: number; paid: number };
type Marketing = {
  channels: { channel: string; signups: number; activated: number; trials: number; paid: number }[];
  daily: { date: string; signups: number }[];
  spend: { platform: string; spend_cents: number }[];
  new_paying: number;
  attributed_share: number | null;
};

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { supabase, role } = await requireAdminPage(RETENTION_VIEW_ROLES);
  const view = (await searchParams).view === "marketing" ? "marketing" : "retention";
  const cohorts = await adminRpc<Cohort[]>(supabase, "admin_retention_cohorts", { p_weeks: 12 });
  const marketing = await adminRpc<Marketing>(supabase, "admin_marketing", { p_days: 30 });
  const waitlist = await adminRpc<{ id: number; email: string; platform: string; created_at: string }[]>(supabase, "admin_waitlist");
  const spend = (marketing.data?.spend || []).reduce((s, r) => s + r.spend_cents, 0) / 100;
  const signups = (marketing.data?.channels || []).reduce((s, r) => s + r.signups, 0);

  return (
    <div className="admin-stack">
      <PageHead title="Analytics" purpose="Growth, activation, retention, and where signups come from." />
      <div className="admin-row">
        <Link className={`admin-btn${view === "retention" ? " primary" : ""}`} href="/app/admin/analytics?view=retention">Retention</Link>
        <Link className={`admin-btn${view === "marketing" ? " primary" : ""}`} href="/app/admin/analytics?view=marketing">Marketing</Link>
      </div>
      {view === "retention" ? (
        <>
          {cohorts.error ? <LoadError what="retention" retryHref="/app/admin/analytics" /> : null}
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Signup week</th><th>Signups</th><th>Activated</th><th>Week 1</th><th>Week 4</th><th>Paid</th></tr></thead>
              <tbody>
                {(cohorts.data || []).map((r) => (
                  <tr key={r.cohort_week}>
                    <td data-label="Week">{formatDay(r.cohort_week)}</td>
                    <td data-label="Signups" className="num">{r.signups}</td>
                    <td data-label="Activated" className="num">{r.activated_7d}</td>
                    <td data-label="Week 1" className="num">{r.active_w1}</td>
                    <td data-label="Week 4" className="num">{r.active_w4}</td>
                    <td data-label="Paid" className="num">{r.paid}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cohorts.data && !cohorts.data.length ? <Empty>No signup cohorts in the last 12 weeks.</Empty> : null}
        </>
      ) : (
        <>
          {marketing.error ? <LoadError what="marketing" retryHref="/app/admin/analytics?view=marketing" /> : null}
          <div className="admin-kpis">
            <Kpi label="Signups, 30 days" value={String(signups)} sub={`${marketing.data?.attributed_share ?? 0}% have a known source`} />
            <Kpi label="Ad spend" value={`$${spend.toFixed(0)}`} />
            <Kpi label="New paying" value={String(marketing.data?.new_paying ?? 0)} />
            <Kpi label="Waitlist" value={String(waitlist.data?.length ?? 0)} />
          </div>
          <DayChart title="Signups by day" points={(marketing.data?.daily || []).map((d) => ({ date: d.date, value: d.signups }))} />
          {role !== "readonly" ? (
            <>
              <section className="admin-card"><h2>Import ad spend</h2><ImportSpend /></section>
              <section className="admin-card"><h2>Plan a campaign</h2><NewCampaign /></section>
            </>
          ) : null}
          <section className="admin-card">
            <h2>App waitlist</h2>
            {(waitlist.data || []).length ? (waitlist.data || []).map((w) => <div key={w.id}>{w.email} · {platformLabel(w.platform)}</div>) : <Empty>No waitlist signups yet.</Empty>}
          </section>
        </>
      )}
    </div>
  );
}
