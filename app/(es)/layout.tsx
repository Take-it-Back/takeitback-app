import "../globals.css";
import RootDocument from "@/components/RootDocument";
import MarketingChrome from "@/components/MarketingChrome";
import { spanishRootMetadata, rootViewport } from "@/lib/rootMetadata";

export const metadata = spanishRootMetadata;
export const viewport = rootViewport;

export default function SpanishRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <RootDocument lang="es">
      <MarketingChrome>{children}</MarketingChrome>
    </RootDocument>
  );
}
