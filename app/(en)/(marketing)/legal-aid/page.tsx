import Link from "next/link";
import type { Metadata } from "next";
import { pageMeta, JsonLd, breadcrumbs } from "@/lib/seo";
import { PageHead } from "@/components/Faq";
import { CtaBand } from "@/components/site";
import LegalAidZipForm from "@/components/LegalAidZipForm";
import { AID_STATES, stateSlug } from "@/lib/legalAid";

export const metadata: Metadata = pageMeta({
  title: "Free legal aid near you, by state",
  description: "Find free civil legal aid, tenant help and lawyer referral services in every state. Enter your ZIP code for medical bill, eviction, debt collection and insurance help.",
  path: "/legal-aid",
});

// Static on purpose: the ZIP lookup (?zip=) runs in the browser (LegalAidZipForm),
// so this page is prerendered and served from the CDN like the other marketing pages.
export default function LegalAidIndex() {
  return (
    <main id="main">
      <JsonLd data={breadcrumbs([["Home", "/"], ["Legal aid", "/legal-aid"]])} />
      <PageHead eyebrow="Legal aid" title="Free legal help," italic="near you" after="." lede="Legal aid offices help people who can't afford a lawyer with evictions, debt lawsuits, medical bills and insurance denials. Here's who to call in your state." />
      <section className="wrap" style={{ maxWidth: 820, margin: "0 auto", padding: "0 24px 48px" }}>
        <LegalAidZipForm />
        <p className="muted" style={{ margin: "28px 0 0", fontSize: 16 }}>New to this? Read <Link href="/guides/how-to-find-free-legal-advice">how to find free legal advice in your state</Link>.</p>
        <h2 className="serif" style={{ fontSize: 30, margin: "40px 0 12px", fontWeight: 400 }}>Or pick your state</h2>
        <ul className="state-grid" style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: "6px 16px" }}>
          {AID_STATES.map((s) => <li key={s}><Link href={`/legal-aid/${stateSlug(s)}`} style={{ display: "block", padding: "8px 0", fontSize: 16 }}>{s}</Link></li>)}
        </ul>
      </section>
      <CtaBand title="Not in court yet?" italic="Fight it in writing." sub="Scan the bill or letter. We'll find the problems and write what to send." />
    </main>
  );
}
