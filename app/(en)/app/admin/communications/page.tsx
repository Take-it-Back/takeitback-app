import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { COMMS_VIEW_ROLES } from "@/lib/adminNav";
import { emailPreviews } from "@/lib/emails/templates";
import { AUTH_EMAILS } from "@/lib/emails/auth";
import { fillAuthTemplate } from "@/lib/authPreview";
import { formatWhen } from "@/lib/adminFormat";
import { readIntegrations } from "@/lib/adminOps";
import { Empty, LoadError, PageHead } from "@/components/admin/AdminBits";
import { IntegrationWait } from "@/components/admin/IntegrationWait";
import ActionForm from "@/components/admin/ActionForm";
import { saveAnnouncement, sendAdminTestEmail } from "../actions";

export const metadata: Metadata = { title: "Communications", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CommunicationsPage({ searchParams }: { searchParams: Promise<{ t?: string; q?: string; page?: string }> }) {
  const { supabase, role } = await requireAdminPage(COMMS_VIEW_ROLES);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const logRaw = role === "marketing"
    ? { data: { total: 0, rows: [] as { id: number; created_at: string; to_email: string; subject: string; status: string; error: string | null }[] }, error: null }
    : await adminRpc<{ total: number; rows: { id: number; created_at: string; to_email: string; subject: string; status: string; error: string | null }[] } | { id: number; created_at: string; to_email: string; subject: string; status: string; error: string | null }[]>(supabase, "admin_email_log", { p_limit: 25, p_offset: (page - 1) * 25, p_search: sp.q || "" });
  const logRows = Array.isArray(logRaw.data) ? logRaw.data : logRaw.data?.rows || [];
  const logTotal = Array.isArray(logRaw.data) ? logRaw.data.length : logRaw.data?.total || 0;
  const log = { error: logRaw.error, data: { rows: logRows, total: logTotal } };
  const announcements = role === "support" ? null : await adminRpc<{ id: string; title: string; body: string; active: boolean }[]>(supabase, "admin_announcements");
  const previews = emailPreviews();
  const authPreview = (html: string) => fillAuthTemplate(html);
  const templates = [
    ...previews.map((e) => ({ key: e.key, label: e.label, subject: e.email.subject, html: e.email.html })),
    ...AUTH_EMAILS.map((e) => ({ key: e.key, label: e.label, subject: e.subject, html: authPreview(e.html) })),
  ];
  const selected = templates.find((t) => t.key === sp.t) || templates[0];
  const integrations = await readIntegrations();
  const canAnnounce = role === "owner" || role === "admin" || role === "marketing";
  return (
    <div className="admin-stack">
      <PageHead title="Communications" purpose="Real email templates, the send log, announcements, and a test send to yourself." />
      <IntegrationWait status={integrations} keys={["resend"]} />
      <section className="admin-card">
        <h2>Templates</h2>
        <div className="admin-comms">
          <nav className="admin-stack" aria-label="Email templates">
            {templates.map((t) => (
              <a key={t.key} href={`/app/admin/communications?t=${t.key}`} className={`admin-btn${t.key === selected.key ? " primary" : ""}`}>{t.label}</a>
            ))}
          </nav>
          <figure className="admin-stack" style={{ margin: 0 }}>
            <figcaption><strong>{selected.label}</strong><div className="admin-muted">Subject: {selected.subject}</div></figcaption>
            <iframe title={selected.label} srcDoc={selected.html} sandbox="" className="admin-preview" />
          </figure>
        </div>
        {role === "owner" || role === "admin" ? (
          <ActionForm action={sendAdminTestEmail} submitLabel="Send test to me">
            <input type="hidden" name="template" value={selected.key} />
            <p className="admin-muted">Sends the selected template only to your admin email.</p>
          </ActionForm>
        ) : null}
      </section>
      <section className="admin-card">
        <h2>Send log</h2>
        <form className="admin-filters" method="get">
          <input type="hidden" name="t" value={selected.key} />
          <input type="search" name="q" defaultValue={sp.q || ""} placeholder="Email or subject" />
          <button className="admin-btn" type="submit">Search</button>
        </form>
        {log.error ? <LoadError what="the send log" retryHref="/app/admin/communications" /> : null}
        {(log.data?.rows || []).length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Result</th></tr></thead>
              <tbody>
                {(log.data?.rows || []).map((e) => (
                  <tr key={e.id}>
                    <td data-label="When">{formatWhen(e.created_at)}</td>
                    <td data-label="To">{e.to_email}</td>
                    <td data-label="Subject">{e.subject}</td>
                    <td data-label="Result">{e.status === "sent" ? "Sent" : e.error || "Failed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No emails match this search.</Empty>}
        {log.data && log.data.total > 25 ? <p className="admin-muted">Page {page} · {log.data.total} emails</p> : null}
        {page > 1 ? <a className="admin-btn" href={`/app/admin/communications?page=${page - 1}&q=${encodeURIComponent(sp.q || "")}`}>Previous</a> : null}
        {log.data && page * 25 < log.data.total ? <a className="admin-btn" href={`/app/admin/communications?page=${page + 1}&q=${encodeURIComponent(sp.q || "")}`}>Next</a> : null}
      </section>
      {announcements ? (
        <section className="admin-card">
          <h2>Announcements</h2>
          <p className="admin-muted">An active announcement is shown to signed-in customers in the app.</p>
          {announcements.error ? <LoadError what="announcements" retryHref="/app/admin/communications" /> : null}
          {(announcements.data || []).map((a) => (
            <div key={a.id} className="admin-stack" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
              <strong>{a.title}</strong>
              <p className="admin-muted">{a.body} · {a.active ? "Visible to customers" : "Off"}</p>
              {canAnnounce ? (
                <ActionForm action={saveAnnouncement} submitLabel={a.active ? "Turn off" : "Turn on"} confirm={a.active ? "Turn this announcement off?" : "Customers will see this announcement. Turn it on?"}>
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="title" value={a.title} />
                  <input type="hidden" name="body" value={a.body} />
                  <input type="hidden" name="active" value={a.active ? "0" : "1"} />
                  {!a.active ? <label className="admin-row"><input type="checkbox" name="confirmCustomers" value="1" required /> Customers will see this</label> : null}
                </ActionForm>
              ) : null}
            </div>
          ))}
          {canAnnounce ? (
            <ActionForm action={saveAnnouncement} submitLabel="Save announcement" confirm="Customers will see this announcement if it is on. Save it?">
              <label className="admin-field"><span>Title</span><input name="title" required /></label>
              <label className="admin-field"><span>Body</span><textarea name="body" /></label>
              <label className="admin-row"><input type="checkbox" name="active" value="1" /> Show to customers</label>
              <label className="admin-row"><input type="checkbox" name="confirmCustomers" value="1" /> Customers will see this if it is on</label>
            </ActionForm>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
