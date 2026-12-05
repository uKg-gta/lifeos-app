# LifeOS Native App

A native-first rebuild of the existing LifeOS workspace using one Expo + React Native + TypeScript codebase for Android and laptop web. This project is separate from the original `uKg-gta/Lifeos` repository. The original web app and its Supabase project remain the reference and continue using the same workspace backend.

**Important product-preservation rule:** the existing route named `projects` displays the Goals screen. It remains Goals. The separate `workspace.projects` and `workspace.routines` arrays are preserved as data-only collections; this app does not add Projects or Routines screens.

## Status

The foundation source has been scaffolded: typed workspace contracts and normalization, a TypeScript sync-core port, Supabase session setup, local per-account workspace cache, revision-aware sync service, Google sign-in adapters, Zustand store, theme tokens, and a responsive navigation shell. The existing feature screens are currently route placeholders or basic data-count views. This is **not yet a feature-complete or installable release**.

The isolated strict TypeScript check for `src/core` has passed. A full npm install, app typecheck, lint, Vitest run, Expo web export and EAS build could not be performed in the current environment because DNS requests to the npm registry fail (`EAI_AGAIN`). Do those checks before trusting a build.

## Requirements

- Node.js 22.13 or newer (Expo SDK 58 baseline)
- npm
- Android Studio + Android SDK for a local Android run, or EAS Build for cloud builds
- Expo account and EAS CLI for signed APK builds
- Google Cloud OAuth credentials and access to the existing Supabase Auth settings

## Setup

1. Clone or unzip this `lifeos-app` project into its own folder. Do not copy it into the original `Lifeos` repository.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and fill in the Supabase URL, the existing project's publishable key and Google Web OAuth client ID. The publishable key is designed for client applications; never place a Supabase service-role key in this file. For EAS cloud builds, create matching public environment variables in the EAS Dashboard for the `development`, `preview` and `production` environments used by the corresponding build profiles.
4. Validate Expo-compatible native package versions:

   ```bash
   npx expo install --check
   ```

5. Start the web development server:

   ```bash
   npm run web
   ```

6. Start the Android development server / build:

   ```bash
   npx expo run:android
   ```

   Google native sign-in needs a development/native build; it will not work in Expo Go.

## Google OAuth and Supabase configuration (manual steps)

The app uses native Google ID-token sign-in on Android and Supabase OAuth redirect on web. These steps configure the existing backend; they do not change workspace tables or data.

1. **Create or select a Google Cloud project.** Open Google Cloud Console → APIs & Services → OAuth consent screen. Configure the app name, support email and required audience/test users. Publish the consent screen only when ready.
2. **Create the Web OAuth client.** In APIs & Services → Credentials → Create Credentials → OAuth client ID → Web application. Add the actual deployed Expo web origin under *Authorized JavaScript origins* (and `http://localhost:8081` for local web development). Add this Supabase callback URL under *Authorized redirect URIs*:

   `https://dtnyyqnyfksxvgedswhj.supabase.co/auth/v1/callback`

   Copy the Web Client ID and Client Secret. The secret is for the Supabase dashboard only; it must not be placed in `.env`, app code or Git.
3. **Configure Google in the existing Supabase project.** Open Supabase Dashboard → Authentication → Sign In / Providers → Google. Enable Google, enter the Web Client ID and Client Secret, and save. Add the Android OAuth Client ID to the provider's allowed Client IDs/audience list where the dashboard exposes that field. Do not disable nonce verification as a routine workaround.
4. **Create the Android OAuth client.** In Google Cloud → Credentials → Create Credentials → OAuth client ID → Android. Set package name to `com.lifeos.personal`. Supply the SHA-1 certificate fingerprint for the Android signing key used by your EAS build. A debug/development key, EAS preview key and Play App Signing key can have different fingerprints; register every fingerprint required by the corresponding build/distribution path.
5. **Get the EAS Android signing SHA-1.** Install and sign in to EAS, then run:

   ```bash
   npm install --global eas-cli
   eas login
   eas credentials --platform android
   ```

   Select the `lifeos-app` project and the Android build profile/keystore used for the APK. View or download the keystore credentials through the EAS prompt and inspect the SHA-1 with `keytool -list -v -keystore <keystore-file> -alias <alias>`. Treat the keystore file and passwords as private. Do not commit them. When an APK is built with a different keystore, repeat this and register its SHA-1 too.
6. **Set the Web Client ID in the app environment.** In `.env`, set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the Web OAuth Client ID from step 2. `@react-native-google-signin/google-signin` uses the Web Client ID to request an ID token; the Android OAuth client is associated with the Android package/SHA-1 and is registered with Supabase as an allowed client.
7. **Configure Supabase redirect allow-list for web.** In Supabase Dashboard → Authentication → URL Configuration, set the Site URL to the deployed Expo web URL and add the local development URL (typically `http://localhost:8081/**`) plus the exact deployed callback/redirect paths used by the web app to Additional Redirect URLs. These are post-login app destinations, distinct from the Supabase callback URI entered in Google Cloud step 2.
8. **Test with a non-destructive account/session.** Verify Android ID-token sign-in, web redirect sign-in, session restoration, sign-out and account switching. Confirm that the same existing LifeOS account loads the same workspace in the original web app and the new native app.

## EAS APK build

1. Ensure all setup and checks pass:

   ```bash
   npm install
   npx expo install --check
   npm run typecheck
   npm run lint
   npm test
   npm run export:web
   ```

2. Configure the EAS project:

   ```bash
   eas login
   eas build:configure
   ```

   Link the project by the account owner and commit the generated `extra.eas.projectId` in `app.json`. Do not put credentials in that file. In the Expo Dashboard → Project → Environment variables, add `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` as **public** variables in the `preview` environment (and in `development` / `production` when those profiles are used). These three values are client-visible by design. Never add the Google Web Client Secret or Supabase service-role key to EAS client environment variables.
3. Build the preview APK:

   ```bash
   eas build --platform android --profile preview
   ```

4. Download the APK from the EAS build page and install it on a physical Android phone. The preview profile is configured for an APK (`android.buildType: apk`).

## Laptop web export

```bash
npm run export:web
```

The export is written to `dist/`. The PWA manifest is authored at `public/manifest.json` and linked from `app/+html.tsx`; the app config sets `display: standalone` and the install metadata. Deploy the exported folder to GitHub Pages, Netlify or another HTTPS static host. Configure Supabase Auth's redirect allow-list with the exact deployed origin/path. The web export uses the same screen components and state model; the wide shell switches to a persistent left sidebar at approximately 900px.

## Data safety

- The only workspace backend remains `public.lifeos_workspace` and the existing `save_lifeos_workspace` RPC.
- The client uses the existing revision compare-and-swap contract and realtime publication.
- Native workspace snapshots are locally cached per authenticated user. A cache is never treated as newer than the cloud merely because it is on this device.
- A remote revision older than the recorded local revision is treated as a safety error and is not written over.
- Do not run `supabase/bootstrap.sql` against the existing production project. No database schema changes are part of this client port.
- Do not use a production account for destructive parity tests. Use a separate test account or an approved workspace copy.

## Useful commands

```bash
npm run start          # Expo dev server
npm run android        # Local Android run
npm run web            # Expo web dev server
npm run export:web     # Static laptop build
npm run typecheck      # TypeScript
npm run lint           # ESLint
npm test               # Vitest
npm run format:check   # Prettier check
```

See [docs/PORTING_NOTES.md](docs/PORTING_NOTES.md), [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/QA.md](docs/QA.md) for the data model, sync contract, design decisions and QA plan.
