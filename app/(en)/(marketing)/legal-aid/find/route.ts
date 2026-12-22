import { NextResponse, type NextRequest } from "next/server";
import { stateFromZip, stateSlug } from "@/lib/legalAid";

export const dynamic = "force-dynamic";

/**
 * No-JavaScript fallback for the /legal-aid ZIP form.
 * A matched ZIP goes to its state page; anything else goes back to /legal-aid
 * (with the ZIP kept in the query so the page can show the "couldn't match" note).
 */
export function GET(request: NextRequest) {
  const zip = request.nextUrl.searchParams.get("zip") ?? "";
  const st = stateFromZip(zip);
  const target = st
    ? `/legal-aid/${stateSlug(st)}`
    : zip.trim()
      ? `/legal-aid?zip=${encodeURIComponent(zip.trim())}`
      : "/legal-aid";
  const res = NextResponse.redirect(new URL(target, request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex");
  return res;
}
