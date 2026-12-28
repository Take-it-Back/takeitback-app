import type { ProblemSlug } from "./marketing";
import type { GuideCategory, GuideKind, IconKey } from "./guideMeta";
import { categoryBySlug } from "./guideMeta";
import { EXTRA_GUIDES } from "./guideSets/first-batch";
import { MEDICAL_GUIDES } from "./guideSets/medical";
import { RENTERS_GUIDES } from "./guideSets/renters";
import { DEBT_GUIDES } from "./guideSets/debt";
import { CREDIT_STUDENT_GUIDES } from "./guideSets/credit-student";
import { BANKING_INSURANCE_GUIDES } from "./guideSets/banking-insurance";
import { AUTO_HOME_GUIDES } from "./guideSets/auto-home";
import { SHOPPING_UTILITIES_GUIDES } from "./guideSets/shopping-utilities";
import { TRAVEL_WORK_GUIDES } from "./guideSets/travel-work";

// Plain-English guides for search. General information, not legal advice.
export type GuideBlock = { h: string; p?: string[]; list?: string[]; steps?: [string, string][] };
export type Guide = {
  slug: string;
  title: string;
  description: string;
  kicker: string;
  updated: string;
  category: GuideCategory;
  icon: IconKey;
  kind: GuideKind;
  /** The fight page this guide belongs to, when there is one. */
  problem?: ProblemSlug;
  intro: string;
  blocks: GuideBlock[];
  faqs: [string, string][];
  cta: string;
  depositTable?: boolean;
  table?: "debt" | "smallclaims";
};

