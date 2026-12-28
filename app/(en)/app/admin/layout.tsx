import { headers } from "next/headers";
import { requireAdminPage } from "@/lib/adminAccess";
import { ROLE_LABEL } from "@/lib/adminRole";
import { adminRpc } from "@/lib/adminData";
import { readIntegrations } from "@/lib/adminOps";
import AdminShell from "@/components/admin/AdminShell";
import SalHubBridge from "./SalHubBridge";
import "@/app/admin.css";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { supabase, role, email } = await requireAdminPage();
  const badges = await adminRpc<{ open_support?: number; needs_help?: number; stuck?: number; past_due?: number; errors_7d?: number; privacy_open?: number }>(supabase, "admin_badges");
  const integrations = await readIntegrations();
  const envLabel = !integrations.checked ? "Status unchecked" : integrations.liveStripe ? "Live" : "Test mode";
  void headers;
  return (
    <>
      <SalHubBridge badges={{ openSupport: badges.data?.open_support ?? 0, recentErrors: badges.data?.errors_7d ?? 0 }} />
      <AdminShell role={role} roleLabel={ROLE_LABEL[role]} email={email} badges={badges.data ?? {}} envLabel={envLabel}>
        {children}
      </AdminShell>
    </>
  );
}
