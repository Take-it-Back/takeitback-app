import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { isAdminLocalPreview } from "@/lib/adminPreview";
import { SideBar, TabBar } from "@/components/AppNav";
import AttributionPing from "@/components/AttributionPing";
import { cookies, headers } from "next/headers";
import { sendEmail } from "@/lib/email";
import { welcomeEmail } from "@/lib/emails/templates";

export const metadata: Metadata = { title: "Your cases", robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (isAdminLocalPreview()) {
    const path = (await headers()).get("x-tib-path") || "";
    const onAdmin = path === "/app/admin" || path.startsWith("/app/admin/");
    return (
      <div className="app-shell">
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          {!onAdmin ? <p className="panel-orange" style={{ margin: "12px 16px 0" }}><strong>Holiday support hours</strong> We reply within one business day.</p> : null}
          {children}
        </div>
      </div>
    );
  }
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { count }] = await Promise.all([
    supabase.from("profiles").select("full_name, is_admin, referred_by, language, created_at, welcome_sent_at").eq("id", user.id).maybeSingle(),
    supabase.from("cases").select("id", { count: "exact", head: true }).not("status", "in", "(won,settled,closed)"),
  ]);
  const { data: hold } = await supabase.from("profiles").select("suspended_at").eq("id", user.id).maybeSingle();
  if (hold && "suspended_at" in hold && hold.suspended_at && !profile?.is_admin) {
    const { deleteAccount, withdrawHealthConsent } = await import("@/lib/actions");
    const notice = (await cookies()).get("tib_paused_notice")?.value;
    return (
      <main id="main" className="app-main">
        <h1 className="page-title">Account paused</h1>
        <p>This account is paused. Write to hello@takeitback.app if you think that is a mistake.</p>
        {notice === "consent" ? <p>Health data consent withdrawn. We will ask again before the next scan.</p> : null}
        {notice === "delete" ? <p>Type DELETE to confirm account deletion.</p> : null}
        <div className="stack g12" style={{ marginTop: 16 }}>
          <a className="btn-plain" href="/api/export">Export my data</a>
          <form action={withdrawHealthConsent}>
            <input type="hidden" name="paused" value="1" />
            <button className="btn-plain" type="submit">Withdraw health consent</button>
          </form>
          <form action={deleteAccount} className="stack g8">
            <input type="hidden" name="paused" value="1" />
            <label>Type DELETE to confirm<input name="confirm" autoComplete="off" /></label>
            <button className="btn-plain" type="submit">Delete my account</button>
          </form>
          <form action="/auth/signout" method="post"><button className="btn-plain" type="submit">Sign out</button></form>
        </div>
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
  const path = (await headers()).get("x-tib-path") || "";
  const onAdmin = path === "/app/admin" || path.startsWith("/app/admin/");
  const { data: announcements } = onAdmin ? { data: [] } : await supabase.rpc("active_announcements");
  const notices = Array.isArray(announcements) ? announcements as { id: string; title: string; body: string }[] : [];
  return (
    <div className="app-shell">
      <Suspense>
        <SideBar name={profile?.full_name || user.email || ""} counts={{ open: count ?? 0 }} admin={!!profile?.is_admin} />
      </Suspense>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {notices.length ? (
          <div className="stack g8" style={{ padding: "12px 16px 0", maxWidth: 760, width: "100%", margin: "0 auto" }}>
            {notices.map((n) => (
              <p key={n.id} className="panel-orange" style={{ margin: 0 }}><strong>{n.title}</strong> {n.body}</p>
            ))}
          </div>
        ) : null}
        {children}
      </div>
      <TabBar />
      <AttributionPing />
    </div>
  );
}
