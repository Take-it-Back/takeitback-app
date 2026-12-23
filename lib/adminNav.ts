import type { AdminRole } from "./adminRole";

// Who can open the support inbox, and who can reply or change a request.
// The database enforces the same lists (private.support_can_view and private.support_is_staff).
export const SUPPORT_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const SUPPORT_WRITE_ROLES: AdminRole[] = ["owner", "admin", "support"];
export const MARKETING_VIEW_ROLES: AdminRole[] = ["owner", "admin", "marketing", "readonly"];
export const USERS_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const RETENTION_VIEW_ROLES: AdminRole[] = ["owner", "admin", "marketing", "readonly"];
export const COMPLIANCE_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];

export type AdminLink = { href: string; label: string; short: string; roles?: AdminRole[]; phone?: boolean };

/** Every admin page. `phone` marks the ones in the bottom bar; the rest are linked from the overview. */
const ADMIN_LINKS: AdminLink[] = [
  { href: "/app/admin", label: "Overview", short: "Overview", phone: true },
  { href: "/app/admin/support", label: "Support inbox", short: "Support", roles: SUPPORT_VIEW_ROLES, phone: true },
  { href: "/app/admin/users", label: "Users & billing", short: "Users", roles: USERS_VIEW_ROLES },
  { href: "/app/admin/retention", label: "Retention", short: "Retention", roles: RETENTION_VIEW_ROLES },
  { href: "/app/admin/compliance", label: "Compliance", short: "Compliance", roles: COMPLIANCE_VIEW_ROLES },
  { href: "/app/admin/marketing", label: "Marketing", short: "Marketing", roles: MARKETING_VIEW_ROLES, phone: true },
  { href: "/app/admin/rules", label: "State rules review", short: "Rules" },
  { href: "/app/admin/emails", label: "Emails", short: "Emails" },
  { href: "/app/admin/team", label: "Team", short: "Team", phone: true },
];

export const adminLinks = (role: AdminRole) => ADMIN_LINKS.filter((l) => !l.roles || l.roles.includes(role));

export const isAdminLinkActive = (href: string, path: string) =>
  href === "/app/admin" ? path === href : path === href || path.startsWith(`${href}/`);
