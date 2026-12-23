import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { requireAdminRole } from "@/lib/adminRole";
import { RETENTION_VIEW_ROLES } from "@/lib/adminBilling";

export const metadata: Metadata = { title: "Retention cohorts", robots: { index: false } };
export const dynamic = "force-dynamic";

type CohortRow = {
  cohort_week: string;
  signups: number;
  activated_7d: number;
  active_w1: number;
  active_w2: number;
  active_w4: number;
  paid: number;
};

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%");

export default async function AdminRetentionPage() {
  const { supabase } = await requireUser();
  await requireAdminRole(supabase, RETENTION_VIEW_ROLES);

  const { data } = await supabase.rpc("admin_retention_cohorts", { p_weeks: 12 });
  const rows = (data as CohortRow[] | null) ?? [];

  return (
    <main id="main" className="app-main wide">
      <div className="stack g20">
        <Link href="/app/admin" className="small muted">Back to admin overview</Link>
        <div className="stack g8">
          <h1 className="serif" style={{ margin: 0 }}>Retention cohorts</h1>
          <p className="muted" style={{ margin: 0 }}>
            Weekly signup cohorts showing 7-day activation (first letter sent), returning activity at weeks 1, 2, and 4, and paid conversion.
          </p>
        </div>

        <section className="card">
          <div style={{ overflowX: "auto" }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Signup week</th>
                  <th>Signups</th>
                  <th>Activated (7d)</th>
                  <th>Week 1</th>
                  <th>Week 2</th>
                  <th>Week 4</th>
                  <th>Paid</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.cohort_week}>
                    <td>{r.cohort_week}</td>
                    <td>{r.signups}</td>
                    <td>{r.activated_7d} ({pct(r.activated_7d, r.signups)})</td>
                    <td>{r.active_w1} ({pct(r.active_w1, r.signups)})</td>
                    <td>{r.active_w2} ({pct(r.active_w2, r.signups)})</td>
                    <td>{r.active_w4} ({pct(r.active_w4, r.signups)})</td>
                    <td>{r.paid} ({pct(r.paid, r.signups)})</td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={7} className="muted">No signup cohorts recorded in the last 12 weeks.</td>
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
