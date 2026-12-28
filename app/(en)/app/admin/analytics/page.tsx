import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { RETENTION_VIEW_ROLES } from "@/lib/adminNav";
import { Empty, Kpi, LoadError, PageHead } from "@/components/admin/AdminBits";
import { DayChart } from "@/components/admin/AdminChart";
import AdminTabs from "@/components/admin/AdminTabs";
import { formatDay, moneyCents } from "@/lib/adminFormat";
import { platformLabel } from "@/lib/adminLabels";
import { ImportSpend, NewCampaign } from "../marketing/Forms";

export const metadata: Metadata = { title: "Analytics", robots: { index: false } };
export const dynamic = "force-dynamic";

type Cohort = { cohort_week: string; signups: number; activated_7d: number; active_w1: number; active_w2: number; active_w4: number; paid: number };
type Marketing = {
  channels: { channel: string; signups: number; activated: number; trials: number; paid: number }[];
  daily: { date: string; signups: number }[];
  campaigns: { utm_campaign: string; source: string | null; medium: string | null; signups: number; paid: number; spend_cents: number }[];
  spend: { platform: string; spend_cents: number; impressions?: number; clicks?: number; conversions?: number }[];
  new_paying: number;
  attributed_share: number | null;
  campaign_list: { id: string; name: string; channel: string; platform: string | null; status: string; budget_cents: number | null; start_date: string | null }[];
};

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "0%");

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ view?: string; days?: string }> }) {
  const { supabase, role } = await requireAdminPage(RETENTION_VIEW_ROLES);
  const sp = await searchParams;
  const view = sp.view === "marketing" ? "marketing" : "retention";
  const days = [7, 30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const cohorts = view === "retention" ? await adminRpc<Cohort[]>(supabase, "admin_retention_cohorts", { p_weeks: 12 }) : null;
  const marketing = view === "marketing" ? await adminRpc<Marketing>(supabase, "admin_marketing", { p_days: days }) : null;
  const waitlist = view === "marketing" ? await adminRpc<{ id: number; email: string; platform: string; created_at: string }[]>(supabase, "admin_waitlist") : null;
  const spend = (marketing?.data?.spend || []).reduce((s, r) => s + r.spend_cents, 0);
  const signups = (marketing?.data?.channels || []).reduce((s, r) => s + r.signups, 0);
  const byDay = new Map((marketing?.data?.daily || []).map((d) => [d.date, d.signups]));
  const filledDays = Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (days - 1 - i));
    const key = d.toISOString().slice(0, 10);
    return { date: key, value: byDay.get(key) ?? 0 };
  });
  const channelName = (c: string) => ({ paid: "Paid ads", organic: "Organic search", social: "Social", referral: "Referral", email: "Email", partner: "Partner", direct: "Direct", unknown: "Before tracking" }[c] || c);
  const platformName = (p: string) => p.replace(/_/g, " ");
  const statusName = (s: string) => ({ active: "Active", paused: "Paused", planned: "Planned", done: "Done" }[s] || s);
  const cac = (marketing?.data?.new_paying || 0) > 0 && spend > 0 ? spend / (marketing?.data?.new_paying || 1) : null;
  const canWrite = role === "owner" || role === "admin" || role === "marketing";

  return (
    <div className="admin-stack">
      <PageHead title="Analytics" purpose="Growth, activation, retention, and where signups come from." />
      <AdminTabs label="Analytics views" current={view === "marketing" ? "/app/admin/analytics?view=marketing" : "/app/admin/analytics?view=retention"} tabs={[
        { href: "/app/admin/analytics?view=retention", label: "Retention" },
        { href: "/app/admin/analytics?view=marketing", label: "Marketing" },
      ]} />
      {view === "retention" ? (
        <>
          {cohorts?.error ? <LoadError what="retention" retryHref="/app/admin/analytics" /> : null}
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Signup week</th><th className="num">Signups</th><th className="num">Activated</th><th className="num">Week 1</th><th className="num">Week 2</th><th className="num">Week 4</th><th className="num">Paid</th></tr></thead>
              <tbody>
                {(cohorts?.data || []).map((r) => (
                  <tr key={r.cohort_week}>
                    <td data-label="Week">{formatDay(r.cohort_week)}</td>
                    <td data-label="Signups" className="num">{r.signups}</td>
                    <td data-label="Activated" className="num">{r.activated_7d} · {pct(r.activated_7d, r.signups)}</td>
                    <td data-label="Week 1" className="num">{r.active_w1} · {pct(r.active_w1, r.signups)}</td>
                    <td data-label="Week 2" className="num">{r.active_w2} · {pct(r.active_w2, r.signups)}</td>
                    <td data-label="Week 4" className="num">{r.active_w4} · {pct(r.active_w4, r.signups)}</td>
                    <td data-label="Paid" className="num">{r.paid} · {pct(r.paid, r.signups)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cohorts?.data && !cohorts.data.length ? <Empty>No signup cohorts in the last 12 weeks.</Empty> : null}
        </>
      ) : (
        <>
          <form className="admin-filters" method="get">
            <input type="hidden" name="view" value="marketing" />
            <label className="admin-field"><span>Date range</span>
              <select name="days" defaultValue={String(days)}>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
                <option value="365">Last year</option>
              </select>
            </label>
            <button className="admin-btn" type="submit">Apply</button>
          </form>
          {marketing?.error ? <LoadError what="marketing" retryHref="/app/admin/analytics?view=marketing" /> : null}
          <div className="admin-kpis">
            <Kpi label={`Signups, ${days} days`} value={String(signups)} sub={`${marketing?.data?.attributed_share ?? 0}% have a known source`} />
            <Kpi label="Ad spend" value={moneyCents(spend)} />
            <Kpi label="Cost per paying customer" value={cac == null ? "None yet" : moneyCents(cac)} />
            <Kpi label="New paying" value={String(marketing?.data?.new_paying ?? 0)} />
            <Kpi label="Waitlist" value={String(waitlist?.data?.length ?? 0)} />
          </div>
          <DayChart title="Signups by day" points={filledDays} />
          <section className="admin-card">
            <h2>Channels</h2>
            {(marketing?.data?.channels || []).length ? (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Channel</th><th className="num">Signups</th><th className="num">Activated</th><th className="num">Trials</th><th className="num">Paid</th></tr></thead>
                  <tbody>
                    {(marketing?.data?.channels || []).map((c) => (
                      <tr key={c.channel}><td>{channelName(c.channel)}</td><td className="num">{c.signups}</td><td className="num">{c.activated}</td><td className="num">{c.trials}</td><td className="num">{c.paid}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty>No channel data in this range.</Empty>}
          </section>
          <section className="admin-card">
            <h2>Campaign performance</h2>
            {(marketing?.data?.campaigns || []).length ? (marketing?.data?.campaigns || []).map((c) => (
              <div key={`${c.utm_campaign}-${c.source}`} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
                <span>{c.utm_campaign} · {c.source || "unknown"}</span>
                <span>{c.signups} signups · {c.paid} paid · {moneyCents(c.spend_cents)} · {c.paid ? moneyCents(c.spend_cents / c.paid) : "No paying customers"} per paying</span>
              </div>
            )) : <Empty>No campaign tags in this range.</Empty>}
          </section>
          <section className="admin-card">
            <h2>Spend by platform</h2>
            {(marketing?.data?.spend || []).length ? (marketing?.data?.spend || []).map((s) => (
              <div key={s.platform} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
                <span>{platformName(s.platform)}</span><span>{moneyCents(s.spend_cents)} · {s.impressions ?? 0} impressions · {s.clicks ?? 0} clicks</span>
              </div>
            )) : <Empty>No ad spend imported for this range.</Empty>}
          </section>
          <section className="admin-card">
            <h2>Planned campaigns</h2>
            {(marketing?.data?.campaign_list || []).length ? (marketing?.data?.campaign_list || []).map((c) => (
              <div key={c.id} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
                <span>{c.name} · {channelName(c.channel)}{c.platform ? ` · ${platformName(c.platform)}` : ""}</span>
                <span>{statusName(c.status)}{c.budget_cents != null ? ` · budget ${moneyCents(c.budget_cents)}` : ""}{(c as { target_cac_cents?: number | null }).target_cac_cents != null ? ` · target ${moneyCents((c as { target_cac_cents?: number | null }).target_cac_cents)}` : ""}{c.start_date ? ` · ${formatDay(c.start_date)}` : ""}</span>
              </div>
            )) : <Empty>No planned campaigns yet.</Empty>}
          </section>
          {canWrite ? (
            <>
              <section className="admin-card"><h2>Import ad spend</h2><ImportSpend /></section>
              <section className="admin-card"><h2>Plan a campaign</h2><NewCampaign /></section>
            </>
          ) : null}
          <section className="admin-card">
            <h2>App waitlist</h2>
            {waitlist?.error ? <LoadError what="the waitlist" retryHref="/app/admin/analytics?view=marketing" /> : null}
            {(waitlist?.data || []).length ? (waitlist?.data || []).map((w) => <div key={w.id}>{w.email} · {platformLabel(w.platform)}</div>) : <Empty>No waitlist signups yet.</Empty>}
          </section>
        </>
      )}
    </div>
  );
}
