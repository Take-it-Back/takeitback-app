import type { CapacitorConfig } from "@capacitor/cli";

// The iPhone app loads the live app from takeitback.app, so every website update reaches the app
// without a new App Store release. Native features (Apple payments, alerts, Face ID, scanner,
// calendar) are reached through Capacitor plugins. mobile-shell/ holds the offline fallback page.
const config: CapacitorConfig = {
  appId: "app.takeitback",
  appName: "Take it back",
  webDir: "mobile-shell",
  server: {
    url: "https://app.takeitback.app/app",
    errorPath: "index.html",
    // Pages that stay inside the app instead of opening Safari (mail/fax checkout, Supabase auth).
    allowNavigation: ["takeitback.app", "www.takeitback.app", "app.takeitback.app", "checkout.stripe.com", "*.supabase.co"],
  },
  // Both apps add this to their browser user agent so the site knows it's running inside the app.
  appendUserAgent: "TakeItBackApp/1",
  ios: {
    contentInset: "never",
    backgroundColor: "#F6F4EF",
    limitsNavigationsToAppBoundDomains: false,
  },
  android: {
    backgroundColor: "#F6F4EF",
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 3000, launchAutoHide: true, backgroundColor: "#F6F4EF", showSpinner: false },
    PushNotifications: { presentationOptions: ["banner", "sound", "list"] },
    StatusBar: { style: "LIGHT", overlaysWebView: true },
    // Only Apple and Google are used; leaving the others out keeps their SDKs out of the app.
    SystemBars: { insetsHandling: "native", initialViewportFitValueHint: "cover" },
    SocialLogin: { providers: { google: true, apple: true, facebook: false, twitter: false } },
  },
};

export default config;
