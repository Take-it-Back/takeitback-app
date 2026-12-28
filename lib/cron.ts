import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { privileged } from "@/lib/supabase/privileged";

/** Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". Anything else is refused. */
export function cronAuthorized(req: Request): boolean {
  const want = process.env.CRON_SECRET;
  const got = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!want || !got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Calls a scheduled-job database function. Each one checks the same CRON_SECRET in the database. */
export async function cronRpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await privileged().rpc(fn, { p_secret: process.env.CRON_SECRET, ...args });
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

/** Wraps a job: refuses unauthorized calls, reports failures to Sentry, and answers with a small JSON summary. */
export function cronJob(name: string, run: () => Promise<Record<string, unknown>>) {
  return async function GET(req: Request) {
    if (!cronAuthorized(req)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
    try {
      const out = await run();
      await privileged().rpc("job_run_write", { p_job: name, p_source: "cron", p_ok: true, p_detail: out, p_error: null }).then(() => {}, () => {});
      return NextResponse.json({ ok: true, job: name, ...out });
    } catch (e) {
      Sentry.captureException(e, { tags: { cron: name } });
      const message = e instanceof Error ? e.message : "Job failed";
      await privileged().rpc("job_run_write", { p_job: name, p_source: "cron", p_ok: false, p_detail: null, p_error: message }).then(() => {}, () => {});
      return NextResponse.json({ ok: false, job: name, error: "Job failed" }, { status: 500 });
    }
  };
}
