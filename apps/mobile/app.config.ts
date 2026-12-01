import type { ExpoConfig } from "expo/config";

// Same bundle ids and store listings as the Capacitor app, so current users get this as an update.
const config: ExpoConfig = {
  name: "Take it back",
  slug: "take-it-back",
  owner: process.env.EXPO_OWNER || undefined,
  version: "1.1.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "takeitback",
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: "app.takeitback",
    supportsTablet: false,
    associatedDomains: ["applinks:www.takeitback.app", "applinks:app.takeitback.app", "webcredentials:www.takeitback.app"],
    usesAppleSignIn: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSCameraUsageDescription: "Take a photo of a bill or letter so we can read it for you.",
      NSPhotoLibraryUsageDescription: "Pick a photo of a bill or letter so we can read it for you.",
      NSFaceIDUsageDescription: "Lock the app with Face ID so only you can open your cases.",
    },
  },
  android: {
    package: "app.takeitback",
    adaptiveIcon: { backgroundColor: "#FFFFFF", foregroundImage: "./assets/images/android-icon-foreground.png" },
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          { scheme: "https", host: "www.takeitback.app", pathPrefix: "/app" },
          { scheme: "https", host: "app.takeitback.app", pathPrefix: "/app" },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
    googleServicesFile: "./google-services.json",
    permissions: ["CAMERA", "POST_NOTIFICATIONS", "USE_BIOMETRIC"],
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    ["expo-notifications", { color: "#bf4f28" }],
    ["expo-splash-screen", { backgroundColor: "#FFFFFF", image: "./assets/images/splash-icon.png", imageWidth: 96 }],
    ["@sentry/react-native/expo", { organization: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT }],
    "expo-iap",
    ["expo-image-picker", { cameraPermission: "Take a photo of a bill or letter so we can read it for you.", photosPermission: "Pick a photo of a bill or letter so we can read it for you." }],
  ],
  experiments: { typedRoutes: true },
  extra: {
    eas: { projectId: process.env.EAS_PROJECT_ID },
    apiBase: process.env.EXPO_PUBLIC_API_BASE || "https://app.takeitback.app",
  },
};

export default config;
