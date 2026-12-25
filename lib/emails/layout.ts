// Shared Take it Back email design system ("Vermilion Fight Poster" v3 — zero cream, crisp #FFFFFF white + #BF4F28 vermilion orange).
// Table layout + inline styles so it holds up in Gmail, Outlook, and Apple Mail.
export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.takeitback.app").replace(/\/$/, "");
export const ASSET_BASE = `${SITE}/email-assets`;

export type EmailHero = "welcome" | "deadline" | "code";

const HERO: Record<EmailHero, { file: string; alt: string }> = {
  welcome: {
    file: "tib-v3-welcome-hero.png",
    alt: "A paper-cut hero tearing a giant bill in two on top of a pile of papers, with flowing orange ribbons",
  },
  deadline: {
    file: "tib-v3-deadline-hero.png",
    alt: "Paper-cut hourglass and calendar deadline artwork with flowing vermilion ribbons",
  },
  code: {
    file: "tib-v3-code-hero.png",
    alt: "Paper-cut brass key and shield artwork with flowing vermilion ribbons",
  },
};

const C = {
  white: "#FFFFFF",
  ink: "#1A1A1A",
  muted: "#5E5E5E",
  orange: "#BF4F28",
  orangeInk: "#A8441F",
  orangeSoft: "#FDEEE7",
};
const SERIF = "'Fraunces', Georgia, 'Times New Roman', serif";
const SANS = "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const p = (html: string) => `<p style="margin:0 0 18px;font-family:${SANS};font-size:16px;line-height:1.65;color:${C.white};">${html}</p>`;
export const small = (html: string) => `<p style="margin:0 0 14px;font-family:${SANS};font-size:14px;line-height:1.6;color:${C.orangeSoft};">${html.replace(/color:#5E5E5E/gi, "color:#FFFFFF;font-weight:600;text-decoration:underline")}</p>`;

export function button(label: string, href: string) {
  const safeLabel = esc(label);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 26px;">
<tr><td align="center" bgcolor="#FFFFFF" style="border-radius:999px;background-color:#FFFFFF;">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:54px;v-text-anchor:middle;width:270px;" arcsize="50%" stroke="f" fillcolor="#FFFFFF"><w:anchorlock/><center style="color:#A8441F;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${safeLabel} &nbsp;&rarr;</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${href}" style="display:inline-block;background-color:#FFFFFF;color:${C.orangeInk};font-family:${SANS};font-size:16px;font-weight:700;line-height:1;text-decoration:none;padding:19px 32px;border-radius:999px;mso-padding-alt:0;">${safeLabel} &nbsp;&rarr;</a><!--<![endif]-->
</td></tr></table>`;
}

/** Open key-value rows directly on the vermilion poster band (no boxy cream cards). */
export function panel(rows: [string, string][], _tone: "orange" | "cream" = "orange") {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 24px;border-top:1px solid rgba(255,255,255,0.28);border-bottom:1px solid rgba(255,255,255,0.28);">
${rows
  .map(
    ([k, v], i) => `<tr>
<td style="padding:12px 12px 12px 0;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.orangeSoft};vertical-align:top;${i ? "border-top:1px solid rgba(255,255,255,0.2);" : ""}">${esc(k)}</td>
<td style="padding:12px 0;font-family:${SANS};font-size:15px;font-weight:700;line-height:1.5;color:${C.white};text-align:right;vertical-align:top;${i ? "border-top:1px solid rgba(255,255,255,0.2);" : ""}">${v}</td></tr>`
  )
  .join("")}
</table>`;
}

