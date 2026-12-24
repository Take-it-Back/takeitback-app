import type { NextConfig } from "next";

// Content Security Policy. Inline scripts are needed by Next.js; everything else is limited to known services.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://us-assets.i.posthog.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co https://www.google.com https://www.googletagmanager.com https://*.google-analytics.com https://www.takeitback.app https://*.takeitback.app",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.ingest.us.sentry.io https://us.i.posthog.com https://us-assets.i.posthog.com",
  "frame-src 'self' blob:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Forms only carry text; files go straight to private storage.
    serverActions: { bodySizeLimit: "1mb" },
  },
  async redirects() {
    return [
      { source: "/help-with", destination: "/fight", permanent: true },
      { source: "/help-with/renters", destination: "/fight/landlords", permanent: true },
      { source: "/help-with/:slug", destination: "/fight/:slug", permanent: true },
      { source: "/laws", destination: "/states", statusCode: 301 },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      // www.takeitback.app passes /support (and /api/*) through to the app project, so that HTML comes
      // from the app deployment and asks www for the app build's /_next/static files. Files this
      // deployment has are served first; only files it does not have fall through to here and are
      // fetched from the app deployment, so the page's scripts and styles load instead of 404ing.
      fallback: [
        {
          source: "/_next/static/:path*",
          destination: "https://app.takeitback.app/_next/static/:path*",
          has: [{ type: "host", value: "www\\.takeitback\\.app" }],
        },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: CSP },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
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
