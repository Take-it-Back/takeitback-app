import { Caveat, Fraunces, Outfit } from "next/font/google";
import PwaRegister from "@/components/PwaRegister";
import NativeBridge from "@/components/NativeBridge";
import UpdateGate from "@/components/UpdateGate";
import FirstTouch from "@/components/FirstTouch";
import { SpeedInsights } from "@vercel/speed-insights/next";

const fraunces = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], display: "swap", variable: "--font-serif" });
const outfit = Outfit({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-sans" });
const caveat = Caveat({ subsets: ["latin"], weight: ["500", "600"], display: "swap", variable: "--font-hand", preload: false });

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
