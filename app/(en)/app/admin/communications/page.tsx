import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { COMMS_VIEW_ROLES } from "@/lib/adminNav";
import { emailPreviews } from "@/lib/emails/templates";
import { AUTH_EMAILS } from "@/lib/emails/auth";
import { formatWhen } from "@/lib/adminFormat";
import { Empty, PageHead, WaitingOn } from "@/components/admin/AdminBits";
import ActionForm from "@/components/admin/ActionForm";
import { saveAnnouncement, sendAdminTestEmail } from "../actions";

export const metadata: Metadata = { title: "Communications", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CommunicationsPage() {
  const { supabase, role, email } = await requireAdminPage(COMMS_VIEW_ROLES);
  const log = await adminRpc<{ id: number; created_at: string; to_email: string; subject: string; status: string; error: string | null }[]>(supabase, "admin_email_log", { p_limit: 50 });
  const announcements = await adminRpc<{ id: string; title: string; body: string; active: boolean }[]>(supabase, "admin_announcements");
  const previews = emailPreviews();
  const authPreview = (html: string) => html.replaceAll("{{ .ConfirmationURL }}", "https://app.takeitback.app/auth/callback").replaceAll("{{ .Token }}", "482913").replaceAll("{{ .Email }}", "maria@example.com").replaceAll("{{ .NewEmail }}", "maria.lopez@example.com");
  return (
    <div className="admin-stack">
      <PageHead title="Communications" purpose="Real email templates, the send log, announcements, and a test send to yourself." />
      {!process.env.RESEND_API_KEY ? <WaitingOn what="Resend API key" who="owner" /> : null}
      <WaitingOn what="Supabase Auth email templates, which still have to be pasted into Supabase Authentication" who="owner" />
      <section className="admin-card">
        <h2>Send a test</h2>
        {role === "owner" || role === "admin" ? (
          <ActionForm action={sendAdminTestEmail} submitLabel="Send test email">
            <label className="admin-field"><span>Send to</span><input name="to" type="email" defaultValue={email} required /></label>
          </ActionForm>
        ) : <p className="admin-muted">Only an owner or admin can send a test.</p>}
      </section>
      <section className="admin-card">
        <h2>Send log</h2>
        {(log.data || []).length ? (log.data || []).map((e) => (
          <div key={e.id} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
            <span>{e.subject} · {e.to_email}</span>
            <span className="admin-muted">{e.status === "sent" ? "Sent" : e.status === "failed" ? "Failed" : e.status} · {formatWhen(e.created_at)}</span>
          </div>
        )) : <Empty>Sends appear here after the new email log is live and the app sends mail.</Empty>}
      </section>
      <section className="admin-card">
        <h2>Announcements</h2>
        {(announcements.data || []).map((a) => <div key={a.id}><strong>{a.title}</strong><p className="admin-muted">{a.body}</p></div>)}
        {role !== "readonly" ? (
          <ActionForm action={saveAnnouncement} submitLabel="Save announcement">
            <label className="admin-field"><span>Title</span><input name="title" required /></label>
            <label className="admin-field"><span>Body</span><textarea name="body" /></label>
          </ActionForm>
        ) : null}
      </section>
      <section className="admin-card">
        <h2>App emails</h2>
        <p className="admin-muted">These previews use the same templates the app sends through Resend.</p>
        <div className="admin-stack">
          {previews.map((e) => (
            <figure key={e.key} className="admin-stack" style={{ margin: 0 }}>
              <figcaption><strong>{e.label}</strong><div className="admin-muted">Subject: {e.email.subject}</div></figcaption>
              <iframe title={e.label} srcDoc={e.email.html} sandbox="" className="admin-preview" />
            </figure>
          ))}
        </div>
      </section>
      <section className="admin-card">
        <h2>Account emails</h2>
        <p className="admin-muted">These previews use the real Supabase Auth templates. Copy them into Authentication, Emails, Templates.</p>
        {AUTH_EMAILS.map((e) => (
          <figure key={e.key} className="admin-stack" style={{ margin: "0 0 18px" }}>
            <figcaption><strong>{e.label}</strong><div className="admin-muted">Subject: {e.subject}</div></figcaption>
            <iframe title={e.label} srcDoc={authPreview(e.html)} sandbox="" className="admin-preview" />
          </figure>
        ))}
      </section>
    </div>
  );
}
