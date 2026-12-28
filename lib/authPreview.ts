/** Fill Supabase Auth template placeholders for preview and test sends. */
export function fillAuthTemplate(html: string, link = "https://app.takeitback.app/auth/callback") {
  return html
    .replaceAll("{{ .ConfirmationURL }}", link)
    .replaceAll("{{ .Token }}", "482913")
    .replaceAll("{{ .Email }}", "maria@example.com")
    .replaceAll("{{ .NewEmail }}", "maria.lopez@example.com");
}
