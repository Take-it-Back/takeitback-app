import type { Metadata } from "next";
import { pageMeta, JsonLd, breadcrumbs, ORG, SITE_NAME, SITE_URL } from "@/lib/seo";


export const metadata: Metadata = pageMeta({ title: "Privacy", description: "How Take it back keeps your bills, letters and documents private: never sold, never used for ads, and deletable anytime.", path: "/privacy" });

export default function Privacy() {
  return (
    <>
      <JsonLd data={[
        ORG,
        { "@type": "WebPage", "@id": `${SITE_URL}/privacy#page`, url: `${SITE_URL}/privacy`, name: "Privacy", description: "How Take it back keeps your bills, letters and documents private: never sold, never used for ads, and deletable anytime.", inLanguage: "en-US", isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL }, publisher: { "@id": `${SITE_URL}/#org` } },
        breadcrumbs([["Home", "/"], ["Privacy", "/privacy"]]),
      ]} />
      <main id="main" className="stack g16" style={{ maxWidth: 720, margin: "0 auto", padding: "72px 24px 96px", fontSize: 16, lineHeight: 1.65 }}>
        <span className="eyebrow">Privacy</span>
        <h1 className="h-l">Your papers stay <em className="o">yours</em>.</h1>
        <p className="muted">Effective December 27, 2026. Take it back is operated by Squared Away Labs LLC, based in Wilkes-Barre, Pennsylvania. This policy explains what we keep, how we use it, and the choices you have.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>What we keep</h2>
        <p>Your account email, the documents you upload, the letters and notes you write, and your case dates. That's what the app needs to work.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>How we use it</h2>
        <p>Only to run your cases: reading your documents, drafting letters, and reminding you about deadlines. Documents and case details are sent to our AI provider, Anthropic (the maker of the Claude AI models), to be read and to draft letters, under terms that don't allow them to be used for training. We ask for your permission in the app before the first document is sent.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>What we never do</h2>
        <p>We never sell your data, never use it for advertising, and never put trackers of any kind on your case pages.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Health information</h2>
        <p>Bills and insurance letters can include health information. We ask for your consent before your first scan, and our <a href="/health-data-privacy">Consumer Health Data Privacy Policy</a> explains exactly what we collect, why, and who it goes to.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Text messages</h2>
        <p>Texts are off unless you turn them on. When on, we send at most one deadline reminder a day, between 8am and 8pm your time, with no case details in the message. Reply STOP to cancel or HELP for help. We keep a record of when you agreed. Your number is never sold or used for marketing.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Website analytics</h2>
        <p>We use Google Analytics on our public website to count visits and see which pages help people, with Google&apos;s advertising features turned off. It never runs inside the signed-in app, so it never sees your documents, cases or health information. We also turn it off on our public pages about medical bills and health insurance.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Payments</h2>
        <p>Payments on our website are handled by Stripe, and subscriptions bought in our iPhone app are handled by Apple. We never see or store your full card number.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Signing in with Apple or Google</h2>
        <p>If you sign in with Apple or Google, we receive your name and email address from them (or the private relay address Apple gives you), and nothing else. We don&apos;t post anything or read anything from those accounts. If you delete your account after signing in with Apple in our iPhone app, we also tell Apple to remove our access.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Your state privacy rights</h2>
        <p>Wherever you live, you can see, download, correct or delete your information, and we never sell or share it for targeted advertising. Residents of states with privacy laws (including California, Washington, Nevada, Connecticut, Colorado, Virginia, Oregon and Texas) have these rights by law; we give them to everyone. If we turn down a request, you can appeal by replying to our answer.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Children</h2>
        <p>Take it back is for adults 18 and older. We don't knowingly collect information from anyone under 18. If you think a child has made an account, write to privacy@takeitback.app and we will delete it.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>How long we keep your cases and files</h2>
        <p>Active cases stay in your account for as long as your account is open. Once you mark a case closed, we keep that case, its letters, and its uploaded files for 24 months so you have time for follow-ups or disputes. Thirty days before a closed case reaches 24 months, we send you an email so you can download a copy or reopen it. After 24 months, the closed case and its uploaded files are deleted automatically.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>What providers keep after you delete your account</h2>
        <p>When you delete your account, we delete your cases, letters, and uploaded files from Take it back right away. Three outside services help run optional features and keep limited operational logs under their own policies:</p>
        <ul style={{ paddingLeft: 20, margin: "4px 0 0" }}>
          <li><strong>Resend</strong> (account and reminder emails): keeps delivery metadata and logs for up to 30 days for deliverability and abuse prevention. Email content is not used to train AI models.</li>
          <li><strong>Twilio</strong> (optional text reminders): keeps carrier delivery logs and opt-in or STOP records as required by telecom rules, typically 90 days to 13 months. Text reminders never include case names or medical details.</li>
          <li><strong>Anthropic</strong> (AI document reading and letter drafting): processes requests under commercial API terms that prohibit training on your data. Temporary safety and abuse logs are retained for up to 30 days and then deleted.</li>
        </ul>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Your control</h2>
        <p>Download everything or delete your account and all files at any time from the You page in the app. Questions: <a href="mailto:privacy@takeitback.app">privacy@takeitback.app</a>.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Who we are</h2>
        <p>Take it back is made by Squared Away Labs LLC, Wilkes-Barre, Pennsylvania. For privacy questions or requests, email <a href="mailto:privacy@takeitback.app">privacy@takeitback.app</a>. For anything else, email <a href="mailto:hello@takeitback.app">hello@takeitback.app</a>.</p>
        <h2 className="serif" style={{ fontSize: 26, margin: "16px 0 0" }}>Changes to this policy</h2>
        <p>If we change this policy, we will update the date at the top. If a change is meaningful, we will also let you know in the app or by email before it takes effect.</p>
      </main>
    </>
  );
}
