import { Platform } from "react-native";
import PostHog from "posthog-react-native";
import { APP, analyticsId, type EventName } from "@takeitback/shared";

// Shared PostHog project. Every event carries app and platform; people are identified only by "take-it-back:" + user id.
export const posthog = process.env.EXPO_PUBLIC_POSTHOG_KEY
  ? new PostHog(process.env.EXPO_PUBLIC_POSTHOG_KEY, { host: process.env.EXPO_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com" })
  : null;

posthog?.register({ app: APP, platform: Platform.OS === "android" ? "android" : "ios" });

export const track = (event: EventName, props?: Record<string, string | number | boolean>) => posthog?.capture(event, props);
export const identify = (userId: string) => posthog?.identify(analyticsId(userId));
export const resetAnalytics = () => posthog?.reset();
