import type { ExpoConfig } from 'expo/config';

// Native Android settings live here, not in a checked-in android/ folder: `npm run prebuild`
// generates that folder from this file plus package.json (Expo Continuous Native Generation).
// Edit this file, never android/, or the change is lost on the next prebuild.

// Google Play rejects an upload whose versionCode is not higher than the last one. CI passes the
// GitHub run number, which only ever rises; a local build uses 1.
function resolveVersionCode(): number {
  const raw = process.env.APP_VERSION_CODE ?? process.env.GITHUB_RUN_NUMBER ?? '1';
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`versionCode must be a positive integer, got "${raw}"`);
  }
  return value;
}

// The weights the theme uses (frontend/theme/typography.ts), resolved inside their @expo-google-fonts packages: Atkinson
// Hyperlegible Next for everything read, Bricolage Grotesque for titles and figures (D29). The expo-font
// plugin below embeds them as Android font families, so a style's fontWeight picks the file.
const FONT_FILES = {
  next400: require.resolve('@expo-google-fonts/atkinson-hyperlegible-next/400Regular/AtkinsonHyperlegibleNext_400Regular.ttf'),
  next500: require.resolve('@expo-google-fonts/atkinson-hyperlegible-next/500Medium/AtkinsonHyperlegibleNext_500Medium.ttf'),
  next600: require.resolve('@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold/AtkinsonHyperlegibleNext_600SemiBold.ttf'),
  next700: require.resolve('@expo-google-fonts/atkinson-hyperlegible-next/700Bold/AtkinsonHyperlegibleNext_700Bold.ttf'),
  board600: require.resolve('@expo-google-fonts/bricolage-grotesque/600SemiBold/BricolageGrotesque_600SemiBold.ttf'),
  board700: require.resolve('@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf'),
  board800: require.resolve('@expo-google-fonts/bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf'),
  // D21: Noto Nastaliq Urdu sets the Urdu text in the script style Pakistani readers expect.
  urdu400: require.resolve('@expo-google-fonts/noto-nastaliq-urdu/400Regular/NotoNastaliqUrdu_400Regular.ttf'),
  urdu500: require.resolve('@expo-google-fonts/noto-nastaliq-urdu/500Medium/NotoNastaliqUrdu_500Medium.ttf'),
  urdu600: require.resolve('@expo-google-fonts/noto-nastaliq-urdu/600SemiBold/NotoNastaliqUrdu_600SemiBold.ttf'),
  urdu700: require.resolve('@expo-google-fonts/noto-nastaliq-urdu/700Bold/NotoNastaliqUrdu_700Bold.ttf'),
};

// A release build blocks plain HTTP (Android 9+), so out of the box it cannot reach the local stack at
// http://10.0.2.2, which only the debug manifest allows (B6 release check). ZL_LOCAL_RELEASE=1 at prebuild time
// allows cleartext in a release build made to test against the local stack on the emulator. It is never set in CI,
// and it refuses a production build: a shipped release talks HTTPS only.
function allowCleartextForLocalRelease(): boolean {
  if (process.env.ZL_LOCAL_RELEASE !== '1') return false;
  if (process.env.EXPO_PUBLIC_APP_ENV === 'production') {
    throw new Error('ZL_LOCAL_RELEASE=1 allows plain HTTP and cannot be used for a production build');
  }
  return true;
}

