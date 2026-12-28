import Link from "next/link";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { SETTINGS_VIEW_ROLES } from "@/lib/adminNav";
import { ROLE_LABEL, type AdminRole } from "@/lib/adminRole";
import { formatDay } from "@/lib/adminFormat";
import { PRICES, CASE_PASS, FREE_SCANS_PER_MONTH } from "@/lib/planRules";
import { Empty, PageHead, WaitingOn } from "@/components/admin/AdminBits";
import { leadStageLabel, settingLabel } from "@/lib/adminLabels";
import { updateAgencyLead } from "../actions";
import ActionForm from "@/components/admin/ActionForm";
import { saveAppSetting } from "../actions";
import TeamForm from "../team/TeamForm";
import { removeMember } from "../team/actions";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };
export const dynamic = "force-dynamic";

type Member = { user_id: string; email: string; role: AdminRole; added: string; last_sign_in: string | null };
type Setting = { key: string; value: string; note: string | null };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { supabase, role, userId } = await requireAdminPage(SETTINGS_VIEW_ROLES);
  const view = (await searchParams).view || "app";
  const team = await adminRpc<Member[]>(supabase, "admin_team");
  const settings = await adminRpc<Setting[]>(supabase, "admin_settings_list");
  const leads = await adminRpc<{ id: string; name: string; email: string; company: string | null; stage: string }[]>(supabase, "admin_agency_leads");
  const keys = [
    ["Stripe", "STRIPE_SECRET_KEY"],
    ["Resend", "RESEND_API_KEY"],
    ["AI", "ANTHROPIC_API_KEY"],
    ["Mail", "LOB_API_KEY"],
    ["Fax", "TELNYX_API_KEY"],
    ["Cron", "CRON_SECRET"],
    ["Billing secret", "BILLING_SECRET"],
  ] as const;

  return (
    <div className="admin-stack">
      <PageHead title="Settings" purpose="Team, app settings, plans, and which keys are present. Key values are never shown." />
      <div className="admin-row">
        <Link className={`admin-btn${view === "app" ? " primary" : ""}`} href="/app/admin/settings">App</Link>
        <Link className={`admin-btn${view === "team" ? " primary" : ""}`} href="/app/admin/settings?view=team">Team</Link>
        <Link className={`admin-btn${view === "leads" ? " primary" : ""}`} href="/app/admin/settings?view=leads">Agency leads</Link>
      </div>
      {view === "team" ? (
        <section className="admin-card">
          <h2>Team</h2>
          {(team.data || []).map((m) => (
            <div key={m.user_id} className="admin-row" style={{ justifyContent: "space-between", padding: "8px 0" }}>
              <span>{m.email}{m.user_id === userId ? " (you)" : ""} · {ROLE_LABEL[m.role]} · last sign-in {formatDay(m.last_sign_in)}</span>
              {role === "owner" && m.user_id !== userId ? (
                <form action={removeMember}><input type="hidden" name="user" value={m.user_id} /><button className="admin-btn" type="submit">Remove</button></form>
              ) : null}
            </div>
          ))}
          {role === "owner" ? <TeamForm /> : <p className="admin-muted">Only an owner can add people or change roles.</p>}
        </section>
      ) : null}
      {view === "leads" ? (
        <section className="admin-card">
          <h2>Agency leads</h2>
          {(leads.data || []).length ? (leads.data || []).map((l) => (
            <div key={l.id} className="admin-stack" style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <div>{l.name} · {l.email} · {l.company || "No company"} · {leadStageLabel(l.stage)}</div>
              {role !== "readonly" ? (
                <ActionForm action={updateAgencyLead} submitLabel="Update lead">
                  <input type="hidden" name="id" value={l.id} />
                  <label className="admin-field"><span>Stage</span>
                    <select name="stage" defaultValue={l.stage}>
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="proposal">Proposal</option>
                      <option value="won">Won</option>
                      <option value="lost">Lost</option>
                    </select>
                  </label>
                  <label className="admin-field"><span>Notes</span><textarea name="notes" /></label>
                  <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                </ActionForm>
              ) : null}
            </div>
          )) : <Empty>No agency leads on file.</Empty>}
        </section>
      ) : null}
      {view === "app" ? (
        <>
          <section className="admin-card">
            <h2>Admin security</h2>
            <p>Admin sign-in does not ask for an authenticator code. The owner turned that step off on purpose, and this portal leaves it off.</p>
          </section>
          <section className="admin-card">
            <h2>Plans</h2>
            <p>Free includes {FREE_SCANS_PER_MONTH} scan a month in the current code. Premium is {PRICES.monthly.label} a month or {PRICES.yearly.label} a year. Case pass is {CASE_PASS.label}.</p>
            <WaitingOn what="any live price change" who="owner" />
          </section>
          <section className="admin-card">
            <h2>App settings</h2>
            {(settings.data || []).map((s) => (
              <div key={s.key} style={{ marginBottom: 16 }}>
                <strong>{settingLabel(s.key)}</strong>
                <p className="admin-muted">{s.note || "No note"} · current value {s.value}</p>
                {role === "owner" || role === "admin" ? (
                  <ActionForm action={saveAppSetting} submitLabel="Save setting">
                    <input type="hidden" name="key" value={s.key} />
                    <label className="admin-field"><span>Value</span><input name="value" defaultValue={s.value} /></label>
                    <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                  </ActionForm>
                ) : null}
              </div>
            ))}
          </section>
          <section className="admin-card">
            <h2>Keys</h2>
            {keys.map(([label, name]) => <div key={name} className="admin-row" style={{ justifyContent: "space-between" }}><span>{label}</span><span>{process.env[name] ? "Set" : "Missing"}</span></div>)}
          </section>
        </>
      ) : null}
    </div>
  );
}