const BASE_GUIDES: Guide[] = [
  {
    slug: "how-to-dispute-a-medical-bill",
    category: "medical-bills",
    icon: "receipt",
    kind: "how-to",
    title: "How to dispute a medical bill, step by step",
    description: "Medical bills often contain errors. Here's how to get an itemized bill, spot double charges and surprise fees, ask for financial help and dispute the bill in writing.",
    kicker: "Medical bills",
    updated: "2026-10-11",
    problem: "medical-bills",
    intro: "A confusing medical bill isn't the final word. Hospitals and doctors make billing mistakes, and you have the right to see every charge and ask for corrections before you pay.",
    blocks: [
      {
        h: "Step by step",
        steps: [
          ["Don't pay yet", "Paying first makes refunds harder. Call the billing office, say you're reviewing the bill, and ask them to hold it from collections."],
          ["Ask for an itemized bill", "Request every charge with its date, billing code (CPT or HCPCS) and what was billed to insurance. A summary bill hides mistakes."],
          ["Compare it to your insurance statement", "Your explanation of benefits (EOB) shows what your plan paid and what you owe. The bill should match it."],
          ["Look for common errors", "Duplicate charges, services you didn't get, the wrong number of days, and out-of-network charges at an in-network hospital."],
          ["Ask about financial assistance", "Nonprofit hospitals must have a written financial assistance (charity care) policy. Ask for the application, even if you think you earn too much."],
          ["Dispute in writing", "Send a short letter listing each error and the fix you want, and keep a copy. Written disputes create a record calls don't."],
        ],
      },
      {
        h: "Surprise bills from out-of-network doctors",
        p: ["Under the federal No Surprises Act, you generally can't be billed more than your in-network share for emergency care, or for out-of-network doctors at an in-network hospital you didn't choose. If you get one of these bills, say so in your dispute and contact the No Surprises Help Desk at 1-800-985-3059."],
      },
      {
        h: "Medical debt and your credit report",
        p: ["The three national credit bureaus don't report paid medical collections or medical collections under $500, and unpaid medical debt isn't added until it's a year old. That gives you time to dispute without it hurting your credit."],
      },
    ],
    faqs: [
      ["Should I pay a medical bill I'm disputing?", "Usually not until the dispute is resolved. Ask the billing office in writing to hold the account from collections while they review it."],
      ["How long do I have to dispute a medical bill?", "There's often no single legal deadline, but act within 30 days so it doesn't go to collections. If you were uninsured and got a good faith estimate, you can dispute a bill that's $400 or more above it within 120 days."],
      ["Can I negotiate a medical bill?", "Yes. Many providers offer self-pay or prompt-pay discounts and interest-free payment plans. Ask, and get any agreement in writing before you pay."],
    ],
    cta: "Scan your bill and we'll point out what looks wrong.",
  },
  {
    slug: "how-to-appeal-a-health-insurance-denial",
    category: "health-insurance",
    icon: "shield",
    kind: "how-to",
    title: "How to appeal a health insurance denial",
    description: "A denied claim isn't final. Learn the appeal deadlines, what to include, how long insurers have to decide, and when you can ask for an outside review.",
    kicker: "Insurance denials",
    updated: "2026-10-11",
    problem: "insurance-denials",
    intro: "Insurers deny claims every day for reasons that don't hold up. Most people never appeal, but you have the right to, and an outside reviewer can overrule your plan.",
    blocks: [
      {
        h: "Step by step",
        steps: [
          ["Read the denial letter", "Find the exact reason, the claim number and the appeal deadline. Most plans give you 180 days from the denial to file an internal appeal."],
          ["Ask for your claim file", "You can request, free of charge, the documents and criteria the plan used. It shows you what to answer."],
          ["Get your doctor's support", "A letter or notes from your doctor explaining why the care is medically necessary is often the strongest part of an appeal."],
          ["Write the appeal", "Name the service, date and claim number, answer the reason for the denial point by point, and ask for a reviewer in the same specialty."],
          ["Track their deadline", "Plans generally must decide within 30 days for care you haven't had yet and 60 days for care you've already had, or 72 hours if it's urgent."],
          ["Ask for an external review", "If the final internal appeal is denied, you can usually request an independent external review, generally within 4 months. The plan must follow the reviewer's decision."],
        ],
      },
      {
        h: "Who to complain to",
        p: ["For most individual and small-employer plans, contact your state insurance department. Large employer plans that pay claims themselves are overseen by the U.S. Department of Labor (EBSA). For surprise out-of-network bills, contact the No Surprises Help Desk at 1-800-985-3059."],
      },
    ],
    faqs: [
      ["How long do I have to appeal a denied claim?", "Usually 180 days from the denial notice for an internal appeal under ACA rules, though check your letter. External review requests are generally due within 4 months of the final internal denial."],
      ["Do insurance appeals work?", "Often, especially with your doctor's notes. Many denials are for missing paperwork or coding, which an appeal can fix."],
      ["What if it's urgent?", "Ask for an expedited (urgent) appeal. Plans generally must decide within 72 hours, and you can request an expedited external review at the same time."],
    ],
    cta: "Scan your denial and we'll write the appeal.",
  },
  {
    slug: "how-to-get-your-security-deposit-back",
    category: "renters",
    icon: "key",
    kind: "how-to",
    title: "How to get your security deposit back",
    description: "Your landlord has a deadline to return your deposit or explain deductions. Here's how to document move-out, send a demand letter and take it to small claims if needed.",
    kicker: "Landlords",
    updated: "2026-10-11",
    problem: "landlords",
    intro: "Every state limits how long a landlord can hold your deposit and what they can deduct for. Normal wear and tear usually isn't a valid deduction.",
    blocks: [
      {
        h: "Step by step",
        steps: [
          ["Document move-out", "Take dated photos and video of every room, and keep your move-in checklist if you have one."],
          ["Give a forwarding address in writing", "In many states the landlord's clock depends on it. Email or mail it and keep a copy."],
          ["Know your state's deadline", "Most states give landlords 14 to 60 days. See the table by state below."],
          ["Send a demand letter", "If the deadline passes or deductions look unfair, send a dated letter asking for the amount owed within 14 days."],
          ["Go to small claims court", "Small claims is built for people without lawyers. Some states let you recover extra if a deposit was kept in bad faith."],
        ],
      },
      {
        h: "What landlords usually can't deduct",
        list: ["Normal wear and tear: faded paint, light carpet wear, small nail holes", "Cleaning beyond returning the unit to its move-in condition", "Repairs for damage that was there when you moved in", "Charges without an itemized list, in states that require one"],
      },
    ],
    faqs: [
      ["How long does a landlord have to return a security deposit?", "It depends on the state, usually 14 to 60 days after move-out. See our state-by-state table."],
      ["What if my landlord never returned my deposit?", "Send a written demand with a deadline. If they don't pay, you can file in small claims court, and some states award extra damages for bad-faith withholding."],
    ],
    cta: "Tell us about your deposit and we'll write the demand letter.",
  },
  {
    slug: "security-deposit-return-deadlines-by-state",
    category: "renters",
    icon: "calendar",
    kind: "explainer",
    title: "Security deposit return deadlines by state",
    description: "How long landlords have to return a security deposit in all 50 states and DC, in one table, with what to do if they're late.",
    kicker: "Landlords",
    updated: "2026-10-11",
    problem: "landlords",
    intro: "Here's how long landlords generally have to return a security deposit, or explain deductions, after you move out. The clock often starts at move-out or when you give a forwarding address.",
    blocks: [
      {
        h: "If your landlord misses the deadline",
        p: ["Send a written demand letter that names the deadline and asks for the full deposit within 14 days. If they still don't pay, small claims court is the next step. Laws change and exceptions apply, so check your state's statute or ask a local tenant group if a lot of money is at stake."],
      },
    ],
    faqs: [
      ["Which state has the shortest deposit deadline?", "Several states give landlords about two weeks, including New York, Hawaii, Nebraska and Vermont, while Alabama and Arkansas allow 60 days."],
    ],
    cta: "Deposit late? We'll write the demand letter for your state.",
    depositTable: true,
  },
  {
    slug: "statute-of-limitations-on-debt-by-state",
    category: "debt",
    icon: "clock",
    kind: "explainer",
    title: "Statute of limitations on debt by state",
    description: "How long a debt collector has to sue you in all 50 states and DC, whether a payment restarts the clock, and what to do if a debt is too old.",
    kicker: "Debt collectors",
    updated: "2026-10-11",
    problem: "debt-collectors",
    intro: "Every state limits how long a creditor or collector has to sue over a debt, usually 3 to 6 years and sometimes longer. After that, the debt is \"time-barred\": they generally can't win a lawsuit, though in many states they can still ask you to pay.",
    blocks: [
      {
        h: "The trap: restarting the clock",
        p: [
          "In many states, a payment, even a small one, or a written promise to pay can restart the time limit. That can turn a debt they could no longer sue on into one they can. Collectors sometimes ask for a small \"good faith\" payment for this reason.",
          "Before you pay, agree to a plan or sign anything about an old debt, find the date of your last payment and check it against your state below.",
        ],
      },
      {
        h: "If the debt is too old",
        list: [
          "Don't pay or promise to pay until you've checked the dates.",
          "Send a letter saying the debt appears to be past the time limit, that you don't acknowledge it, and asking them to stop. Federal rules bar collectors from suing, or threatening to sue, on a time-barred debt.",
          "If they sue anyway, respond to the court papers by the deadline and raise the time limit as a defense. It usually isn't applied unless you raise it.",
          "Old debts generally drop off credit reports 7 years after the first missed payment, whatever the state's time limit.",
        ],
      },
    ],
    faqs: [
      ["When does the clock start?", "Usually from the date of your last payment or the date you first missed a payment, depending on the state and the type of debt."],
      ["Does a time-barred debt disappear?", "Usually not. In most states the debt still exists and a collector can ask you to pay, but they can't win a lawsuit. A few states go further and stop collection altogether."],
      ["Can a collector sue me on an old debt?", "Under federal rules, debt collectors may not sue or threaten to sue on a time-barred debt. If you're sued, respond and raise the time limit, or contact legal aid."],
    ],
    cta: "Is your debt too old? Scan the letter and we'll check your state's time limit.",
    table: "debt",
  },
  {
    slug: "small-claims-court-limits-by-state",
    category: "courts-complaints",
    icon: "gavel",
    kind: "explainer",
    title: "Small claims court limits by state",
    description: "The most you can sue for in small claims court in all 50 states and DC, the court's name, filing fees and whether lawyers are allowed.",
    kicker: "Small claims",
    updated: "2026-10-11",
    problem: "landlords",
    intro: "Small claims court is built for people without lawyers: simple forms, low fees and a hearing in weeks, not years. Each state caps how much you can ask for. Here are the limits for 2026.",
    blocks: [
      {
        h: "Before you file",
        steps: [
          ["Send a demand letter first", "Many judges want to see you tried to settle. A clear letter with a deadline often gets you paid without court."],
          ["Gather your evidence", "Letters, receipts, photos, your lease or bill, and a dated timeline."],
          ["File in the right place", "Usually where the other side is or where it happened. Ask the clerk about a fee waiver if money is tight."],
          ["Serve them and show up", "The court explains how to serve the papers. Bring three copies of everything to the hearing."],
        ],
      },
    ],
    faqs: [
      ["What if I'm owed more than the limit?", "You can usually still file in small claims if you give up the amount over the limit, or file in a higher court where the rules are more formal."],
      ["Can I sue a landlord for double my deposit?", "In many states, yes. If a landlord wrongly keeps a deposit, state law often lets you claim a penalty on top, and you can include it in a small claims case."],
    ],
    cta: "Getting ready for small claims? We'll write your statement and build your evidence packet.",
    table: "smallclaims",
  },
  {
    slug: "debt-validation-letter",
    category: "debt",
    icon: "envelope",
    kind: "letter",
    title: "Debt validation: how to make a debt collector prove it",
    description: "A debt collector has to prove you owe the debt. Learn your 30-day window, what a validation request does, and what not to say to a collector.",
    kicker: "Debt collectors",
    updated: "2026-10-11",
    problem: "debt-collectors",
    intro: "Debts are bought and sold, and records get lost. Federal law gives you the right to make a collector show what they're collecting and why, before you pay anything.",
    blocks: [
      {
        h: "Step by step",
        steps: [
          ["Find the validation notice", "Collectors must send a notice with the amount, the creditor and your rights. It's usually in the first letter, or within 5 days of first contact."],
          ["Dispute within 30 days", "If you dispute in writing within the 30-day period on that notice, the collector must stop collecting until it sends you verification."],
          ["Ask for specifics", "Ask for the original creditor, an itemization of the amount, and proof they have the right to collect it."],
          ["Check the time limit", "Every state limits how long a debt can be sued on. Collectors can't sue or threaten to sue on debt that's past that limit."],
          ["Keep it in writing", "Send letters by certified mail and log every call. You can also tell a collector in writing to stop contacting you."],
        ],
      },
      {
        h: "What not to do",
        list: ["Don't confirm the debt is yours on the phone", "Don't make a small payment to make calls stop. On an old debt it can restart the time limit in some states", "Don't give bank or card details to a collector you haven't verified", "Don't ignore court papers. If you're sued, respond by the deadline and get legal help"],
      },
      {
        h: "Where to complain",
        p: ["Report collectors who break the rules to the Consumer Financial Protection Bureau, the FTC and your state attorney general."],
      },
    ],
    faqs: [
      ["What is a debt validation letter?", "A written request asking a collector to prove the debt: who the original creditor is, how much is owed and that they have the right to collect. Sent within the 30-day validation period, it pauses collection until they respond."],
      ["What if they never validate the debt?", "They shouldn't keep collecting until they do. If they continue, you can file a complaint with the CFPB and your state attorney general."],
    ],
    cta: "Got a collection letter? We'll write the validation request.",
  },
  {
    slug: "no-surprises-act-explained",
    category: "medical-bills",
    icon: "shield",
    kind: "rights",
    title: "The No Surprises Act, explained",
    description: "What the No Surprises Act protects you from, which bills it covers, how good faith estimates work if you're uninsured, and how to file a complaint.",
    kicker: "Medical bills",
    updated: "2026-10-11",
    problem: "medical-bills",
    intro: "Since January 1, 2022, the federal No Surprises Act has protected most people from surprise out-of-network bills. Here's what it covers and how to use it.",
    blocks: [
      {
        h: "What it covers",
        list: ["Emergency care, including at an out-of-network emergency room", "Out-of-network doctors at an in-network hospital or surgery center, like anesthesiologists or radiologists, unless you gave advance written consent where allowed", "Air ambulance services (ground ambulances aren't covered)"],
      },
      {
        h: "What you pay",
        p: ["For covered surprise bills, you only owe your normal in-network cost-sharing: your copay, coinsurance or deductible. The provider and your insurer settle the rest between themselves."],
      },
      {
        h: "If you're uninsured or paying yourself",
        p: ["You have the right to a good faith estimate before scheduled care. If the final bill is at least $400 more than the estimate, you can start a dispute within 120 days of the bill."],
      },
      {
        h: "How to complain",
        p: ["Call the No Surprises Help Desk at 1-800-985-3059 or file online with CMS. Include the bill, your insurance statement and any estimate you were given."],
      },
    ],
    faqs: [
      ["Does the No Surprises Act cover ground ambulances?", "No. Air ambulances are covered, but ground ambulance bills are not, though some states have their own protections."],
      ["Can a doctor ask me to waive my No Surprises protections?", "For some non-emergency care, out-of-network providers can ask for written consent in advance. They can't for emergency care, or for services like anesthesia and radiology at an in-network facility."],
    ],
    cta: "Got a surprise bill? Scan it and we'll check it.",
  },
  {
    slug: "how-to-file-a-cfpb-complaint",
    category: "courts-complaints",
    icon: "megaphone",
    kind: "how-to",
    title: "How to file a complaint with the CFPB",
    description: "The Consumer Financial Protection Bureau forwards your complaint to the company and tracks its response. Here's what it covers and how to file a strong complaint.",
    kicker: "Debt collectors",
    updated: "2026-10-11",
    problem: "debt-collectors",
    intro: "The CFPB is a federal agency that takes complaints about debt collectors, credit reports, banks and other financial companies. It's free, and companies generally have to respond.",
    blocks: [
      {
        h: "What you can complain about",
        list: ["Debt collection, including medical debt in collections", "Credit reports (dispute with the credit bureau first)", "Credit cards, bank accounts, loans and mortgages", "Money transfers and prepaid cards"],
      },
      {
        h: "Step by step",
        steps: [
          ["Try the company first", "Send a written dispute and keep a copy. Regulators take complaints more seriously when you've tried to resolve it."],
          ["Gather your documents", "Letters, bills, account statements and a short timeline with dates."],
          ["File online", "Go to consumerfinance.gov/complaint, choose the product, and describe what happened and what you want."],
          ["Watch for the response", "The CFPB sends your complaint to the company. Companies generally respond within 15 days, and you can tell the CFPB if you disagree."],
        ],
      },
    ],
    faqs: [
      ["Does filing a CFPB complaint work?", "Often. Companies generally must respond, and many resolve complaints to avoid regulatory attention. Your complaint also helps the CFPB spot patterns."],
      ["Is it free?", "Yes. Filing a complaint with the CFPB is free."],
    ],
    cta: "We'll write your complaint from your case history.",
  },
];

