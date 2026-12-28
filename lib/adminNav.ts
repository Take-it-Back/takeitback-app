import type { AdminRole } from "./adminRole";

export const SUPPORT_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const SUPPORT_WRITE_ROLES: AdminRole[] = ["owner", "admin", "support"];
export const MARKETING_VIEW_ROLES: AdminRole[] = ["owner", "admin", "marketing", "readonly"];
export const USERS_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const RETENTION_VIEW_ROLES: AdminRole[] = ["owner", "admin", "marketing", "readonly"];
export const COMPLIANCE_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const CASES_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const BILLING_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const HEALTH_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const AUDIT_VIEW_ROLES: AdminRole[] = ["owner", "admin"];
export const SETTINGS_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "marketing", "readonly"];
export const ROADMAP_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "marketing", "readonly"];
export const COMMS_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "marketing", "readonly"];

export type AdminLink = {
  href: string;
  label: string;
  short: string;
  group: string;
  roles?: AdminRole[];
  badge?: "support" | "cases" | "health" | "billing" | "compliance";
};

/** Shared SAL sections plus Take it Back's own work, named for what the app does. */
const ADMIN_LINKS: AdminLink[] = [
  { href: "/app/admin", label: "Overview", short: "Overview", group: "Home" },
  { href: "/app/admin/users", label: "Users", short: "Users", group: "Customers", roles: USERS_VIEW_ROLES },
  { href: "/app/admin/billing", label: "Billing & revenue", short: "Billing", group: "Customers", roles: BILLING_VIEW_ROLES, badge: "billing" },
  { href: "/app/admin/cases", label: "Cases", short: "Cases", group: "Take it Back", roles: CASES_VIEW_ROLES, badge: "cases" },
  { href: "/app/admin/letters", label: "Letters", short: "Letters", group: "Take it Back", roles: CASES_VIEW_ROLES },
  { href: "/app/admin/sends", label: "Mail and fax", short: "Sends", group: "Take it Back", roles: CASES_VIEW_ROLES },
  { href: "/app/admin/rules", label: "State rules", short: "Rules", group: "Take it Back" },
  { href: "/app/admin/compliance", label: "Compliance", short: "Compliance", group: "Take it Back", roles: COMPLIANCE_VIEW_ROLES, badge: "compliance" },
  { href: "/app/admin/support", label: "Support", short: "Support", group: "Product", roles: SUPPORT_VIEW_ROLES, badge: "support" },
  { href: "/app/admin/communications", label: "Communications", short: "Email", group: "Product", roles: COMMS_VIEW_ROLES },
  { href: "/app/admin/analytics", label: "Analytics", short: "Analytics", group: "Insights", roles: RETENTION_VIEW_ROLES },
  { href: "/app/admin/health", label: "System health & jobs", short: "Health", group: "Platform", roles: HEALTH_VIEW_ROLES, badge: "health" },
  { href: "/app/admin/settings", label: "Settings", short: "Settings", group: "Platform", roles: SETTINGS_VIEW_ROLES },
  { href: "/app/admin/audit", label: "Audit log", short: "Audit", group: "Platform", roles: AUDIT_VIEW_ROLES },
  { href: "/app/admin/roadmap", label: "Roadmap", short: "Roadmap", group: "Platform", roles: ROADMAP_VIEW_ROLES },
];

export const adminLinks = (role: AdminRole) => ADMIN_LINKS.filter((l) => !l.roles || l.roles.includes(role));

export const isAdminLinkActive = (href: string, path: string) =>
  href === "/app/admin" ? path === href : path === href || path.startsWith(`${href}/`);

export const ADMIN_GROUPS = ["Home", "Customers", "Take it Back", "Product", "Insights", "Platform"] as const;

/** Old admin URLs the hub and bookmarks still use. */
export const ADMIN_REDIRECTS: Record<string, string> = {
  "/app/admin/retention": "/app/admin/analytics?view=retention",
  "/app/admin/marketing": "/app/admin/analytics?view=marketing",
  "/app/admin/emails": "/app/admin/communications",
  "/app/admin/team": "/app/admin/settings?view=team",
};
