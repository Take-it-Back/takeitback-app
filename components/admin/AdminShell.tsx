"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/ui";
import { ADMIN_GROUPS, adminLinks, isAdminLinkActive } from "@/lib/adminNav";
import { needsYouCount } from "@/lib/adminLabels";
import type { AdminRole } from "@/lib/adminRole";

type Badges = { open_support?: number; needs_help?: number; stuck?: number; past_due?: number; errors_7d?: number; privacy_open?: number };

export default function AdminShell({
  role,
  roleLabel,
  email,
  badges,
  envLabel,
  children,
}: {
  role: AdminRole;
  roleLabel: string;
  email: string;
  badges: Badges;
  envLabel: string;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const links = adminLinks(role);
  const needs = needsYouCount(badges);
  const current = links.find((l) => isAdminLinkActive(l.href, path));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        document.getElementById("admin-search")?.focus();
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => { setOpen(false); }, [path]);

  const badgeFor = (key?: string) => {
    if (key === "support") return badges.open_support ?? 0;
    if (key === "cases") return (badges.needs_help ?? 0) + (badges.stuck ?? 0);
    if (key === "health") return badges.errors_7d ?? 0;
    if (key === "billing") return badges.past_due ?? 0;
    if (key === "compliance") return badges.privacy_open ?? 0;
    return 0;
  };

  const grouped = useMemo(() => ADMIN_GROUPS.map((g) => ({ g, items: links.filter((l) => l.group === g) })).filter((x) => x.items.length), [links]);

  function search(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    router.push(`/app/admin/users?q=${encodeURIComponent(term)}`);
  }

  return (
    <div className="admin-shell">
      <aside className={`admin-side${open ? " open" : ""}`} aria-label="Admin sections">
        <div className="admin-side-scroll">
          <div className="admin-brand">
            <Logo href="/app/admin" size={18} />
          </div>
          <div className="admin-word">Admin</div>
          <p className="admin-muted" style={{ padding: "0 10px 4px" }}>Scroll for Settings, Audit log, and Roadmap.</p>
          <nav aria-label="Admin">
            {grouped.map(({ g, items }) => (
              <div key={g}>
                <div className="admin-group">{g}</div>
                {items.map((l) => {
                  const on = isAdminLinkActive(l.href, path);
                  const n = badgeFor(l.badge);
                  return (
                    <a key={l.href} href={l.href} className={`admin-link${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
                      <span>{l.label}</span>
                      {n > 0 ? <span className="admin-badge">{n}</span> : null}
                    </a>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>
        <div className="admin-side-foot">
          <div className="admin-stack" style={{ gap: 4, marginBottom: 10 }}>
            <strong style={{ fontSize: 13, overflowWrap: "anywhere" }}>{email}</strong>
            <span className="admin-muted">{roleLabel}</span>
          </div>
          <form action="/auth/signout" method="post">
            <button type="submit" className="admin-btn" style={{ width: "100%" }}>Sign out</button>
          </form>
        </div>
      </aside>
      {open ? <button type="button" className="admin-drawer-back" aria-label="Close menu" onClick={() => setOpen(false)} /> : null}
      <div className="admin-main">
        <header className="admin-top">
          <button type="button" className="admin-btn admin-menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">Menu</button>
          <details className="admin-mobile-menu">
            <summary className="admin-btn">Menu</summary>
            <div className="admin-mobile-panel">
              <div className="admin-side-scroll">
                <div className="admin-word">Admin</div>
                <nav aria-label="Admin">
                  {grouped.map(({ g, items }) => (
                    <div key={g}>
                      <div className="admin-group">{g}</div>
                      {items.map((l) => (
                        <a key={l.href} href={l.href} className={`admin-link${isAdminLinkActive(l.href, path) ? " on" : ""}`}>{l.label}</a>
                      ))}
                    </div>
                  ))}
                </nav>
              </div>
              <div className="admin-side-foot">
                <form action="/auth/signout" method="post">
                  <button type="submit" className="admin-btn" style={{ width: "100%" }}>Sign out</button>
                </form>
              </div>
            </div>
          </details>
          <div className="admin-muted admin-crumb" style={{ whiteSpace: "nowrap" }}>{current?.label || "Admin"}</div>
          <form className="admin-search" onSubmit={search}>
            <input id="admin-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search users, cases, tickets. Press /" aria-label="Search" />
          </form>
          <span className="admin-env">{envLabel}</span>
          <a className="admin-btn" href="/app/admin#needs">Needs you {needs}</a>
        </header>
        <div className="admin-content">{children}</div>
      </div>
    </div>
  );
}
