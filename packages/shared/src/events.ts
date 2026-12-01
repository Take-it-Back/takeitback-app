/** One event list for web and phone apps, shared across the studio's apps. Add here rather than inventing a name at a call site. */
export const APP = "take-it-back";

export const EVENTS = {
  signedUp: "signed_up",
  signedIn: "signed_in",
  onboardingCompleted: "onboarding_completed",
  activated: "activated",
  keyAction: "key_action",
  paywallViewed: "paywall_viewed",
  trialStarted: "trial_started",
  subscribed: "subscribed",
  subscriptionCanceled: "subscription_canceled",
  inviteSent: "invite_sent",
  feedbackSent: "feedback_sent",
  signedOut: "signed_out",
  accountDeleted: "account_deleted",
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];
export type Platform = "web" | "ios" | "android";

/** PostHog person id: never an email or a name. */
export const analyticsId = (userId: string) => `${APP}:${userId}`;
