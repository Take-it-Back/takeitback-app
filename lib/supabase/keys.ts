// One place that decides which Supabase key is used.
// Uses the modern publishable / secret Supabase key names only. See docs/supabase-keys.md.

export const supabaseUrl = (): string => process.env.NEXT_PUBLIC_SUPABASE_URL!;

/** Safe in the browser. Row-level security decides what it can see. */
export const publishableKey = (): string => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/** Server only. Skips row-level security. Null when not set. */
export const secretKey = (): string | null => process.env.SUPABASE_SECRET_KEY || null;
