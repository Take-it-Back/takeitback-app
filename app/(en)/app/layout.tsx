import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { isAdminLocalPreview } from "@/lib/adminPreview";
import { SideBar, TabBar } from "@/components/AppNav";
import AttributionPing from "@/components/AttributionPing";
import { cookies } from "next/headers";
import { sendEmail } from "@/lib/email";
import { welcomeEmail } from "@/lib/emails/templates";

export const metadata: Metadata = { title: "Your cases", robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (isAdminLocalPreview()) return <div className="app-shell">{children}</div>;
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { count }] = await Promise.all([
    supabase.from("profiles").select("full_name, is_admin, referred_by, language, created_at, welcome_sent_at").eq("id", user.id).maybeSingle(),
    supabase.from("cases").select("id", { count: "exact", head: true }).not("status", "in", "(won,settled,closed)"),
  ]);
  const { data: hold } = await supabase.from("profiles").select("suspended_at").eq("id", user.id).maybeSingle();
  if (hold && "suspended_at" in hold && hold.suspended_at && !profile?.is_admin) {
    return (
      <main id="main" className="app-main">
        <h1 className="page-title">Account paused</h1>
        <p>This account is paused. Write to hello@takeitback.app if you think that is a mistake.</p>
      </main>
    );
  }
  // Invited by a friend? Link the accounts once (the database only allows it for new accounts).
  const jar = await cookies();
  const ref = jar.get("tib_ref")?.value;
  if (ref && profile && !profile.referred_by) await supabase.rpc("claim_referral", { p_code: ref });
  // Signed up from the Spanish page: start with Spanish explanations (only for brand-new accounts, so a later switch sticks).
  if (jar.get("tib_lang")?.value === "es" && profile && profile.language !== "es" && Date.now() - new Date(profile.created_at).getTime() < 3600000) {
    await supabase.from("profiles").update({ language: "es" }).eq("id", user.id);
  }
  // Welcome email, once, for new accounts.
  if (profile && !profile.welcome_sent_at && user.email && Date.now() - new Date(profile.created_at).getTime() < 7 * 86400000) {
    const { error } = await supabase.from("profiles").update({ welcome_sent_at: new Date().toISOString() }).eq("id", user.id).is("welcome_sent_at", null);
    if (!error) {
      const w = welcomeEmail(profile.full_name);
      await sendEmail(user.email, w.subject, w.text, w.html).catch(() => null);
    }
  }
  const { data: announcements } = await supabase.rpc("active_announcements");
  const notices = Array.isArray(announcements) ? announcements as { id: string; title: string; body: string }[] : [];
  return (
    <div className="app-shell">
      <Suspense>
        <SideBar name={profile?.full_name || user.email || ""} counts={{ open: count ?? 0 }} admin={!!profile?.is_admin} />
      </Suspense>
      {notices.length ? (
        <div className="stack g8" style={{ padding: "12px 16px 0" }}>
          {notices.map((n) => (
            <p key={n.id} className="panel-orange" style={{ margin: 0 }}><strong>{n.title}</strong> {n.body}</p>
          ))}
        </div>
      ) : null}
      {children}
      <TabBar />
      <AttributionPing />
    </div>
  );
}
