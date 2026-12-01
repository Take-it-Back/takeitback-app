import * as Sentry from "@sentry/react-native";
import * as Application from "expo-application";

// One release per build (version+build number); source maps are uploaded by the Sentry Expo plugin during EAS builds.
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.EXPO_PUBLIC_SENTRY_DSN),
  environment: process.env.EXPO_PUBLIC_ENV ?? "development",
  release: `app.takeitback@${Application.nativeApplicationVersion}+${Application.nativeBuildVersion}`,
  tracesSampleRate: 0,
  sendDefaultPii: false,
});

export { Sentry };