export const GUIDES: Guide[] = [
  ...BASE_GUIDES, ...EXTRA_GUIDES, ...MEDICAL_GUIDES, ...RENTERS_GUIDES, ...DEBT_GUIDES, ...CREDIT_STUDENT_GUIDES,
  ...BANKING_INSURANCE_GUIDES, ...AUTO_HOME_GUIDES, ...SHOPPING_UTILITIES_GUIDES, ...TRAVEL_WORK_GUIDES,
];

/** Which state-by-state topic (lib/lawPages.ts) each guide links to. */
export const GUIDE_LAW_TOPIC: Record<string, string> = {
  "how-to-dispute-a-medical-bill": "medical-debt",
  "how-to-get-an-itemized-medical-bill": "medical-debt",
  "hospital-financial-assistance-charity-care": "medical-debt",
  "medical-debt-and-your-credit-report": "medical-debt",
  "no-surprises-act-explained": "medical-debt",
  "how-to-appeal-a-health-insurance-denial": "insurance-appeals",
  "internal-vs-external-review-insurance-appeal": "insurance-appeals",
  "common-health-insurance-denial-reasons": "insurance-appeals",
  "how-to-get-your-security-deposit-back": "security-deposit",
  "security-deposit-return-deadlines-by-state": "security-deposit",
  "how-to-demand-repairs-from-your-landlord": "tenant-repairs",
  "eviction-notices-explained": "tenant-repairs",
  "statute-of-limitations-on-debt-by-state": "debt-time-limit",
  "debt-validation-letter": "debt-time-limit",
  "what-debt-collectors-cant-do": "debt-time-limit",
  "small-claims-court-limits-by-state": "small-claims",
  "how-to-write-a-demand-letter": "small-claims",
};

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
export const guidesFor = (problem: ProblemSlug) => GUIDES.filter((g) => (g.problem ?? categoryBySlug(g.category)?.problem) === problem);
export const guidesIn = (category: GuideCategory) => GUIDES.filter((g) => g.category === category);
/** Rough reading time, from the words in the guide. */
export const readMinutes = (g: Guide) => {
  const words = [g.intro, ...g.blocks.flatMap((b) => [...(b.p ?? []), ...(b.list ?? []), ...(b.steps ?? []).flat()]), ...g.faqs.flat()].join(" ").replace(/\[([^\]]+)\]\((\/[^)]+)\)/g, "$1").split(/\s+/).length;
  return Math.max(2, Math.round(words / 220));
};
