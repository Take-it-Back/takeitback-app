import * as Sentry from "@sentry/nextjs";

// Server and edge error reporting. Off until SENTRY_DSN is set in Vercel (server only).
export async function register() {
  const dsn = process.env.SENTRY_DSN;
  if (dsn) {
    Sentry.init({
      dsn,
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      release: process.env.VERCEL_GIT_COMMIT_SHA,
      tracesSampleRate: 0,
    });
  }
  // Check every setting once at startup (zod). Names only are reported, never values.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { envProblems } = await import("@/lib/env");
    const problems = envProblems();
    if (problems.length) {
      console.error(`[env] missing or malformed settings: ${problems.join(", ")}`);
      if (dsn) Sentry.captureMessage(`Settings missing or malformed: ${problems.join(", ")}`, "warning");
    }
  }
}

export const onRequestError = Sentry.captureRequestError;
