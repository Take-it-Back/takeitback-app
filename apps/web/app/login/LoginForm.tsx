"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { EVENTS, identify, track } from "@/lib/product-events";
import { CtaButton } from "@/components/ui";
import SocialSignIn from "@/components/SocialSignIn";
import type { Providers } from "@/lib/authProviders";
import { authOrigin } from "@/lib/authOrigin";

export default function LoginForm({ providers }: { providers: Providers }) {
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">(params.get("mode") === "signup" ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error"));
  const [notice, setNotice] = useState<string | null>(null);
  const rawNext = params.get("next") || "/app";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/app";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const supabase = createClient();
    const origin = authOrigin();
    try {
      if (mode === "signup") {
        if (!adult) throw new Error("Please confirm you're 18 or older to create an account.");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name, age_confirmed_at: new Date().toISOString() }, emailRedirectTo: `${origin}/auth/callback?next=/app` },
        });
        if (error) throw error;
        if (data.user) identify(data.user.id);
        track(EVENTS.signedUp, { method: "email" });
        if (data.session) {
          router.push("/app");
          router.refresh();
        } else {
          setNotice("Check your email for a link to confirm your account. Then come back and sign in.");
        }
      } else if (mode === "signin") {
        const login = email.trim();
        const { data: signedIn, error } = await supabase.auth.signInWithPassword({ email: login, password });
        if (error) throw error;
        if (signedIn?.user) identify(signedIn.user.id);
        track(EVENTS.signedIn, { method: "email" });
        router.push(next);
        router.refresh();
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/app/you%3Freset%3D1` });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setError(
        /rate limit|too many/i.test(msg) ? "We're getting a lot of sign-ups right now. Please try again in a few minutes."
        : /invalid login credentials/i.test(msg) ? "That email or password doesn't match. Try again or reset your password."
        : /email not confirmed/i.test(msg) ? "Please confirm your email first. Check your inbox for the link we sent."
        : /already registered/i.test(msg) ? "That email already has an account. Sign in instead."
        : msg || "Something went wrong. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="stack g16" style={{ width: "100%", maxWidth: 400 }}>
      <h1 className="serif" style={{ margin: 0, fontSize: 40, lineHeight: 1.05 }}>
        {mode === "signup" ? <>Let's take it <em className="o">back</em>.</> : mode === "signin" ? <>Welcome <em className="o">back</em>.</> : <>Reset your <em className="o">password</em></>}
      </h1>
      <p className="muted" style={{ margin: 0 }}>
        {mode === "signup" ? "Free to start. Takes a minute." : mode === "signin" ? "Sign in to see your cases." : "We'll email you a link."}
      </p>
      {mode !== "reset" && <SocialSignIn providers={providers} next={next} />}
      {mode === "signup" && (
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </div>
      )}
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" aria-invalid={error ? true : undefined} aria-describedby={error ? "login-error" : undefined} type={mode === "signin" ? "text" : "email"} inputMode="email" autoCapitalize="none" spellCheck={false} className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete={mode === "signin" ? "username" : "email"} required />
      </div>
      {mode !== "reset" && (
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" aria-invalid={error ? true : undefined} aria-describedby={error ? "login-error" : undefined} type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required />
        </div>
      )}
      {mode === "signup" && (
        <label className="row g8" style={{ alignItems: "flex-start", fontSize: 15 }}>
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} required style={{ marginTop: 4, width: 18, height: 18 }} />
          <span>I&apos;m 18 or older and I agree to the <Link href="/terms" target="_blank">Terms</Link> and <Link href="/privacy" target="_blank">Privacy Policy</Link>.</span>
        </label>
      )}
      {error && <p id="login-error" className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
      {notice && <p className="panel-gray" role="status" style={{ margin: 0, fontSize: 15 }}>{notice}</p>}
      <CtaButton block disabled={busy} variant="ink">
        {busy ? "One moment…" : mode === "signup" ? "Create my account" : mode === "signin" ? "Sign in" : "Send reset link"}
      </CtaButton>
      <div className="row wrap between g8" style={{ fontSize: 15 }}>
        {mode === "signin" ? (
          <>
            <button type="button" className="btn-text" onClick={() => setMode("signup")}>New here? Create an account</button>
            <button type="button" className="btn-text muted" onClick={() => setMode("reset")}>Forgot password</button>
          </>
        ) : (
          <button type="button" className="btn-text" onClick={() => setMode("signin")}>I already have an account</button>
        )}
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        {mode === "signup" && providers && Object.values(providers).some(Boolean) ? "Signing up with Apple or Google also confirms you're 18 or older and agree to the Terms. " : ""}
        Take it back gives information and self-help tools, not legal advice.
      </p>
    </form>
  );
}
