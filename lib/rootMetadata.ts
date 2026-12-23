import type { Metadata, Viewport } from "next";

export const rootMetadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.takeitback.app"),
  title: { default: "Take it back — fight unfair bills, denials and notices", template: "%s · Take it back" },
  description:
    "Snap a photo of a medical bill, insurance denial, landlord notice or debt letter. Get your rights in plain words, a ready-to-send letter, and every deadline tracked.",
  icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
  applicationName: "Take it back",
  appleWebApp: { capable: true, title: "Take it back", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  openGraph: {
    title: "Take it back",
    description: "Fight back against hospitals, insurers, landlords and debt collectors. They count on you giving up. Take it back.",
    url: "https://www.takeitback.app",
    siteName: "Take it back",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Take it back: fight back against hospitals, insurers, landlords and debt collectors" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Take it back",
    description: "Fight back against hospitals, insurers, landlords and debt collectors.",
    images: ["/og.png"],
  },
};

export const rootViewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, viewportFit: "cover" };

export const spanishRootMetadata: Metadata = {
  ...rootMetadata,
  title: { default: "Take it back: pelea facturas médicas, negaciones del seguro y avisos", template: "%s · Take it back" },
  description:
    "Toma una foto de una factura médica, negación del seguro, aviso del casero o carta de cobro. Conoce tus derechos en palabras simples, recibe una carta lista para enviar y vigila cada fecha límite.",
  openGraph: {
    ...rootMetadata.openGraph,
    locale: "es_US",
    title: "Take it back en español",
    description: "Pelea facturas médicas injustas, negaciones del seguro, caseros abusivos y cobradores de deudas.",
    url: "https://www.takeitback.app/es",
  },
  twitter: {
    ...rootMetadata.twitter,
    title: "Take it back en español",
    description: "Pelea facturas médicas injustas, negaciones del seguro, caseros abusivos y cobradores de deudas.",
  },
};
