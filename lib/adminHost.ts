// Where each host lives, and how admin.takeitback.app routes its paths. No imports, so tests can load it directly.
export const APP_ORIGIN = "https://app.takeitback.app";
export const SITE_ORIGIN = "https://www.takeitback.app";

export const isAdminHost = (h: string | null | undefined) => (h ?? "").toLowerCase().startsWith("admin.");

/**
 * Where a page request on the admin host should be sent, or null to serve it as is.
 * Customer pages under /app live on the app host. Prefixing them with /app/admin would only make a 404.
 */
export function adminHostRedirect(path: string): string | null {
  if (path === "/login" || path.startsWith("/auth/")) return null;
  if (path === "/app/admin" || path.startsWith("/app/admin/")) return null;
  if (path === "/" || path === "/app") return "/app/admin";
  if (path.startsWith("/app/")) return APP_ORIGIN + path;
  if (path === "/status") return SITE_ORIGIN + path;
  return "/app/admin" + path;
}