const config: ExpoConfig = {
  name: 'ZaraiLink',
  slug: 'zarailink',
  version: '1.0.0',
  // Custom URL scheme for deep links (zarailink://...). Expo registers it as an intent filter.
  scheme: 'zarailink',
  // No over-the-air updates yet: they arrive with EAS Update in the release phase (P12). Saying so keeps
  // the expo-updates package out of the build.
  updates: { enabled: false },
  // D29: the Furrow Z mark, drawn by scripts/gen_app_icons.py.
  icon: './frontend/assets/images/icon.png',
  android: {
    package: 'com.zarailink',
    adaptiveIcon: {
      foregroundImage: './frontend/assets/images/adaptive-foreground.png',
      monochromeImage: './frontend/assets/images/adaptive-monochrome.png',
      backgroundColor: '#4F6428',
    },
    versionCode: resolveVersionCode(),
    // MASVS-STORAGE: keep app data out of Google Drive auto-backup.
    allowBackup: false,
    // Expo's default manifest adds these, and the app needs neither. SYSTEM_ALERT_WINDOW lets an app
    // draw over others (a phishing risk) and only React Native's debug overlay uses it, from the
    // debug manifest. READ_EXTERNAL_STORAGE is legacy: photos come from the system picker, which
    // needs no permission. WRITE_EXTERNAL_STORAGE is deliberately NOT blocked: on Android 9 and older
    // (minSdk is 24) the camera path asks for it, and blocking it would make "Take Photo" fail there.
    blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.READ_EXTERNAL_STORAGE'],
  },
  plugins: [
    // Local development builds: adds the launcher and dev menu to debug builds only.
    'expo-dev-client',
    'expo-image',
    ['expo-splash-screen', { image: './frontend/assets/images/splash-icon.png', imageWidth: 180, backgroundColor: '#4F6428' }],
    // P4 (4B.1): the Supabase session (access + refresh token) is stored here instead of plain
    // AsyncStorage — Android Keystore / iOS Keychain backed, so it's encrypted at rest with no
    // extra key-management code needed (frontend/services/supabase/client.ts's storage adapter).
    'expo-secure-store',
    // Photos come from the system picker and the camera path needs CAMERA. Nothing records audio,
    // and the plugin adds RECORD_AUDIO unless told not to.
    ['expo-image-picker', { microphonePermission: false }],
    // D21: English and Urdu. RTL is allowed so Urdu can lay out right to left; the app itself decides the direction
    // from the chosen language (frontend/state/languageStore.ts), not from the phone's language alone.
    ['expo-localization', { supportsRTL: true, supportedLocales: ['en', 'ur'] }],
    // D15, D29: the design system's faces, embedded at build time so text never flashes in a fallback font.
    // Declared as Android font families with one file per weight, so a style's `fontWeight` picks the file
    // natively (frontend/theme/typography.ts names the families).
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'AtkinsonHyperlegibleNext',
              fontDefinitions: [
                { path: FONT_FILES.next400, weight: 400 },
                { path: FONT_FILES.next500, weight: 500 },
                { path: FONT_FILES.next600, weight: 600 },
                { path: FONT_FILES.next700, weight: 700 },
              ],
            },
            {
              fontFamily: 'BricolageGrotesque',
              fontDefinitions: [
                { path: FONT_FILES.board600, weight: 600 },
                { path: FONT_FILES.board700, weight: 700 },
                { path: FONT_FILES.board800, weight: 800 },
              ],
            },
            {
              fontFamily: 'NotoNastaliqUrdu',
              fontDefinitions: [
                { path: FONT_FILES.urdu400, weight: 400 },
                { path: FONT_FILES.urdu500, weight: 500 },
                { path: FONT_FILES.urdu600, weight: 600 },
                { path: FONT_FILES.urdu700, weight: 700 },
              ],
            },
          ],
        },
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          // Google Play requires targeting API 36 for new apps and updates from 31 Aug 2026.
          compileSdkVersion: 36,
          targetSdkVersion: 36,
          minSdkVersion: 24,
          buildToolsVersion: '36.0.0',
          // R8 shrinks and obfuscates the release build. Debug builds are untouched.
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          // Expo derives the JavaScript error code of a native error from its Kotlin class name (for
          // example ERR_USER_REJECTED_PERMISSIONS). R8 renames those classes in release builds, which
          // turns the code into something like ERR_X and breaks any JavaScript that checks for it
          // (see frontend/utils/photoPicker.ts). This keeps the names.
          extraProguardRules: '-keepnames class * extends expo.modules.kotlin.exception.CodedException',
          ...(allowCleartextForLocalRelease() ? { usesCleartextTraffic: true } : {}),
        },
      },
    ],
  ],
};

export default config;
