/** Where Supabase sends people back after an email link or Apple/Google sign-in.
 *  Always the main site address, which is on Supabase's allowed list; the site then hands
 *  /auth/* over to app.takeitback.app (middleware.ts), where the sign-in finishes. */
export const authOrigin = (): string => process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
