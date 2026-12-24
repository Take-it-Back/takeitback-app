import localFont from "next/font/local";

// Fonts are self-hosted from the latin files Google Fonts serves, so builds never download from
// Google Fonts. Google now sometimes returns font URLs without a file extension
// (fonts.gstatic.com/l/font?kit=...), which makes the next/font/google loader crash with
// "Cannot read properties of null (reading '1')" and fail the build.
import PwaRegister from "@/components/PwaRegister";
import NativeBridge from "@/components/NativeBridge";
import UpdateGate from "@/components/UpdateGate";
import FirstTouch from "@/components/FirstTouch";
import { SpeedInsights } from "@vercel/speed-insights/next";

const fraunces = localFont({
  src: [
    { path: "../fonts/fraunces-latin.woff2", style: "normal", weight: "100 900" },
    { path: "../fonts/fraunces-italic-latin.woff2", style: "italic", weight: "100 900" },
  ],
  display: "swap",
  variable: "--font-serif",
  adjustFontFallback: "Times New Roman",
});
const outfit = localFont({ src: "../fonts/outfit-latin.woff2", weight: "400 700", display: "swap", variable: "--font-sans", adjustFontFallback: "Arial" });
const caveat = localFont({ src: "../fonts/caveat-latin.woff2", weight: "500 600", display: "swap", variable: "--font-hand", preload: false, adjustFontFallback: "Arial" });

/** Shared html/body shell. Each root layout sets lang so Spanish pages can be statically generated. */
export default function RootDocument({ lang, children }: { lang: "en" | "es"; children: React.ReactNode }) {
  return (
    <html lang={lang} className={`${fraunces.variable} ${outfit.variable} ${caveat.variable}`}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
        <PwaRegister />
        <NativeBridge />
        <UpdateGate />
        <FirstTouch />
        <SpeedInsights />
      </body>
    </html>
  );
}
