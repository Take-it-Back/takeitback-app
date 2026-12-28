import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { SUPPORT_VIEW_ROLES, SUPPORT_WRITE_ROLES } from "@/lib/adminNav";
import SupportThread, { type SupportMessage } from "@/components/SupportThread";
import { SupportReply } from "@/components/Support";
import { setSupportStatus } from "@/lib/supportActions";
import { PLATFORM_LABEL, topicLabel } from "@/lib/supportTopics";
import { PageHead, Pill } from "@/components/admin/AdminBits";

export const metadata: Metadata = { title: "Support request", robots: { index: false } };

type Ticket = { id: string; number: number; email: string; name: string | null; topic: string; subject: string; status: string; platform: string; page: string | null; case_id: string | null; signed_in: boolean; plan: string | null; created_at: string; messages: SupportMessage[] };

export default async function AdminSupportThread({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, role, preview } = await requireAdminPage(SUPPORT_VIEW_ROLES);
  const thread = await adminRpc<Ticket>(supabase, "support_admin_thread", { p_ticket: id });
  if (!thread.data) notFound();
  const t = thread.data;
  const canWrite = SUPPORT_WRITE_ROLES.includes(role) && !preview;
  const back = `/app/admin/support/${id}`;
  const statusButton = (status: string, label: string) => (
    <form action={setSupportStatus}>
      <input type="hidden" name="ticket" value={t.id} /><input type="hidden" name="status" value={status} /><input type="hidden" name="back" value={back} />
      <button className="admin-btn">{label}</button>
    </form>
  );
  return (
    <div className="admin-stack">
      <PageHead title={t.subject} purpose={`Request #${t.number}`} action={<Link className="admin-btn" href="/app/admin/support">Back to inbox</Link>} />
      <p className="admin-muted">
        {t.name ? `${t.name} · ` : ""}{t.email} · {t.signed_in ? `account, ${t.plan || "free"}` : "no account"} · {topicLabel(t.topic)} · {PLATFORM_LABEL[t.platform] || t.platform}
        {t.case_id ? <> · <Link href={`/app/admin/cases?id=${t.case_id}`}>Open case</Link></> : null}
      </p>
      <Pill status={t.status}>{t.status}</Pill>
      <SupportThread messages={t.messages} staffView />
      {canWrite ? (
        <>
          <SupportReply ticket={t.id} back={back} staff />
          <div className="admin-row">
            {t.status !== "closed" && statusButton("closed", "Close")}
            {t.status !== "open" && statusButton("open", "Mark waiting on us")}
            {t.status === "open" && statusButton("waiting", "Mark waiting on them")}
          </div>
          <p className="admin-muted">Never ask for passwords or full card numbers. Do not give legal advice. Point people to legal aid for court dates and lawsuits.</p>
        </>
      ) : <p className="admin-muted">Your role is read only, so you cannot reply or change the status.</p>}
    </div>
  );
}
