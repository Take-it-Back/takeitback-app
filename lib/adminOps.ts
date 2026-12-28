import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { APP_ORIGIN, isAdminHost } from "@/lib/adminHost";
import { executeAdminOp, type AdminOpResult } from "@/lib/adminOpsExecute";
import { isAdminLocalPreview } from "@/lib/adminPreview";
import { readLocalIntegrations, type IntegrationRead } from "@/lib/integrationStatus";

async function accessToken(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Runs a named admin operation on the app deployment, or directly when this process is the app. */
export async function runAdminOp(body: Record<string, unknown>): Promise<AdminOpResult> {
  if (isAdminLocalPreview()) return { ok: false, message: "Local preview does not save changes." };
  const token = await accessToken();
  if (!token) return { ok: false, message: "Sign in again." };
  const host = (await headers()).get("host");
  if (isAdminHost(host)) {
    try {
      const res = await fetch(`${APP_ORIGIN}/api/admin/operations`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as AdminOpResult | null;
      if (!json) return { ok: false, message: "The app deployment did not answer." };
      return json;
    } catch {
      return { ok: false, message: "Could not reach the app deployment." };
    }
  }
  return executeAdminOp(token, body);
}

export const readIntegrations = cache(async (): Promise<IntegrationRead> => {
  if (isAdminLocalPreview()) {
    return { ...readLocalIntegrations(), stripe: true, resend: true, cron: true, billing: true, anthropic: true, vapid: true, lob: true, telnyx: true, apple: false, liveStripe: false };
  }
  const host = (await headers()).get("host");
  if (!isAdminHost(host)) return readLocalIntegrations();
  const result = await runAdminOp({ op: "status" });
  if (!result.ok || !result.data) return { checked: false, error: result.message || "The status could not be checked." };
  return result.data as IntegrationRead;
});
