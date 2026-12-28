# Android (APK/AAB) & iOS Production Build Guide

## Prerequisites
- Expo account & EAS CLI: `npm install -g eas-cli && eas login`
- Update `mobile/.env` with your production HTTPS backend URL (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SOCKET_URL`).

## 1. Configure EAS Project
```bash
cd mobile
eas build:configure
```

Recommended `eas.json`:
```json
{
  "cli": { "version": ">= 12.0.0" },
  "build": {
    "preview": { "android": { "buildType": "apk" }, "ios": { "simulator": false } },
    "production": { "android": { "buildType": "app-bundle" }, "ios": {} }
  }
}
```

## 2. Android Builds
- **Installable APK (QA / internal testing)**:
  ```bash
  eas build --platform android --profile preview
  ```
- **Google Play AAB (production store release)**:
  ```bash
  eas build --platform android --profile production
  eas submit --platform android
  ```
- **Local Gradle Release Build (optional)**:
  ```bash
  npx expo prebuild --platform android
  cd android && ./gradlew bundleRelease
  ```

## 3. iOS Builds (TestFlight & App Store)
- Requires an Apple Developer Program membership (`com.glassboard.app`).
- Build IPA:
  ```bash
  eas build --platform ios --profile production
  ```
- Submit to TestFlight / App Store Connect:
  ```bash
  eas submit --platform ios
  ```
- Enable **Associated Domains** (`applinks:play.glassboard.app`) and **Sign in with Apple** capability in Apple Developer Portal if enabling Apple Sign-In & universal invite links.
