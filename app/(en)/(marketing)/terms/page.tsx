import type { Metadata } from "next";
import { pageMeta, JsonLd, breadcrumbs, ORG, SITE_NAME, SITE_URL } from "@/lib/seo";


export const metadata: Metadata = pageMeta({ title: "Terms", description: "The short version of Take it back's terms: information and self-help tools, not legal advice; plans, billing and fair use.", path: "/terms" });

export default function Terms() {
  return (
    <>
      <JsonLd data={[
        ORG,
        { "@type": "WebPage", "@id": `${SITE_URL}/terms#page`, url: `${SITE_URL}/terms`, name: "Terms", description: "The short version of Take it back's terms: information and self-help tools, not legal advice; plans, billing and fair use.", inLanguage: "en-US", isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL }, publisher: { "@id": `${SITE_URL}/#org` } },
        breadcrumbs([["Home", "/"], ["Terms", "/terms"]]),
      ]} />
      <main id="main" className="stack g16" style={{ maxWidth: 720, margin: "0 auto", padding: "72px 24px 96px", fontSize: 16, lineHeight: 1.65 }}>
        <span className="eyebrow">Terms</span>
        <h1 className="h-l">The <em className="o">short</em> version</h1>
        <p className="muted">Effective December 27, 2026. Take it back is operated by Squared Away Labs LLC, based in Wilkes-Barre, Pennsylvania. These terms are the agreement between you and Squared Away Labs LLC for using Take it back. By creating an account or using the app, you agree to these terms and to our <a href="/privacy">privacy policy</a>.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Who can use it</h2>
        <p>You must be 18 or older to create an account. Take it back is built for adults handling their own bills, insurance, housing and debts. If we learn an account belongs to someone under 18, we will close it and delete its data.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Not a law firm</h2>
        <p>Take it back gives general information and self-help tools. It is not a law firm, doesn't give legal advice, and using it doesn't create a lawyer-client relationship. You review and send every letter yourself.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Check the dates</h2>
        <p>We suggest deadlines based on common rules, but the exact date on your own letter, plan or lease is the one that counts. Always check it.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>When you need a person</h2>
        <p>If you have a court date, a lawsuit, an eviction filing or urgent medical care at stake, contact legal aid or a licensed attorney right away.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Plans and billing</h2>
        <p>The free plan includes 1 scan a month with a summary and general next steps. A case pass costs $24.99 once and unlocks Premium features for one case for 60 days; it does not renew. Premium costs $14.99 a month or $59 a year, and the yearly plan starts with a 7-day free trial for new subscribers. Premium renews automatically until you cancel, which you can do anytime from your account. Cancelling stops future charges; you keep Premium until the end of the period you paid for. In our iPhone app, prices are shown in your App Store currency and charged to your Apple ID, and the yearly plan is $59.99. Payments on our website are handled by Stripe. We never take a cut of what you save.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Fair use</h2>
        <p>Use the app for your own matters and be honest in what you send. Don't upload other people's documents without their permission.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Your account and your documents</h2>
        <p>Keep your password private. You are responsible for activity under your login. Your documents, letters and notes stay yours. You give us permission to store and process them only to run the service for you, as described in our <a href="/privacy">privacy policy</a>.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Ending your account</h2>
        <p>You can stop using Take it back and delete your account at any time from the You page in the app. We may suspend or close an account that breaks these terms or puts other people at risk. Where it is reasonable, we will tell you first.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>No guarantees</h2>
        <p>Take it back is provided as is and as available. To the extent the law allows, we make no warranties of any kind, express or implied. Deadlines, letters and next steps are suggestions to help you, and you decide what to send and when.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Limits on liability</h2>
        <p>To the extent the law allows, Squared Away Labs LLC is not liable for indirect, incidental, special or consequential damages, or for lost money, savings or data, arising from your use of Take it back. Our total liability for any claim is limited to the greater of what you paid us in the 12 months before the claim, or US $50. Some places do not allow certain of these limits, so they may not all apply to you.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Governing law</h2>
        <p>These terms are governed by the laws of the Commonwealth of Pennsylvania, USA, without regard to its conflict of law rules. Any dispute will be handled in the state or federal courts located in Pennsylvania, unless the law where you live gives you the right to bring it elsewhere.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Changes to these terms</h2>
        <p>We may update these terms from time to time. If a change is meaningful, we will update the date at the top and let you know in the app or by email before it takes effect. If you keep using Take it back after that, you accept the new terms.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Contact</h2>
        <p>Questions about these terms? Email <a href="mailto:hello@takeitback.app">hello@takeitback.app</a>. Squared Away Labs LLC, Wilkes-Barre, Pennsylvania.</p>
      </main>
    </>
  );
}
