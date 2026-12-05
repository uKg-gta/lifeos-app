# LifeOS Native

An Expo + React Native + TypeScript port of the existing LifeOS personal workspace.

## Current status

The Phase 2 feature port and Phase 3 core-logic/test work are merged into `main`. The implementation map and remaining release gates are tracked in [Phase 2 parity and QA checklist](docs/PHASE_2_PARITY.md).

This is not a release build. APK/EAS builds, distribution and deployment are deliberately deferred until feature parity, sync safety and manual QA are complete.

## Platform direction

- Native Android and iOS using Expo / React Native.
- Responsive web build for laptop use.
- Existing Supabase backend and account data; no schema migration is part of the port.
- Workspace mutations go through the revision-aware `workspaceSync` service.

## Local setup

1. Use Node.js 22.
2. From this folder install dependencies with `npm install`.
3. Copy `.env.example` to `.env`.
4. Set the existing Supabase project URL and publishable/anon key. Add the Google OAuth client IDs required for the authentication flow.
5. Start the app with `npm run start`.

Do not add service-role keys or other Supabase secrets to client-side environment variables.

## Quality commands

```sh
npx expo install --check
npm run typecheck
npm run lint
npm test
npx expo export --platform web
```

The root GitHub Actions workflow runs these checks on pushes to `main`. The latest run (#74, commit `4ade7d6`) passed Expo compatibility, TypeScript, ESLint, 81 tests across 26 files, and the Expo web export. A successful static check does not replace verification with a real existing account or physical devices.

## Data compatibility

All existing workspace collections are preserved, including `routines` and `projects` as data-only collections. The original `/projects` screen is Goals. No additional Projects or Routines screens are introduced.

Do not reset, replace or migrate a real account as part of routine development checks. Use a test account or a non-destructive read-only comparison.
