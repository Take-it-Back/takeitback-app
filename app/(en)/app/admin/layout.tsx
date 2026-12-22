import { headers } from "next/headers";
import { requireUser } from "@/lib/supabase/server";
import { requireAdminRole, ROLE_LABEL } from "@/lib/adminRole";
import { APP_ORIGIN, isAdminHost } from "@/lib/adminHost";
import { AdminSideBar, AdminTabBar } from "@/components/AdminNav";

/** Admin pages get their own nav. The customer nav hides itself here (components/AppNav.tsx). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireUser();
  const { role, email } = await requireAdminRole(supabase);
  const appHref = isAdminHost((await headers()).get("host")) ? `${APP_ORIGIN}/app` : "/app";
  return (
    <>
      <AdminSideBar role={role} roleLabel={ROLE_LABEL[role]} email={email ?? ""} appHref={appHref} />
      {children}
      <AdminTabBar role={role} />
    </>
  );
}
