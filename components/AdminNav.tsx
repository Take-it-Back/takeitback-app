"use client";

import { usePathname } from "next/navigation";
import { Logo } from "./ui";
import { adminLinks, isAdminLinkActive } from "@/lib/adminNav";
import type { AdminRole } from "@/lib/adminRole";

/** Kept so older imports still resolve. The rebuilt portal uses AdminShell. */
export function AdminSideBar({ role, roleLabel, email }: { role: AdminRole; roleLabel: string; email: string; appHref?: string }) {
  const path = usePathname();
  return (
    <aside className="admin-side">
      <Logo href="/app/admin" size={21} />
      <nav aria-label="Admin">
        {adminLinks(role).map((l) => {
          const on = isAdminLinkActive(l.href, path);
          return <a key={l.href} href={l.href} className={`admin-link${on ? " on" : ""}`}>{l.label}</a>;
        })}
      </nav>
      <div className="admin-side-foot">
        <span>{email}</span>
        <span className="admin-muted">{roleLabel}</span>
      </div>
    </aside>
  );
}

export function AdminTabBar() {
  return null;
}
