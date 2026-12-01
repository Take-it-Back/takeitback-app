import { NextResponse } from "next/server";
import { z } from "zod";

/** Reads a JSON body and checks it against a schema. Bad or missing input gets a plain 400, never a crash. */
export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<{ ok: true; data: z.infer<S> } | { ok: false; response: NextResponse }> {
  const raw = await request.json().catch(() => ({}));
  const r = schema.safeParse(raw ?? {});
  if (!r.success) return { ok: false, response: NextResponse.json({ error: "That request didn't look right. Please try again." }, { status: 400 }) };
  return { ok: true, data: r.data };
}

/** Checks FormData against a schema (each field read as a string). */
export function readForm<S extends z.ZodType>(form: FormData, schema: S): { ok: true; data: z.infer<S> } | { ok: false } {
  const obj: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") obj[k] = v;
  const r = schema.safeParse(obj);
  return r.success ? { ok: true, data: r.data } : { ok: false };
}

// Shared pieces
export const zId = z.string().uuid();
export const zText = (max: number) => z.string().max(max);
