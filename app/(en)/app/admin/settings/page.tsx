import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { SETTINGS_VIEW_ROLES } from "@/lib/adminNav";
import { ROLE_LABEL, type AdminRole } from "@/lib/adminRole";
import { formatDay } from "@/lib/adminFormat";
import { PRICES, CASE_PASS, FREE_SCANS_PER_MONTH } from "@/lib/planRules";
import { readIntegrations } from "@/lib/adminOps";
import { Empty, LoadError, PageHead } from "@/components/admin/AdminBits";
import { IntegrationList } from "@/components/admin/IntegrationWait";
import AdminTabs from "@/components/admin/AdminTabs";
import { leadStageLabel, settingLabel } from "@/lib/adminLabels";
import { updateAgencyLead, saveAppSetting } from "../actions";
import ActionForm from "@/components/admin/ActionForm";
import TeamForm from "../team/TeamForm";
import { removeMember } from "../team/actions";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };
export const dynamic = "force-dynamic";

type Member = { user_id: string; email: string; role: AdminRole; added: string; last_sign_in: string | null };
type Setting = { key: string; value: string; note: string | null };
type Lead = { id: string; name: string; email: string; company: string | null; stage: string; source: string | null; budget: string | null; timeline: string | null; notes: string | null };

async function removeMemberConfirmed(formData: FormData) {
  "use server";
  return removeMember(formData);
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { supabase, role, userId } = await requireAdminPage(SETTINGS_VIEW_ROLES);
  const view = (await searchParams).view || "app";
  const team = view === "team" ? await adminRpc<Member[]>(supabase, "admin_team") : null;
  const settings = view === "app" && (role === "owner" || role === "admin" || role === "readonly") ? await adminRpc<Setting[]>(supabase, "admin_settings_list") : null;
  const leads = view === "leads" && role !== "support" ? await adminRpc<Lead[]>(supabase, "admin_agency_leads") : null;
  const integrations = view === "app" ? await readIntegrations() : null;
  const tabs = [
    { href: "/app/admin/settings", label: "App" },
    { href: "/app/admin/settings?view=team", label: "Team" },
    ...(role === "support" ? [] : [{ href: "/app/admin/settings?view=leads", label: "Agency leads" }]),
  ];

  return (
    <div className="admin-stack">
      <PageHead title="Settings" purpose="Team, app settings, plans, and which keys are present. Key values are never shown." />
      <AdminTabs label="Settings" current={view === "team" ? "/app/admin/settings?view=team" : view === "leads" ? "/app/admin/settings?view=leads" : "/app/admin/settings"} tabs={tabs} />
      {view === "team" ? (
        <section className="admin-card">
          <h2>Team</h2>
          {team?.error ? <LoadError what="the team" retryHref="/app/admin/settings?view=team" /> : null}
          {(team?.data || []).map((m) => (
            <div key={m.user_id} className="admin-row" style={{ justifyContent: "space-between", padding: "8px 0" }}>
              <span>{m.email}{m.user_id === userId ? " (you)" : ""} · {ROLE_LABEL[m.role]} · last sign-in {formatDay(m.last_sign_in)}</span>
              {role === "owner" && m.user_id !== userId ? (
                <ActionForm action={removeMemberConfirmed} submitLabel="Remove" confirm={`Remove ${m.email} from the team?`} danger>
                  <input type="hidden" name="user" value={m.user_id} />
                  <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                </ActionForm>
              ) : null}
            </div>
          ))}
          {role === "owner" ? <TeamForm /> : <p className="admin-muted">Only an owner can add people or change roles.</p>}
        </section>
      ) : null}
      {view === "leads" ? (
        <section className="admin-card">
          <h2>Agency leads</h2>
          {role === "support" ? <p className="admin-muted">Your role cannot open agency leads.</p> : null}
          {leads?.error ? <LoadError what="agency leads" retryHref="/app/admin/settings?view=leads" /> : null}
          {(leads?.data || []).length ? (leads?.data || []).map((l) => (
            <div key={l.id} className="admin-stack" style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <div>{l.name} · {l.email} · {l.company || "No company"} · {leadStageLabel(l.stage)}</div>
              <p className="admin-muted">Budget {l.budget || "not given"} · Timeline {l.timeline || "not given"} · Source {l.source || "unknown"}</p>
              {role === "owner" || role === "admin" || role === "marketing" ? (
                <ActionForm action={updateAgencyLead} submitLabel="Update lead">
                  <input type="hidden" name="id" value={l.id} />
                  <label className="admin-field"><span>Stage</span>
                    <select name="stage" defaultValue={l.stage}>
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="quoted">Quoted</option>
                      <option value="won">Won</option>
                      <option value="lost">Lost</option>
                    </select>
                  </label>
                  <label className="admin-field"><span>Notes</span><textarea name="notes" defaultValue={l.notes || ""} /></label>
                  <label className="admin-field"><span>Reason</span><input name="reason" required minLength={3} /></label>
                </ActionForm>
              ) : null}
            </div>
          )) : leads ? <Empty>No agency leads on file.</Empty> : null}
        </section>
      ) : null}
      {view === "app" ? (
        <>
          <section className="admin-card">
            <h2>Plans</h2>
            <p>Free includes {FREE_SCANS_PER_MONTH} scan a month. Premium is {PRICES.monthly.label} a month or {PRICES.yearly.label} a year. Case pass is {CASE_PASS.label}.</p>
          </section>
          <section className="admin-card">
            <h2>App settings</h2>
            {settings?.error ? <LoadError what="app settings" retryHref="/app/admin/settings" /> : null}
            {!settings ? <p className="admin-muted">Your role cannot open app settings.</p> : null}
            {(settings?.data || []).map((s) => (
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
            {integrations ? <IntegrationList status={integrations} /> : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
