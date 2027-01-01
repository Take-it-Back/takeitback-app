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

const APP_HOST = new URL(APP_ORIGIN).host;
// Paths that stay on the app host, along with everything under them, in any letter case. Keep these lowercase.
// /support must stay: www serves it by fetching the app host's copy, so a redirect back to www would loop.
// /.well-known must stay: Apple and Android do not follow redirects when they verify app links.
const APP_HOST_KEEPS = ["/app", "/login", "/auth", "/api", "/support", "/r", "/_next", "/4ea480fd2269f297", "/monitoring", "/.well-known"];

/**
 * The www address a public page on app.takeitback.app permanently redirects to, or null to serve the request as is.
 * Both hosts run the same build, and Google was indexing the app host's copies of the marketing pages.
 * `search` is the query string with its leading "?", or "".
 */
export function marketingRedirect(host: string | null | undefined, method: string, path: string, search = ""): string | null {
  if ((host ?? "").toLowerCase().replace(/:\d+$/, "") !== APP_HOST) return null;
  if (method !== "GET" && method !== "HEAD") return null;
  const lower = path.toLowerCase();
  if (APP_HOST_KEEPS.some((p) => lower === p || lower.startsWith(p + "/"))) return null;
  // Static files such as /sw.js and /robots.txt.
  if (path.slice(path.lastIndexOf("/") + 1).includes(".")) return null;
  // Joined as text, because new URL("//other.site", SITE_ORIGIN) would leave our domain.
  return SITE_ORIGIN + path + search;
}
