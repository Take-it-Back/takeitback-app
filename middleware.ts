import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";
import { adminHostRedirect, APP_ORIGIN, isAdminHost } from "@/lib/adminHost";
import { stateFromZip, stateSlug } from "@/lib/legalAid";

// www.takeitback.app is served by the takeitback-site project, which holds no server keys.
// Signed-in pages and sign-in move to app.takeitback.app; API calls (webhooks, health, forms) are passed through to it.
// Public /support stays on www so the sitemap URL returns 200 and can be indexed. Guest ticket links under /support/ still go to the app.
const SITE_HOSTS = new Set(["www.takeitback.app", "takeitback.app"]);
const APP_ONLY = (p: string) => p === "/login" || p.startsWith("/app") || p.startsWith("/auth/") || p.startsWith("/support/") || p.startsWith("/r/");

export async function middleware(request: NextRequest) {
  // admin.takeitback.app serves only the admin (Admin Dashboard Build Directions, Section 2):
  // "/" there is /app/admin, sign-in still works, customer pages go to the app host, and everything else is not found.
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
    // The public /support page is rendered by this site deployment, so its HTML asks for this
    // deployment's /_next/static files and they load. Only the form post (a server action) goes to
    // the app project, which holds the email keys. Both deployments build the same commit, and the
    // action id in the page matches on both. The public URL stays on www so it can be indexed.
    if (rawPath === "/support" && request.method === "POST") return NextResponse.rewrite(target);
    if (APP_ONLY(rawPath)) return NextResponse.redirect(target, 307);
  }
  if (rawPath.startsWith("/api/")) return NextResponse.next();
  if (isAdminHost(host)) {
    if (rawPath === "/robots.txt") return new NextResponse("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain" } });
    const to = adminHostRedirect(rawPath);
    if (to?.startsWith("https://")) return NextResponse.redirect(new URL(to + request.nextUrl.search));
    if (to) {
      const url = request.nextUrl.clone();
      url.pathname = to;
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
