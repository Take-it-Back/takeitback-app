import { z } from "zod";

// Every setting the server reads, checked once at startup (instrumentation.ts).
// Required settings must be present; optional ones must look right when they are set.
// Problems are logged and sent to Sentry rather than crashing the site; /api/health shows what is missing.
const opt = (s: z.ZodString) => s.optional().or(z.literal(""));
export const EnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: opt(z.string().startsWith("sb_publishable_")),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: opt(z.string().min(20)),
  SUPABASE_SECRET_KEY: opt(z.string().startsWith("sb_secret_")),
  NEXT_PUBLIC_SITE_URL: opt(z.string().url()),
  BILLING_SECRET: opt(z.string().min(16)),
  CRON_SECRET: opt(z.string().min(16)),
  ANTHROPIC_API_KEY: opt(z.string().startsWith("sk-ant-")),
  ANTHROPIC_MODEL: opt(z.string().min(3)),
  STRIPE_SECRET_KEY: opt(z.string().regex(/^(sk|rk)_(test|live)_/)),
  STRIPE_WEBHOOK_SECRET: opt(z.string().startsWith("whsec_")),
  RESEND_API_KEY: opt(z.string().startsWith("re_")),
  EMAIL_FROM: opt(z.string().min(3)),
  VAPID_PRIVATE_KEY: opt(z.string().min(20)),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: opt(z.string().min(20)),
  SENTRY_DSN: opt(z.string().url()),
  NEXT_PUBLIC_POSTHOG_KEY: opt(z.string().startsWith("phc_")),
  NEXT_PUBLIC_POSTHOG_HOST: opt(z.string().url()),
  FIREBASE_SERVICE_ACCOUNT: opt(z.string().min(20)),
  GOOGLE_PLAY_SERVICE_ACCOUNT: opt(z.string().min(20)),
}).refine((e) => Boolean(e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || e.NEXT_PUBLIC_SUPABASE_ANON_KEY), {
  message: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required",
  path: ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"],
});

/** Names of settings that are missing or malformed (names only, never values). */
export function envProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  const r = EnvSchema.safeParse(env);
  return r.success ? [] : [...new Set(r.error.issues.map((i) => String(i.path[0])))];
}
