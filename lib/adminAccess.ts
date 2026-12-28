import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { requireAdminRole, type AdminRole } from "@/lib/adminRole";
import { isAdminLocalPreview, PREVIEW_ADMIN } from "@/lib/adminPreview";
import type { createClient } from "@/lib/supabase/server";

type Sb = Awaited<ReturnType<typeof createClient>>;

export async function requireAdminPage(allowed?: AdminRole[]): Promise<{
  supabase: Sb | null;
  role: AdminRole;
  email: string;
  preview: boolean;
  userId: string;
}> {
  if (isAdminLocalPreview()) {
    if (allowed && !allowed.includes(PREVIEW_ADMIN.role)) notFound();
    return { supabase: null, role: PREVIEW_ADMIN.role, email: PREVIEW_ADMIN.email, preview: true, userId: "00000000-0000-4000-8000-000000000000" };
  }
  const { supabase, user } = await requireUser();
  const { role, email } = await requireAdminRole(supabase, allowed);
  return { supabase, role, email: email ?? "", preview: false, userId: user.id };
}

export function previewWriteBlocked(): { ok: false; message: string } {
  return { ok: false, message: "Local preview does not save changes." };
}

export function redirectIfLegacy(path: string, dest: string) {
  redirect(dest);
}
