# Take it Back: access

Every service Take it Back uses, who owns it, and the settings each needs (names only, never values).
Last checked 11 Dec 2026.

| Service | Account | Where the settings live | Setting names |
|---|---|---|---|
| GitHub | `Take-it-Back/takeitback-app` | Actions secrets | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_URL`, `BACKUP_PASSPHRASE`, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `GOOGLE_SERVICES_JSON`, `PLAY_SERVICE_ACCOUNT_JSON`, `APPLE_TEAM_ID`, `APPLE_SERVICES_ID`, `APPLE_SIGNIN_KEY_ID`, `APPLE_SIGNIN_P8`, `ASC_ISSUER_ID`, `ASC_KEY_ID`, `ASC_KEY_P8` |
| Vercel | team Take it Back: `app`, `takeitback-site`, `takeitback-admin` | Project settings › Environment Variables | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `BILLING_SECRET`, `CRON_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AI_PRICE_IN`, `AI_PRICE_OUT`, `RESEND_API_KEY`, `EMAIL_FROM`, `SUPPORT_INBOX`, `INBOUND_DOMAIN`, `INBOUND_SECRET`, `LOB_API_KEY`, `TELNYX_API_KEY`, `TELNYX_FAX_CONNECTION_ID`, `TELNYX_FAX_FROM`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `APNS_KEY_ID`, `APNS_PRIVATE_KEY`, `APNS_TEAM_ID`, `APNS_TOPIC`, `APNS_SANDBOX`, `APPLE_APP_ID`, `APPLE_BUNDLE_ID`, `APPLE_TEAM_ID`, `APPLE_SIGNIN_KEY_ID`, `APPLE_SIGNIN_PRIVATE_KEY`, `NEXT_PUBLIC_APPLE_*`, `NEXT_PUBLIC_GOOGLE_*`, `ANDROID_PACKAGE`, `ANDROID_CERT_SHA256`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_SITE_URL`, `MIN_SUPPORTED_APP_VERSION`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` |
| Supabase | project `uzogyqreputvggefnxiy` | Edge function secrets | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `SITE_URL`, `TWILIO_*`, `VAPID_*` |
| Stripe | Take it Back (test mode) | Vercel settings above | |
| App Store / Google Play | direct billing (no RevenueCat) | Vercel and GitHub settings above | |
| Resend | domain takeitback.app (DKIM present) | | |
| Lob, Telnyx, Twilio, Postmark | owner's accounts | Vercel and Supabase settings above | |
| PostHog | shared Squared Away Labs project | | `app = takeitback` |
| Sentry | Squared Away Labs org | | |

## Missing

- `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE` (GitHub secrets): the daily backup cannot run without them.
- Legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are still read as fallbacks; remove once the new keys are confirmed in all three Vercel projects.
