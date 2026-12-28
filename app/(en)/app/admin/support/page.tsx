import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { SUPPORT_VIEW_ROLES, SUPPORT_WRITE_ROLES } from "@/lib/adminNav";
import { formatWhen } from "@/lib/adminFormat";
import { platformLabel, supportStatusLabel, topicLabel } from "@/lib/adminLabels";
import { Empty, LoadError, PageHead, Pill } from "@/components/admin/AdminBits";
import SupportThread, { type SupportMessage } from "@/components/SupportThread";
import { SupportReply } from "@/components/Support";
import { setSupportStatus } from "@/lib/supportActions";

export const metadata: Metadata = { title: "Support", robots: { index: false } };

type Row = { id: string; number: number; email: string; name: string | null; topic: string; subject: string; status: string; platform: string; last_message_at: string; last_body: string | null };
type List = { counts: Record<string, number>; tickets: Row[] };
type Ticket = Row & { page: string | null; case_id: string | null; signed_in: boolean; plan: string | null; created_at: string; messages: SupportMessage[] };
const TABS: [string, string][] = [["open", "Waiting on us"], ["waiting", "We replied"], ["closed", "Closed"], ["all", "All"]];

export default async function SupportInbox({ searchParams }: { searchParams: Promise<{ s?: string; id?: string; q?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.s) ? (sp.s as string) : "open";
  const { supabase, role, preview } = await requireAdminPage(SUPPORT_VIEW_ROLES);
  const list = await adminRpc<List>(supabase, "support_admin_list", { p_status: tab === "all" ? null : tab });
  const q = (sp.q || "").trim().toLowerCase();
  const tickets = (list.data?.tickets || []).filter((t) => !q || t.email.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q) || String(t.number) === q);
  const selectedId = sp.id || tickets[0]?.id;
  const thread = selectedId ? await adminRpc<Ticket>(supabase, "support_admin_thread", { p_ticket: selectedId }) : null;
  const canWrite = SUPPORT_WRITE_ROLES.includes(role) && !preview;
  const t = thread?.data;

  return (
    <div className="admin-stack">
      <PageHead title="Support" purpose="Inbox for requests from the app and the website. Open a thread, reply, and close it." />
      {!SUPPORT_WRITE_ROLES.includes(role) ? <p className="admin-muted">Your role is read only. You can open and read requests here.</p> : null}
      <form className="admin-filters" method="get">
        <input type="hidden" name="s" value={tab} />
        <input type="search" name="q" defaultValue={sp.q || ""} placeholder="Email, subject, or ticket number" />
        <button className="admin-btn" type="submit">Search</button>
      </form>
      <nav className="admin-row" aria-label="Filter">
        {TABS.map(([k, l]) => (
          <a key={k} href={`/app/admin/support?s=${k}`} className={`admin-btn${tab === k ? " primary" : ""}`}>{l}{k !== "all" && list.data ? ` ${list.data.counts[k] ?? 0}` : ""}</a>
        ))}
      </nav>
      {list.error ? <LoadError what="support requests" retryHref="/app/admin/support" /> : null}
      <div className="admin-inbox">
        <div className="admin-inbox-list">
          {tickets.length ? tickets.map((row) => (
            <a key={row.id} href={`/app/admin/support?s=${tab}&id=${row.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`admin-inbox-item${row.id === selectedId ? " on" : ""}`}>
              <div className="admin-row" style={{ justifyContent: "space-between" }}>
                <strong>#{row.number} {row.subject}</strong>
                <Pill status={row.status}>{supportStatusLabel(row.status)}</Pill>
              </div>
              <p className="admin-muted">{row.name ? `${row.name} · ` : ""}{row.email}</p>
              <p className="admin-muted">{topicLabel(row.topic)} · {platformLabel(row.platform)} · {formatWhen(row.last_message_at)}</p>
              {row.last_body ? <p>{row.last_body}</p> : null}
            </a>
          )) : <Empty>Nothing here. New requests from the app and the website show up in this inbox.</Empty>}
        </div>
        <div className="admin-inbox-thread">
          {t ? (
            <div className="admin-stack">
              <div className="admin-row" style={{ justifyContent: "space-between" }}>
                <h2 style={{ margin: 0 }}>{t.subject}</h2>
                <Pill status={t.status}>{supportStatusLabel(t.status)}</Pill>
              </div>
              <p className="admin-muted">{t.name ? `${t.name} · ` : ""}{t.email} · {t.signed_in ? `account, ${t.plan || "free"}` : "no account"} · {topicLabel(t.topic)} · {platformLabel(t.platform)}</p>
              {t.case_id ? <p><a href={`/app/admin/cases?id=${t.case_id}`}>Open the related case</a></p> : null}
              <SupportThread messages={t.messages} staffView />
              {canWrite ? (
                <>
                  <SupportReply ticket={t.id} back={`/app/admin/support?s=${tab}&id=${t.id}`} staff />
                  <div className="admin-row">
                    {t.status !== "closed" ? <form action={setSupportStatus}><input type="hidden" name="ticket" value={t.id} /><input type="hidden" name="status" value="closed" /><input type="hidden" name="back" value={`/app/admin/support?s=${tab}&id=${t.id}`} /><button className="admin-btn">Close</button></form> : null}
                    {t.status !== "open" ? <form action={setSupportStatus}><input type="hidden" name="ticket" value={t.id} /><input type="hidden" name="status" value="open" /><input type="hidden" name="back" value={`/app/admin/support?s=${tab}&id=${t.id}`} /><button className="admin-btn">Mark waiting on us</button></form> : null}
                    {t.status === "open" ? <form action={setSupportStatus}><input type="hidden" name="ticket" value={t.id} /><input type="hidden" name="status" value="waiting" /><input type="hidden" name="back" value={`/app/admin/support?s=${tab}&id=${t.id}`} /><button className="admin-btn">Mark waiting on them</button></form> : null}
                  </div>
                </>
              ) : <p className="admin-muted">Replies are off in local preview, or your role is read only.</p>}
            </div>
          ) : <Empty>Choose a request from the inbox.</Empty>}
        </div>
      </div>
    </div>
  );
}
