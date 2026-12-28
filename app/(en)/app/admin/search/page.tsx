import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminAccess";
import { adminRpc } from "@/lib/adminData";
import { Empty, LoadError, PageHead } from "@/components/admin/AdminBits";

export const metadata: Metadata = { title: "Search", robots: { index: false } };
export const dynamic = "force-dynamic";

type Results = {
  users: { id: string; email: string; full_name: string | null }[];
  cases: { id: string; title: string; email: string }[];
  tickets: { id: string; number: number; subject: string; email: string }[];
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase, role } = await requireAdminPage(["owner", "admin", "support", "readonly"]);
  const q = ((await searchParams).q || "").trim();
  const found = q.length >= 2 ? await adminRpc<Results>(supabase, "admin_search", { p_q: q }) : null;
  const canOpen = role === "owner" || role === "admin" || role === "support";
  return (
    <div className="admin-stack">
      <PageHead title="Search" purpose={q ? `Results for ${q}` : "Search users, cases, and support requests."} />
      {found?.error ? <LoadError what="search results" retryHref={`/app/admin/search?q=${encodeURIComponent(q)}`} /> : null}
      <section className="admin-card">
        <h2>Users</h2>
        {(found?.data?.users || []).length ? found!.data!.users.map((u) => <div key={u.id}><a href={`/app/admin/users?id=${u.id}`}>{u.full_name || u.email}</a><div className="admin-muted">{u.email}</div></div>) : <Empty>No matching users.</Empty>}
      </section>
      <section className="admin-card">
        <h2>Cases</h2>
        {(found?.data?.cases || []).length ? found!.data!.cases.map((c) => <div key={c.id}>{canOpen ? <a href={`/app/admin/cases?id=${c.id}`}>{c.title}</a> : c.title}<div className="admin-muted">{c.email}</div></div>) : <Empty>No matching cases.</Empty>}
      </section>
      <section className="admin-card">
        <h2>Support</h2>
        {(found?.data?.tickets || []).length ? found!.data!.tickets.map((t) => <div key={t.id}><a href={`/app/admin/support?id=${t.id}`}>#{t.number} {t.subject}</a><div className="admin-muted">{t.email}</div></div>) : <Empty>No matching requests.</Empty>}
      </section>
    </div>
  );
}
