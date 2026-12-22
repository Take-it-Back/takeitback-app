"use client";

import { usePathname } from "next/navigation";
import { Logo } from "./ui";
import { adminLinks, isAdminLinkActive } from "@/lib/adminNav";
import { SITE_ORIGIN } from "@/lib/adminHost";
import type { AdminRole } from "@/lib/adminRole";

// Plain links on purpose: each click is a full page load. In-page navigation between these pages sometimes
// fetched the next page and never showed it, which left the nav looking dead.

/** Left nav on wide screens. `appHref` is a full URL on admin.takeitback.app, where customer pages don't exist. */
export function AdminSideBar({ role, roleLabel, email, appHref }: { role: AdminRole; roleLabel: string; email: string; appHref: string }) {
  const path = usePathname();
  return (
    <aside className="app-side">
      <Logo href="/app/admin" size={21} />
      <nav aria-label="Admin" className="stack" style={{ gap: 2 }}>
        <span className="side-group">Admin</span>
        {adminLinks(role).map((l) => {
          const on = isAdminLinkActive(l.href, path);
          return <a key={l.href} href={l.href} className={`side-link${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>{l.label}</a>;
        })}
        <span className="side-group">Elsewhere</span>
        <a href={`${SITE_ORIGIN}/status`} className="side-link">Status page</a>
        <a href={appHref} className="side-link">Your cases</a>
      </nav>
      <div className="stack g12" style={{ marginTop: "auto", borderTop: "1px solid #EBEBEB", padding: "16px 8px 0" }}>
        <span className="stack" style={{ minWidth: 0 }}>
          <span style={{ fontSize: 14, fontWeight: 500, overflowWrap: "anywhere" }}>{email}</span>
          <span className="muted" style={{ fontSize: 12 }}>{roleLabel}</span>
        </span>
        <form action="/auth/signout" method="post"><button type="submit" className="btn-plain" style={{ width: "100%" }}>Sign out</button></form>
      </div>
    </aside>
  );
}

/** Bottom bar on phones. */
export function AdminTabBar({ role }: { role: AdminRole }) {
  const path = usePathname();
  const links = adminLinks(role).filter((l) => l.phone);
  return (
    <nav aria-label="Admin" className="tabbar admin-tabbar" style={{ gridTemplateColumns: `repeat(${links.length + 1}, minmax(0, 1fr))` }}>
      {links.map((l) => {
        const on = isAdminLinkActive(l.href, path);
        return <a key={l.href} href={l.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{l.short}</a>;
      })}
      <form action="/auth/signout" method="post"><button type="submit">Sign out</button></form>
    </nav>
  );
}
