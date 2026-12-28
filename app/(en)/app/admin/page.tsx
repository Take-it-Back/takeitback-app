import Link from "next/link";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { formatWhen, moneyDollars } from "@/lib/adminFormat";
import { actionLabel, areaLabel, fightLabel, needsYouCount } from "@/lib/adminLabels";
import { plainError } from "@/lib/plainError";
import { CATEGORY_INFO } from "@/lib/rules";
import type { Category } from "@/lib/types";
import { Empty, Kpi, LoadError, MissingMigration, PageHead, Pill } from "@/components/admin/AdminBits";
import { BarChart } from "@/components/admin/AdminChart";

export const metadata: Metadata = { title: "Overview", robots: { index: false } };
export const dynamic = "force-dynamic";

type Overview = {
  totals: Record<string, number>;
  by_category: Record<string, number>;
  funnel?: Record<string, number>;
};
type Health = { ai_failures: { area: string; message: string; n: number; last_at: string }[]; stuck: { id: string; category: string; updated_at: string }[]; errors_7d: number };
type Badges = { open_support: number; needs_help: number; stuck: number; past_due: number; privacy_open: number };

export default async function AdminPage() {
  const { supabase, role } = await requireAdminPage();
  const [overview, health, badges, audit] = await Promise.all([
    adminRpc<Overview>(supabase, "admin_overview"),
    role === "marketing" ? Promise.resolve({ data: null, error: null, missing: false }) : adminRpc<Health>(supabase, "admin_health"),
    adminRpc<Badges>(supabase, "admin_badges"),
    adminRpc<{ rows?: { at: string; admin_email: string | null; action: string; reason: string | null }[] } | { at: string; admin_email: string | null; action: string; reason: string | null }[]>(supabase, "admin_audit_recent", { p_limit: 8 }),
  ]);
  if (overview.missing || health.missing) {
    return (<><PageHead title="Overview" purpose="What needs you today, and how the app is doing." /><MissingMigration /></>);
  }
  if (overview.error || !overview.data) {
    return (<><PageHead title="Overview" purpose="What needs you today, and how the app is doing." /><LoadError what="the overview" retryHref="/app/admin" /></>);
  }
  const t = overview.data.totals;
  const b = badges.data;
  const h = health.data;
  const auditRows = Array.isArray(audit.data) ? audit.data : audit.data?.rows ?? [];
  const needsTotal = needsYouCount(b);
  const needs = [
    b?.open_support ? { href: "/app/admin/support", label: `${b.open_support} support request${b.open_support === 1 ? "" : "s"} waiting` } : null,
    b?.stuck ? { href: "/app/admin/cases?status=stuck", label: `${b.stuck} scan${b.stuck === 1 ? "" : "s"} stuck reading` } : null,
    b?.needs_help ? { href: "/app/admin/cases?status=needs_help", label: `${b.needs_help} case${b.needs_help === 1 ? "" : "s"} ${b.needs_help === 1 ? "needs" : "need"} a person` } : null,
    b?.past_due ? { href: "/app/admin/billing", label: `${b.past_due} payment${b.past_due === 1 ? "" : "s"} past due` } : null,
    b?.privacy_open ? { href: "/app/admin/compliance", label: `${b.privacy_open} privacy or deletion request${b.privacy_open === 1 ? "" : "s"}` } : null,
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <div className="admin-stack">
      <PageHead title="Overview" purpose="What needs you today, and how Take it Back is doing." />
      <div className="admin-kpis">
        <Kpi label="Users" value={String(t.users ?? 0)} />
        <Kpi label="Premium" value={String(t.premium ?? 0)} sub={`${t.trialing ?? 0} on trial`} />
        <Kpi label="Open cases" value={String(t.open_cases ?? 0)} sub={`${t.needs_help ?? 0} need a person`} />
        <Kpi label="Taken back" value={moneyDollars(t.taken_back)} sub={`${moneyDollars(t.in_play)} still in play`} />
      </div>
      <section className="admin-card" id="needs">
        <h2>Needs you {needsTotal}</h2>
        {needs.length ? (
          <div className="admin-needs">
            {needs.map((n) => <a key={n.href} href={n.href}><span>{n.label}</span><span>Open</span></a>)}
          </div>
        ) : <Empty>Nothing is waiting. New support requests, stuck scans, and failed payments will show up here.</Empty>}
      </section>
      <BarChart
        title="Funnel"
        valueLabel="People"
        rows={[
          { label: "Signed up", value: overview.data.funnel?.signed_up ?? 0 },
          { label: "Scanned", value: overview.data.funnel?.scanned ?? 0 },
          { label: "Wrote a letter", value: overview.data.funnel?.wrote_letter ?? 0 },
          { label: "Sent a letter", value: overview.data.funnel?.sent_letter ?? 0 },
          { label: "Premium", value: overview.data.funnel?.premium ?? 0 },
        ]}
      />
      <BarChart
        title="Cases by fight"
        valueLabel="Cases"
        rows={(Object.keys(CATEGORY_INFO) as Category[]).map((k) => ({ label: fightLabel(k), value: overview.data?.by_category?.[k] ?? 0 }))}
      />
      <section className="admin-card">
        <h2>Health summary</h2>
        {h?.ai_failures?.length ? h.ai_failures.slice(0, 4).map((f) => (
          <div key={`${f.area}-${f.message}`} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
            <span>{areaLabel(f.area)}: {plainError(f.message)}</span><Pill status="failed">{f.n}</Pill>
          </div>
        )) : <Empty>No grouped AI failures this week.</Empty>}
        <p className="admin-muted" style={{ marginBottom: 0 }}><Link href="/app/admin/health">Open system health and jobs</Link></p>
      </section>
      <section className="admin-card">
        <h2>Recent activity</h2>
        {auditRows.length ? auditRows.map((e, i) => (
          <div key={i} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
            <span>{actionLabel(e.action)} · {e.admin_email || "System"}</span>
            <span className="admin-muted">{formatWhen(e.at)}</span>
          </div>
        )) : <Empty>Admin changes will appear here after the first audited action.</Empty>}
      </section>
    </div>
  );
}
