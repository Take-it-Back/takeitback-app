import type { Metadata } from "next";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.takeitback.app").replace(/\/$/, "");
export const SITE_NAME = "Take it back";

/** Reciprocal hreflang set used on every English/Spanish pair. */
export const HREFLANG_HOME = { "en-US": "/", "es-US": "/es", "x-default": "/" };
export const HREFLANG_GUIDES = { "en-US": "/guides", "es-US": "/es/guias", "x-default": "/guides" };
export function hreflangGuide(slug: string) {
  return { "en-US": `/guides/${slug}`, "es-US": `/es/guias/${slug}`, "x-default": `/guides/${slug}` };
}

/** Title, description, canonical URL and social previews for a public page. */
export function pageMeta({ title, description, path, absolute = false, locale = "en_US", languages }: { title: string; description: string; path: string; absolute?: boolean; locale?: string; languages?: Record<string, string> }): Metadata {
  const fullTitle = absolute ? title : `${title} · ${SITE_NAME}`;
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path, ...(languages ? { languages } : {}) },
    openGraph: { title: fullTitle, description, url: path, siteName: SITE_NAME, type: "website", locale, images: [{ url: "/og.png", width: 1200, height: 630, alt: "Take it back: fight back against hospitals, insurers, landlords and debt collectors" }] },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: ["/og.png"] },
  };
}

export const ORG = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#org`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/icons/icon-512.png`,
  email: "hello@takeitback.app",
  parentOrganization: { "@type": "Organization", name: "Squared Away Labs", url: "https://www.squaredawaylabs.com" },
};

export function breadcrumbs(items: [string, string][]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE_URL}${path}` })),
  };
}

export function faqPage(items: [string, string][]) {
  return { "@type": "FAQPage", mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
}

export const APP_LD = {
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  url: SITE_URL,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web, iOS, Android",
  description: "Fight unfair medical bills, insurance denials, landlords and debt collectors. Get your rights in plain English, letters written for you, and every deadline tracked.",
  offers: [
    { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
    { "@type": "Offer", name: "Case pass (one case, 60 days)", price: "24.99", priceCurrency: "USD" },
    { "@type": "Offer", name: "Premium monthly", price: "14.99", priceCurrency: "USD" },
    { "@type": "Offer", name: "Premium yearly", price: "59", priceCurrency: "USD" },
  ],
  publisher: { "@id": `${SITE_URL}/#org` },
};

export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  const graph = Array.isArray(data) ? data : [data];
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />;
}
