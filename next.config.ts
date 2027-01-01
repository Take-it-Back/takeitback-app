import type { NextConfig } from "next";

// Content Security Policy. Inline scripts are needed by Next.js; everything else is limited to known services.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://us-assets.i.posthog.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://*.supabase.co https://www.google.com https://www.googletagmanager.com https://*.google-analytics.com https://www.takeitback.app https://*.takeitback.app",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.ingest.us.sentry.io https://us.i.posthog.com https://us-assets.i.posthog.com",
  "frame-src 'self' blob:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  // www is here because sign out and account deletion are form posts that end on "/", which the app host redirects to www.
  "form-action 'self' https://www.takeitback.app https://checkout.stripe.com https://billing.stripe.com",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Forms only carry text; files go straight to private storage.
    serverActions: {
      bodySizeLimit: "1mb",
      // www.takeitback.app passes the /support page and its form post through to app.takeitback.app.
      // Without this, Next.js rejects the forwarded server action because the browser Origin
      // (www.takeitback.app) does not match x-forwarded-host (app.takeitback.app), and the form returns 500.
      allowedOrigins: ["www.takeitback.app", "takeitback.app", "app.takeitback.app"],
    },
  },
  async redirects() {
    return [
      { source: "/help-with", destination: "/fight", permanent: true },
      { source: "/help-with/renters", destination: "/fight/landlords", permanent: true },
      { source: "/help-with/:slug", destination: "/fight/:slug", permanent: true },
      { source: "/laws", destination: "/states", statusCode: 301 },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
      {
        source: "/:path*",
        missing: [{ type: "host", value: "admin.takeitback.app" }],
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: CSP },
        ],
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "admin.takeitback.app" }],
        headers: [
          { key: "Content-Security-Policy", value: CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self' https://admin.squaredawaylabs.com") },
        ],
      },
      {
        // Icons and the share image change rarely; cache them for a day and refresh in the background.
        source: "/:file(icons/.*|og.png|icon.svg)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