/** Flowy poster steps with oversized italic Fraunces numerals on the vermilion band. */
export function list(items: [string, string][]) {
  return items
    .map(
      ([t, b], i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">
<tr>
<td class="step-num" width="74" valign="top" style="width:74px;font-family:${SERIF};font-size:48px;font-style:italic;font-weight:600;line-height:0.9;color:${C.orangeSoft};">${String(i + 1).padStart(2, "0")}</td>
<td valign="top" style="padding-top:2px;">
<div style="font-family:${SERIF};font-size:21px;font-weight:600;line-height:1.25;color:${C.white};margin-bottom:5px;">${t}</div>
${b ? `<div style="font-family:${SANS};font-size:15px;line-height:1.6;color:${C.orangeSoft};">${b}</div>` : ""}
</td></tr></table>`
    )
    .join("");
}

/** Oversized verification code block for auth emails. */
export function codeBlock(code: string, label = "Your verification code") {
  return `<div style="text-align:center;margin:8px 0 26px;">
<div style="font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${C.orangeSoft};margin-bottom:10px;">${esc(label)}</div>
<div class="code-num" style="font-family:${SERIF};font-size:68px;font-weight:700;line-height:1;letter-spacing:10px;color:${C.white};">${code}</div>
</div>`;
}

export function emailLayout({
  preheader,
  title,
  accent,
  eyebrow,
  subhead,
  hero = "welcome",
  body,
  footerNote,
}: {
  preheader: string;
  title: string;
  accent?: string;
  eyebrow?: string;
  subhead?: string;
  hero?: EmailHero;
  body: string;
  footerNote?: string;
}) {
  const safeTitle = esc(title);
  const heading = accent
    ? safeTitle.replace(esc(accent), `<span style="font-style:italic;color:${C.orange};">${esc(accent)}</span>`)
    : safeTitle;
  const art = HERO[hero];
  const topEyebrow = esc(eyebrow || (hero === "deadline" ? "Deadline watch" : hero === "code" ? "Security check" : "Take it back"));
  const topSub = esc(subhead || preheader);

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${safeTitle}</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,700;1,9..144,600&family=Outfit:wght@400;500;600;700&display=swap');
    html, body { margin:0 !important; padding:0 !important; width:100% !important; background-color:#FFFFFF; }
    table, td { border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }
    img { -ms-interpolation-mode:bicubic; border:0; height:auto; line-height:100%; outline:none; text-decoration:none; display:block; }
    a { text-decoration:none; }
    @media only screen and (max-width: 620px) {
      .wrap { width:100% !important; }
      .px { padding-left:24px !important; padding-right:24px !important; }
      .h1 { font-size:40px !important; line-height:1.04 !important; }
      .step-num { font-size:40px !important; width:60px !important; }
      .code-num { font-size:48px !important; letter-spacing:8px !important; }
      .eyebrow-r { font-size:11px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#FFFFFF;-webkit-font-smoothing:antialiased;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background-color:#FFFFFF;">
    <tr>
      <td align="center" style="padding:0;">
        <table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#FFFFFF;">
          <tr>
            <td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:30px 44px 6px 44px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="middle"><a href="${SITE}" style="text-decoration:none;"><span style="font-family:${SANS};font-size:22px;font-weight:700;letter-spacing:-0.02em;color:${C.ink};">take it back</span><span style="font-family:${SERIF};font-size:24px;font-style:italic;font-weight:600;color:${C.orange};padding-left:4px;">/</span></a></td>
                  <td class="eyebrow-r" align="right" valign="middle" style="font-family:${SANS};font-size:12px;font-weight:600;letter-spacing:1.8px;text-transform:uppercase;color:${C.orange};">${topEyebrow}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:24px 44px 12px 44px;">
              <h1 class="h1" style="margin:0 0 14px 0;font-family:${SERIF};font-size:52px;font-weight:600;line-height:1.02;letter-spacing:-0.03em;color:${C.ink};">${heading}</h1>
              <p style="margin:0;font-family:${SANS};font-size:17px;line-height:1.55;color:${C.muted};">${topSub}</p>
            </td>
          </tr>
          <tr>
            <td bgcolor="${C.orange}" style="background-color:${C.orange};padding:0;line-height:0;font-size:0;">
              <img src="${ASSET_BASE}/${art.file}" alt="${art.alt}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;background-color:${C.orange};" />
            </td>
          </tr>
          <tr>
            <td class="px" bgcolor="${C.orange}" style="background-color:${C.orange};padding:22px 44px 40px 44px;">
              ${body}
            </td>
          </tr>
          <tr>
            <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:0;line-height:0;font-size:0;">
              <img src="${ASSET_BASE}/tib-v3-wave-footer.png" alt="" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;background-color:#FFFFFF;" />
            </td>
          </tr>
          <tr>
            <td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:10px 44px 40px 44px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="padding-bottom:8px;"><span style="font-family:${SANS};font-size:18px;font-weight:700;letter-spacing:-0.02em;color:${C.ink};">take it back</span><span style="font-family:${SERIF};font-size:20px;font-style:italic;font-weight:600;color:${C.orange};padding-left:4px;">/</span></td>
                </tr>
                ${footerNote ? `<tr><td style="font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted};padding-bottom:8px;">${footerNote}</td></tr>` : ""}
                <tr>
                  <td style="font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted};padding-bottom:10px;">Take it back is not a law firm and does not give legal advice. We provide information and self-help tools. Questions? Reply directly or write to <a href="mailto:hello@takeitback.app" style="color:${C.orangeInk};font-weight:600;text-decoration:none;">hello@takeitback.app</a>.</td>
                </tr>
                <tr>
                  <td style="font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted};">
                    <a href="${SITE}/app/you" style="color:${C.orangeInk};font-weight:600;text-decoration:none;">Email settings</a>
                    &nbsp;&middot;&nbsp;
                    <a href="${SITE}/privacy" style="color:${C.muted};text-decoration:none;">Privacy</a>
                    &nbsp;&middot;&nbsp;
                    <a href="${SITE}/terms" style="color:${C.muted};text-decoration:none;">Terms</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
