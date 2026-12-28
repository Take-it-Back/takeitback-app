import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";
import { adminHostRedirect, APP_ORIGIN, isAdminHost } from "@/lib/adminHost";
import { isAdminLocalPreview } from "@/lib/adminPreview";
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
    // Support form posts and session checks need the app project's keys, but the public URL must stay on www.
    // The page HTML therefore comes from the app deployment and asks www for the app build's /_next/static files.
    // Those are served by the static passthrough further down. (Rendering the page here instead breaks the form,
    // because the two deployments give the server action different ids.)
    if (rawPath === "/support") return NextResponse.rewrite(target);
    if (APP_ONLY(rawPath)) return NextResponse.redirect(target, 307);
  }
  // www.takeitback.app static passthrough. Vercel answers a missing /_next/static file with a 404 before any
  // next.config rewrite can run, so this runs in middleware, which goes first. Vercel skew protection puts
  // ?dpl=<deployment id> on static URLs. When that id is not this deployment's own, the file belongs to the
  // app deployment (the /support page passed through above), so fetch it from app.takeitback.app.
  // Files without ?dpl, or with this deployment's id, are served as usual.
  const staticHost = (request.headers.get("host") ?? "").toLowerCase();
  if (SITE_HOSTS.has(staticHost) && rawPath.startsWith("/_next/static/")) {
    const dpl = request.nextUrl.searchParams.get("dpl");
    const own = process.env.VERCEL_DEPLOYMENT_ID;
    if (dpl && own && dpl !== own) {
      try {
        const upstream = await fetch(new URL(rawPath + request.nextUrl.search, APP_ORIGIN), { headers: { accept: request.headers.get("accept") ?? "*/*" } });
        if (upstream.ok) {
          const headers = new Headers();
          for (const k of ["content-type", "cache-control", "etag", "access-control-allow-origin"]) {
            const v = upstream.headers.get(k);
            if (v) headers.set(k, v);
          }
          headers.set("x-tib-static-from", "app");
          return new NextResponse(upstream.body, { status: 200, headers });
        }
      } catch {
        // Fall through to the normal 404.
      }
    }
    return NextResponse.next();
  }
  // Vercel Speed Insights loads /<project hash>/script.js and posts to /<project hash>/vitals. The hash differs
  // per Vercel project, so the /support page (HTML from the app deployment) asks www for the app project's path,
  // which www does not serve. Pass those two files through to the app deployment.
  if (SITE_HOSTS.has(staticHost) && /^\/4ea480fd2269f297\/(script\.js|vitals)$/.test(rawPath)) {
    return NextResponse.rewrite(new URL(rawPath + request.nextUrl.search, APP_ORIGIN));
  }

  // Static files are never pages. Before the matcher included /_next/static, they skipped middleware;
  // keep it that way so the admin host does not redirect them to /app/admin/_next/... (which broke admin sign-in).
  if (rawPath.startsWith("/_next/static/")) return NextResponse.next();

  if (rawPath.startsWith("/api/")) return NextResponse.next();
  if (isAdminLocalPreview() && (rawPath === "/app" || rawPath.startsWith("/app/"))) {
    const previewHeaders = new Headers(request.headers);
    previewHeaders.set("x-tib-path", rawPath);
    return NextResponse.next({ request: { headers: previewHeaders } });
  }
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

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-tib-path", rawPath);
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(
    supabaseUrl(),
    publishableKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          const isAdminHttps = isAdminHost(host) && (request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https");
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          const refreshed = new Headers(request.headers);
          refreshed.set("x-tib-path", rawPath);
          response = NextResponse.next({ request: { headers: refreshed } });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, isAdminHttps ? { ...options, sameSite: "none", secure: true, path: options?.path ?? "/" } : options)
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
  matcher: ["/_next/static/:path*", "/4ea480fd2269f297/:path*", "/((?!_next/|api/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js|woff2?|txt|xml|json|webmanifest)$).*)", "/robots.txt", "/api/:path*"],
};
