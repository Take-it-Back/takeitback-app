# Take it back phone app (Expo)

Replaces the Capacitor shell in apps/web. Same bundle ids (app.takeitback) and store listings, so it ships as an update.

- Screens: sign in / create account (18+), Cases, Deadlines, Account (plan, alerts, sign out, delete account), case detail with pills.
- Shared code: @takeitback/api (queries and TanStack Query hooks, same keys as the web), @takeitback/shared (types, schemas, events), @takeitback/ui-tokens.
- Sign-in tokens in the Keychain/Keystore (expo-secure-store). Push with expo-notifications (native Apple/Firebase tokens, the same ones the server sends to).
- Sentry (@sentry/react-native, release per build, source maps uploaded during EAS builds), PostHog (app take-it-back, platform ios/android).
- Premium through App Store / Google Play (expo-iap); every purchase is checked by the server before Premium turns on.
- Forced update: app_settings.min_supported_version_ios / _android.
- Tests: Maestro flows in .maestro (sign up, first letter, subscribe).

Builds: EAS profiles development, preview, production (eas.json). Needs EXPO_TOKEN and EAS_PROJECT_ID; see the roadmap.
