import "server-only";

export type IntegrationStatus = {
  checked: true;
  stripe: boolean;
  resend: boolean;
  cron: boolean;
  billing: boolean;
  anthropic: boolean;
  vapid: boolean;
  lob: boolean;
  telnyx: boolean;
  apple: boolean;
  liveStripe: boolean;
};

export type IntegrationRead =
  | IntegrationStatus
  | { checked: false; error: string };

export function readLocalIntegrations(): IntegrationStatus {
  return {
    checked: true,
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    resend: Boolean(process.env.RESEND_API_KEY),
    cron: Boolean(process.env.CRON_SECRET),
    billing: Boolean(process.env.BILLING_SECRET),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    vapid: Boolean(process.env.VAPID_PRIVATE_KEY),
    lob: Boolean(process.env.LOB_API_KEY),
    telnyx: Boolean(process.env.TELNYX_API_KEY),
    apple: Boolean(process.env.APPLE_APP_ID),
    liveStripe: Boolean(process.env.STRIPE_SECRET_KEY?.startsWith("sk_live")),
  };
}
