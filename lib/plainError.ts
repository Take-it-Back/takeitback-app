/** Pull a readable sentence out of an AI or provider error that may be raw JSON. */
export function plainError(message: string | null | undefined): string {
  const raw = (message || "").trim();
  if (!raw) return "Unknown error";
  const start = raw.indexOf("{");
  if (start >= 0) {
    try {
      const parsed = JSON.parse(raw.slice(start)) as { message?: string; error?: { message?: string } };
      const inner = parsed.error?.message || parsed.message;
      if (inner) return inner;
    } catch {
      // Fall through to the original text.
    }
  }
  return raw;
}
