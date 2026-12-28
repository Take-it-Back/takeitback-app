import { NextResponse } from "next/server";
import { executeAdminOp } from "@/lib/adminOpsExecute";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** App-host operations for the admin portal. The admin host calls this with the admin's access token. */
export async function POST(request: Request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ ok: false, message: "Sign in again." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return NextResponse.json({ ok: false, message: "Missing operation." }, { status: 400 });
  const result = await executeAdminOp(token, body);
  return NextResponse.json(result, { status: result.ok ? 200 : 400, headers: { "Cache-Control": "no-store" } });
}
