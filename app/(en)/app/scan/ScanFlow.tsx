"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { CtaButton, Mark } from "@/components/ui";
import { US_STATES } from "@/lib/states";
import { todayISO } from "@/lib/format";
import { haptic, isNativeApp } from "@/lib/native";
import { clearPendingScan, filesFromPending, isNetworkError, loadPendingScan, pendingFromFiles, savePendingScan } from "@/lib/offlineScan";

const KINDS = [
  ["medical", "Medical bill"],
  ["insurance", "Insurance denial"],
  ["landlord", "Landlord"],
  ["debt", "Debt collector"],
  ["other", "Not sure"],
] as const;

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

export default function ScanFlow({ userId, defaultState }: { userId: string; defaultState: string }) {
  const router = useRouter();
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [kind, setKind] = useState<string>("other");
  const [state, setState] = useState(defaultState);
  const [insured, setInsured] = useState("yes");
  const [paid, setPaid] = useState("no");
  const [received, setReceived] = useState(todayISO());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const ok = Array.from(list).filter((f) => ACCEPT.split(",").includes(f.type) && f.size <= 20 * 1024 * 1024);
    if (ok.length < list.length) setError("Some files were skipped. Use photos (JPG, PNG) or PDFs under 20 MB.");
    else setError(null);
    setFiles((prev) => [...prev, ...ok].slice(0, 8));
  }

  /** In the iPhone app, use the built-in document scanner (finds the page edges and straightens it). */
  async function takePhoto() {
    if (!isNativeApp()) {
      camRef.current?.click();
      return;
    }
    try {
      const { DocumentScanner, ResponseType } = await import("@capgo/capacitor-document-scanner");
      const { scannedImages, status } = await DocumentScanner.scanDocument({ responseType: ResponseType.Base64, maxNumDocuments: 8, croppedImageQuality: 85 });
      if (status === "cancel" || !scannedImages?.length) return;
      const pages = scannedImages.map((b64, i) => {
        const data = b64.replace(/^data:[^,]+,/, "");
        const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
        return new File([bytes], `scan-${Date.now()}-${i + 1}.jpg`, { type: "image/jpeg" });
      });
      setError(null);
      setFiles((prev) => [...prev, ...pages].slice(0, 8));
      haptic("success");
    } catch {
      camRef.current?.click();
    }
  }

  const retrying = useRef(false);

  async function sendScan(
    chosen: File[],
    answers: { kind: string; state: string; insured: string; paid: string; received: string },
    resumeCaseId: string | null,
  ) {
    if (!chosen.length) {
      setError("Add a photo or file of the letter first.");
      return;
    }
    setError(null);
    const draft = (caseId: string | null) => pendingFromFiles({
      userId,
      kind: answers.kind,
      state: answers.state,
      insured: answers.insured,
      paid: answers.paid,
      received: answers.received,
      caseId,
      savedAt: Date.now(),
    }, chosen);

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      await savePendingScan(draft(resumeCaseId));
      setFiles(chosen);
      setError("You're offline. We kept your photos and answers on this device and will send them automatically when you're back online.");
      return;
    }

    const supabase = createClient();
    let createdId: string | null = null;
    let savedCaseId: string | null = resumeCaseId;
    const uploaded: string[] = [];
    try {
      setBusy(resumeCaseId ? "Sending your saved scan…" : "Saving your document…");
      let c: { id: string } | null = resumeCaseId ? { id: resumeCaseId } : null;
      if (!c) {
        const { data: created, error: ce } = await supabase
          .from("cases")
          .insert({ user_id: userId, category: answers.kind, title: KINDS.find((k) => k[0] === answers.kind)?.[1] || "New case", status: "analyzing", received_date: answers.received, insured: answers.kind === "medical" || answers.kind === "insurance" ? answers.insured : null, paid: answers.paid, user_state: answers.state || null })
          .select("id")
          .single();
        if (ce?.message?.includes("free_limit")) { router.push("/app/scan"); router.refresh(); throw new Error("Free includes 1 scan a month. Try Premium for unlimited scans."); }
        if (ce || !created) throw new Error(ce?.message || "Couldn't create the case.");
        c = created;
        createdId = created.id;
        if (answers.state) await supabase.from("profiles").update({ state: answers.state }).eq("id", userId);

        for (const [i, f] of chosen.entries()) {
          const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
          const path = `${userId}/${c.id}/${Date.now()}-${i}-${safe}`;
          const { error: ue } = await supabase.storage.from("case-files").upload(path, f, { contentType: f.type });
          if (ue) throw new Error(ue.message || "The upload didn't finish. Check your connection and try again.");
          uploaded.push(path);
          const { error: de } = await supabase.from("documents").insert({ case_id: c.id, user_id: userId, kind: "original", storage_path: path, file_name: f.name, mime_type: f.type, label: chosen.length > 1 ? `Page ${i + 1}` : "Original document" });
          if (de) throw new Error(de.message || "We couldn't save your document. Please try again.");
        }
        // Everything is saved; from here a failure leaves a case the person can retry from.
        createdId = null;
        savedCaseId = c.id;
      }

      setBusy("Reading the fine print…");
      const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ caseId: c.id }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "We couldn't read it.");
      await clearPendingScan(userId);
      router.push(`/app/cases/${c.id}/found${json.warning ? `?note=${encodeURIComponent(json.warning)}` : ""}`);
      router.refresh();
    } catch (err) {
      const offline = isNetworkError(err);
      // An upload that didn't finish shouldn't leave an empty case behind or use up a free scan.
      if (createdId) {
        if (uploaded.length) await supabase.storage.from("case-files").remove(uploaded).catch(() => {});
        await supabase.from("cases").delete().eq("id", createdId).then(() => {}, () => {});
        savedCaseId = null;
      }
      if (offline) {
        await savePendingScan(draft(savedCaseId));
        setFiles(chosen);
        setBusy(null);
        setError("The connection dropped. We kept your photos and answers on this device and will send them automatically when you're back online.");
        return;
      }
      setBusy(null);
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await sendScan(files, { kind, state, insured, paid, received }, null);
  }

  useEffect(() => {
    let cancelled = false;
    async function retrySaved() {
      if (retrying.current || cancelled) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const saved = await loadPendingScan(userId);
      if (!saved || cancelled || retrying.current) return;
      retrying.current = true;
      const restored = filesFromPending(saved);
      setFiles(restored);
      setKind(saved.kind);
      setState(saved.state);
      setInsured(saved.insured);
      setPaid(saved.paid);
      setReceived(saved.received);
      try {
        await sendScan(restored, { kind: saved.kind, state: saved.state, insured: saved.insured, paid: saved.paid, received: saved.received }, saved.caseId);
      } finally {
        retrying.current = false;
      }
    }
    void retrySaved();
    const onOnline = () => { void retrySaved(); };
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
    // sendScan uses the latest router; retry only depends on the signed-in user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  if (busy)
    return (
      <div className="stack g16 center" style={{ alignItems: "center", paddingTop: 120 }} role="status" aria-live="polite">
        <span style={{ animation: "wig 1.2s ease infinite", display: "inline-flex" }}><Mark size={56} /></span>
        <span className="serif" style={{ fontSize: 28 }}>{busy}</span>
        <span className="hand muted" style={{ fontSize: 24 }}>this takes about half a minute</span>
      </div>
    );

  return (
    <form onSubmit={submit} className="stack g24">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <h1 className="page-title">Scan a <em className="o">letter</em></h1>
        <Link href="/app" className="btn-plain">Cancel</Link>
      </div>

      <section className="stack g12">
        <div style={{ background: "#222", borderRadius: 24, minHeight: 220, padding: 20, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, color: "#fff", textAlign: "center" }}>
          {files.length ? (
            <div className="stack g8" style={{ width: "100%" }}>
              {files.map((f, i) => (
                <div key={i} className="row between g8" style={{ background: "rgba(255,255,255,0.1)", borderRadius: 12, padding: "10px 14px" }}>
                  <span style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i + 1}. {f.name}</span>
                  <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="btn-text" style={{ color: "#fff", fontSize: 14 }}>Remove</button>
                </div>
              ))}
              <span className="hand" style={{ fontSize: 22 }}>more pages? add them too</span>
            </div>
          ) : (
            <>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#E07A52" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2" /><path d="M16 4h2a2 2 0 0 1 2 2v2" /><path d="M20 16v2a2 2 0 0 1-2 2h-2" /><path d="M8 20H6a2 2 0 0 1-2-2v-2" /></svg>
              <span className="hand" style={{ fontSize: 26 }}>hold it flat, in good light</span>
            </>
          )}
        </div>
        <div className="chips">
          <button type="button" className="chip on" onClick={takePhoto}>Take a photo</button>
          <button type="button" className="chip" onClick={() => fileRef.current?.click()}>Upload a file</button>
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr" onChange={(e) => addFiles(e.target.files)} aria-label="Take a photo" />
        <input ref={fileRef} type="file" accept={ACCEPT} multiple className="sr" onChange={(e) => addFiles(e.target.files)} aria-label="Upload a file" />
      </section>

      <section className="stack g20">
        <h2 className="serif" style={{ margin: 0, fontSize: 28 }}>A few <em className="o">quick</em> questions</h2>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>What is it?</legend>
          <div className="chips">
            {KINDS.map(([k, l]) => (
              <label key={k} className="chip"><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />{l}</label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label htmlFor="state">Where do you live?</label>
          <select id="state" className="input" value={state} onChange={(e) => setState(e.target.value)}>
            <option value="">Choose your state</option>
            {US_STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        {(kind === "medical" || kind === "insurance" || kind === "other") && (
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>Do you have health insurance?</legend>
            <div className="chips">
              {[["yes", "Yes"], ["no", "No"], ["unsure", "Not sure"]].map(([v, l]) => (
                <label key={v} className="chip"><input type="radio" name="insured" value={v} checked={insured === v} onChange={() => setInsured(v)} />{l}</label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="field">
          <label htmlFor="received">When did it arrive?</label>
          <input id="received" type="date" className="input" value={received} max={todayISO()} onChange={(e) => setReceived(e.target.value)} required />
          <span className="hand muted" style={{ fontSize: 20 }}>the date on the envelope or email is fine</span>
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>Have you paid any of it?</legend>
          <div className="chips">
            {[["no", "Not yet"], ["some", "Some"], ["all", "All of it"], ["na", "Doesn't apply"]].map(([v, l]) => (
              <label key={v} className="chip"><input type="radio" name="paid" value={v} checked={paid === v} onChange={() => setPaid(v)} />{l}</label>
            ))}
          </div>
        </fieldset>
      </section>

      {error && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
      <CtaButton block>Show me what's wrong</CtaButton>
      <p className="muted small center" style={{ margin: 0 }}>Your files stay private to your account.</p>
    </form>
  );
}
