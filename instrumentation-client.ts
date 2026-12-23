/* Browser monitoring. Both are off until their key is set in Vercel:
 *   NEXT_PUBLIC_SENTRY_DSN   - a Sentry DSN (write-only, safe in the browser)
 *   NEXT_PUBLIC_POSTHOG_KEY  - a PostHog project key (public by design)
 * Nothing sensitive goes here: those two are the only values read.
 * The SDKs load after the page has finished loading and the browser is idle, so they never
 * compete with the first view on a phone. Errors thrown before they load are kept and sent once they do. */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const phKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

type SentryModule = typeof import("@sentry/nextjs");
let sentryReady: Promise<SentryModule> | null = null;
const earlyErrors: unknown[] = [];

function loadSentry(): Promise<SentryModule> | null {
  if (!dsn) return null;
  if (!sentryReady) {
    sentryReady = import("@sentry/nextjs").then((Sentry) => {
      Sentry.init({
        dsn,
        environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
        release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
        tracesSampleRate: 0,
      });
      for (const err of earlyErrors.splice(0)) Sentry.captureException(err);
      return Sentry;
    });
  }
  return sentryReady;
}

function loadPosthog() {
  if (!phKey) return;
  void import("posthog-js").then(({ default: posthog }) => {
    if (posthog.__loaded) return;
    posthog.init(phKey, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      person_profiles: "identified_only",
      capture_pageview: "history_change",
    });
    // Every event says which app and which surface it came from (docs/analytics-events.md).
    posthog.register({ app: "takeitback", platform: "web" });
  });
}

function whenIdle(fn: () => void) {
  const idle = () => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
    if (ric) ric(fn, { timeout: 3000 });
    else setTimeout(fn, 1500);
  };
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

if (typeof window !== "undefined" && (dsn || phKey)) {
  if (dsn) {
    const keep = (err: unknown) => {
      if (!sentryReady && earlyErrors.length < 20) earlyErrors.push(err);
    };
    window.addEventListener("error", (e) => keep(e.error ?? e.message));
    window.addEventListener("unhandledrejection", (e) => keep(e.reason));
  }
  whenIdle(() => {
    loadSentry();
    loadPosthog();
  });
}

export function onRouterTransitionStart(...args: Parameters<SentryModule["captureRouterTransitionStart"]>) {
  const ready = loadSentry();
  if (ready) void ready.then((Sentry) => Sentry.captureRouterTransitionStart(...args));
}
