"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import data from "@/lib/state-law/legalaid.json";

// Only the ZIP prefix table goes to the browser, not the full legal aid directory.
const ZIP3 = (data as unknown as { zip3: Record<string, string> }).zip3;
const stateSlug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

function stateFromZip(zip?: string | null) {
  const z = (zip || "").replace(/\D/g, "");
  if (z.length < 3) return null;
  return ZIP3[z.slice(0, 3)] || null;
}

/**
 * ZIP lookup for /legal-aid. The lookup runs in the browser so the page itself
 * never reads searchParams and can be statically rendered and cached at the CDN.
 * The plain GET form still works without JavaScript (see the /legal-aid/find route).
 */
export default function LegalAidZipForm() {
  const router = useRouter();
  const [zip, setZip] = useState("");
  const [unmatched, setUnmatched] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("zip");
    if (!q) return;
    setZip(q);
    const st = stateFromZip(q);
    if (st) router.replace(`/legal-aid/${stateSlug(st)}`);
    else setUnmatched(true);
  }, [router]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    const value = new FormData(e.currentTarget).get("zip");
    const z = typeof value === "string" ? value : "";
    if (!z.trim()) return; // let the browser submit an empty lookup as before
    e.preventDefault();
    const st = stateFromZip(z);
    if (st) {
      setUnmatched(false);
      router.push(`/legal-aid/${stateSlug(st)}`);
    } else {
      setUnmatched(true);
      window.history.replaceState(null, "", `/legal-aid?zip=${encodeURIComponent(z.trim())}`);
    }
  }

  return (
    <form method="get" action="/legal-aid/find" onSubmit={onSubmit} className="card row wrap g12" style={{ alignItems: "flex-end", borderRadius: 22 }}>
      <label className="field grow" style={{ minWidth: 200 }}><span style={{ fontSize: 15, fontWeight: 500 }}>Your ZIP code</span><input name="zip" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} className="input" placeholder="e.g. 18701" value={zip} onChange={(e) => setZip(e.target.value)} /></label>
      <button className="btn-plain" style={{ minHeight: 48 }}>Find help</button>
      {unmatched && <p className="small" role="status" style={{ color: "#A8441F", margin: 0, width: "100%" }}>We couldn&apos;t match that ZIP code. Pick your state below.</p>}
    </form>
  );
}
