# LifeOS Native Port — Decisions

## Discovery-phase decisions (2026-12-05)

1. The existing `uKg-gta/Lifeos` `main` branch is a read-only product and data-contract reference. All native work belongs in a separate `lifeos-app` repository/folder.
2. No Supabase schema, table, policy, RPC, trigger, migration, Edge Function or production workspace record will be changed as part of discovery or the client port unless separately proposed and explicitly approved.
3. The canonical cloud payload remains `{ workspace, preferences }` in `public.lifeos_workspace.data`; no new data model is introduced until every normalized field and current live payload is accounted for.
4. `sync-core.js` is the behavioural source of truth. The TypeScript port should preserve its merge/tombstone/timestamp semantics; it is not an opportunity to simplify conflict handling.
5. The existing web app is cloud-only. Native offline-first behaviour will be additive: local cache plus queued changes, followed by revision-aware reconciliation. Local cache must never be treated as authoritative over a newer remote revision.
6. Native Google authentication uses an ID token exchanged through Supabase `signInWithIdToken`; Expo web uses the normal Supabase OAuth redirect. Do not use an embedded browser or WebView.
7. Use a single Expo/React Native codebase for Android and Expo web. Native and web differences belong behind platform adapters, not duplicated screen implementations.
8. Preserve existing themes, eight accent choices, profile/preferences, and exam-scoped study filtering. Custom study activities remain independent from exam/subject/syllabus associations.
9. Local notifications are the first native notification implementation. Existing Web Push tables/functions remain intact; Expo Push/FCM/APNs server delivery is a later, separately approved backend extension if required.
10. Biometric/app lock is excluded because the reference app has no equivalent.
11. The visible `projects` route is the existing Goals screen (file name/route ID retained from legacy naming). Do not build a separate Projects screen. The separate `workspace.projects` collection and `workspace.routines` collection are data-preservation-only because the current reference UI has no corresponding CRUD pages.
12. The existing `tests/projects-page.test.js` expectation for `renderProjectCards` contradicts the current module; port the real Goal screen contract instead of inventing project UI.
13. The first implementation phase must establish core parity tests before screen work. Production data validation will use a safe test account/copy, not destructive operations on the live account.
14. Native Supabase token refresh follows `AppState`: start auto-refresh while active and stop it in the background; web keeps the browser client's normal refresh lifecycle.
15. Session transitions are epoch-guarded. A delayed callback from an old account is ignored, and a save acknowledgement older than the latest Realtime revision must never move the known base revision backwards.

## Resolved implementation choices

- Expo SDK 58 is the current stable SDK reference checked on 2026-12-05. Use compatible SDK 58 versions and regenerate the lockfile with `npx expo install --check` after registry access is available.
- Use Expo Router, TypeScript strict mode, Zustand, AsyncStorage (offline workspace snapshot) and SecureStore (native auth session).
- Use `@react-native-google-signin/google-signin` for the first Android implementation because it is one of the two native options explicitly requested; validate the current Credential Manager support and migration path against Expo’s current guide before release.
- Use Reanimated 4 with the Expo Babel preset; the preset owns worklet plugin integration.

## Remaining implementation choices

- Confirm Google OAuth credentials and EAS signing fingerprints with the account owner before a real signed build.
- Confirm an app name/slug/package change only if the owner requests it; current defaults are `LifeOS`, `lifeos-app`, and `com.lifeos.personal`.
- Use AsyncStorage for versioned per-account workspace snapshots and pending-save state during the foundation phase. It keeps the first implementation small; move to SQLite only if measured workspace sizes or query needs justify it.
- Zustand is the default small state store; keep `src/core` free of React Native, browser globals, Supabase clients and `any`.
- The project owner resolved the prior ambiguity: no separate Projects UI; preserve the existing collections only.
