import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";
import { stateFromZip, stateSlug } from "@/lib/legalAid";

const isAdminHost = (h: string | null) => (h ?? "").toLowerCase().startsWith("admin.");
// www.takeitback.app is served by the takeitback-site project, which holds no server keys.
// Signed-in pages and sign-in move to app.takeitback.app; API calls (webhooks, health, forms) are passed through to it.
// Public /support stays on www so the sitemap URL returns 200 and can be indexed. Guest ticket links under /support/ still go to the app.
const SITE_HOSTS = new Set(["www.takeitback.app", "takeitback.app"]);
const APP_ORIGIN = "https://app.takeitback.app";
const APP_ONLY = (p: string) => p === "/login" || p.startsWith("/app") || p.startsWith("/auth/") || p.startsWith("/support/") || p.startsWith("/r/");

export async function middleware(request: NextRequest) {
  // admin.takeitback.app serves only the admin (Admin Dashboard Build Directions, Section 2):
  // "/" there is /app/admin, sign-in still works, and everything else is not found.
  const host = request.headers.get("host");
  const rawPath = request.nextUrl.pathname;
  // Old /legal-aid?zip=12345 links (shared or bookmarked) still go to the state page.
  // The lookup lives here so /legal-aid itself stays static and CDN cacheable.
  if (rawPath === "/legal-aid" && request.nextUrl.searchParams.has("zip")) {
    const st = stateFromZip(request.nextUrl.searchParams.get("zip"));
    if (st) return NextResponse.redirect(new URL(`/legal-aid/${stateSlug(st)}`, request.url), 307);
  }
  if (SITE_HOSTS.has((host ?? "").toLowerCase())) {
    const target = new URL(rawPath + request.nextUrl.search, APP_ORIGIN);
    if (rawPath.startsWith("/api/")) return NextResponse.rewrite(target);
    // Support form posts and session checks need the app project's keys, but the public URL must stay on www.
    if (rawPath === "/support") return NextResponse.rewrite(target);
    if (APP_ONLY(rawPath)) return NextResponse.redirect(target, 307);
  }
  if (rawPath.startsWith("/api/")) return NextResponse.next();
  if (isAdminHost(host)) {
    if (rawPath === "/robots.txt") return new NextResponse("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain" } });
    if (rawPath !== "/login" && !rawPath.startsWith("/auth/") && !rawPath.startsWith("/app/admin")) {
      const url = request.nextUrl.clone();
      url.pathname = "/app/admin" + (rawPath === "/" ? "" : rawPath);
      return NextResponse.redirect(url);
    }
  }

  // Public pages: nothing to do here (the session refresh only matters for the app and sign-in).
  if (!isAdminHost(host) && !rawPath.startsWith("/app") && rawPath !== "/login") return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseUrl(),
    publishableKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Verifies the token locally and refreshes it when it is about to expire.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? data.claims : null;

  const path = request.nextUrl.pathname;
  if (!user && path.startsWith("/app")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    const out = NextResponse.redirect(url);
    if (isAdminHost(host)) out.headers.set("X-Robots-Tag", "noindex, nofollow");
    return out;
  }
  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = isAdminHost(host) ? "/app/admin" : "/app";
    url.search = "";
    return NextResponse.redirect(url);
  }
  // Came from the Spanish page: remember it so new accounts start with Spanish explanations.
  if (path === "/login" && request.nextUrl.searchParams.get("lang") === "es") {
    response.cookies.set("tib_lang", "es", { maxAge: 60 * 60 * 24 * 30, path: "/", sameSite: "lax" });
  }
  if (isAdminHost(host)) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  // Everything except static files, so the admin host can route its own paths.
  matcher: ["/((?!_next/|api/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js|woff2?|txt|xml|json|webmanifest)$).*)", "/robots.txt", "/api/:path*"],
};
