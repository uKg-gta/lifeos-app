# LifeOS Native QA Checklist

Use a separate test Google account or an approved non-production workspace copy. Do not reset, bulk-import, bulk-delete or run rollover tests against the live workspace. Verify that the original web app still opens and syncs the same test-account data after each native test group.

## Before testing

- [x] Install dependencies and run `npx expo install --check` (GitHub Actions run #81).
- [x] Run `npm run typecheck`, `npm run lint` and `npm test` (88 tests across 28 files; GitHub Actions run #81).
- [ ] Run `npm run format:check` (not included in the current CI workflow).
- [x] Run `npx expo export --platform web` and confirm the export completes (GitHub Actions run #76).
- [x] Static tracked-file scan found no `.env` beyond `.env.example`, no signing artifacts, and no service-role key or Google client-secret patterns.
- [ ] Confirm the developer's actual local `.env` uses the intended existing project and publishable key. The checked-in `.env.example` host matches the existing LifeOS Supabase project; the local `.env` is not visible to this review.
- [ ] Record the test account, device model, Android version, web browser and test workspace snapshot (without sharing private data).


## WP6 polish and accessibility implementation

- [x] Shared controls explicitly preserve system font scaling and the app's small/default/large font preference.
- [x] Shared multi-select choices expose checkbox roles and checked state; switches expose labels, hints and checked state.
- [x] Empty states and metrics expose concise accessible text; actionable record rows expose button names.
- [x] Shared sheets expose modal context and heading semantics.
- [x] App-shell icon actions and close controls meet a 44-point minimum; phone navigation controls expose accessible names and selected state.
- [x] Automated regression tests cover shared accessible semantics and app-shell touch-target dimensions.
- [ ] Physical TalkBack traversal, OS font scaling, contrast and touch-target verification.
- [ ] Responsive layout walkthrough at narrow phone widths, 899px and 900px+; automated tests do not replace browser/device inspection.
- [ ] Per-screen loading, empty and error-state walkthrough, including offline and failed-write recovery.

## Android phone

### Install and authentication

- [ ] Install the internal preview APK on a physical Android phone; confirm there is no browser chrome and no WebView.
- [ ] Sign in with the intended Google account using native Google Sign-In / ID token.
- [ ] Kill and reopen the app; confirm the Supabase session restores without another login prompt.
- [ ] Sign out; confirm the app returns to the signed-out gate and does not erase cloud records.
- [ ] Sign into a second test account; confirm the first account's cached workspace is not visible.

### Local cache and synchronization

- [ ] Open the workspace online; confirm the cloud workspace is loaded, not a newly-created empty default.
- [ ] Close/reopen with network disabled; confirm the previous local snapshot is shown and sync indicator says Offline.
- [ ] Create/edit a test record offline; confirm it remains in the local cache after force close/reopen.
- [ ] Reconnect; confirm queued changes sync using `save_lifeos_workspace` and status returns to Synced.
- [ ] Edit a different record in the original web app; confirm the native app receives the Realtime update.
- [ ] Edit the same record on two devices with known timestamps; verify the later edit wins per the current sync rules.
- [ ] Delete a test record on one device while an older copy exists on the other; confirm the tombstone prevents resurrection.
- [ ] Simulate cached revision newer than a fetched remote revision; verify the app stops with a visible error and preserves the cache.
- [ ] Disconnect during an RPC save; confirm no success message is shown until the write is confirmed.

### Layout and interactions

- [ ] Confirm bottom tabs and More sheet remain above the system navigation area and safe-area inset.
- [ ] Confirm every visible tap target is at least 44 points high where practical on physical devices. Shared controls and app-shell actions have automated 44-point regression coverage; custom screen-level controls still require inspection.
- [ ] Confirm keyboard does not cover focused form fields on each create/edit sheet.
- [ ] Confirm dynamic font scaling and screen-reader labels/order on physical Android devices (TalkBack and OS font-size settings).
- [ ] Confirm task, habit, goal, study, focus, notes, library and finance screens show loading, empty and error states when appropriate. Empty states and operation/validation errors exist, but a complete per-screen loading/error-state walkthrough remains outstanding.
- [ ] Verify no Projects or Routines screen is introduced. The route labelled Goals remains the existing `goals` collection screen; `workspace.projects` and `workspace.routines` remain data-preservation-only.

### Focus and notifications (Phase 4)

- [ ] Start a countdown, background the app, wait past completion, and confirm elapsed time is computed from timestamps rather than interval drift.
- [ ] Confirm the scheduled/ongoing notification reflects the correct session and disappears/updates after pause, finish or reset.
- [ ] Deny notification permission; confirm focus and study workflows still work and the app explains how to enable notifications later.
- [ ] Change reminder data/settings and confirm old local schedules are cancelled/rescheduled without duplicates.

### Backup and restore (Phase 4)

- [ ] Export a JSON backup to a user-selected share destination.
- [ ] Inspect the backup privately and confirm all 16 existing workspace collections, timer metadata and preferences are present.
- [ ] Import a copy; confirm preview counts and matching IDs are accurate.
- [ ] Test merge and replace only on a disposable test account; verify pre-restore safety copy and rollback after simulated save failure.

## Laptop / Expo Web

- [ ] Open the deployed HTTPS web export in Chrome/Edge/Firefox/Safari where supported.
- [ ] Resize across 899px / 900px; confirm the same screens switch from phone navigation to persistent left sidebar without a second layout codebase.
- [ ] Confirm keyboard navigation, hover/focus states, readable contrast and resizable multi-column content.
- [ ] Test `/` or app landing redirect, Google OAuth callback and session restoration after browser refresh.
- [ ] Test browser back/forward navigation for routed screens.
- [ ] Confirm workspace changes sync both directions with the original LifeOS web app.
- [ ] Verify installability/manifest metadata and icon availability after deployment.
- [ ] Confirm no private workspace JSON is cached by a public service worker or CDN.

## Existing-data parity checks

- [ ] Compare counts and field values for tasks, habits, routines, notes, sessions, syllabus, transactions, budgets, resources, goals, projects, investments, assets, liabilities, exams and subjects before and after native load.
- [ ] Compare `_lifeosSync` tombstones, preference stamps, scalar stamps and workspace stamp before/after a read-only sign-in; no change should happen merely by viewing the workspace unless migration/normalization requires a reviewed fix.
- [ ] Confirm exam-scoped subjects are filtered by the selected exam.
- [ ] Confirm custom study activity retains its label in `sessions.topic` with blank `subject` and `exam`.
- [ ] Confirm the existing task date buckets, habit streak calculation, Monday-first calendar, finance INR calculations, budget-cycle reset, search inclusion/exclusion and profile preferences.
- [ ] Confirm routines/projects data-only records are not dropped by any normalization, merge, local-cache, realtime or backup path.
- [ ] Compare the same test account's original web app after testing; both clients should continue to read/write the same cloud workspace.

## Release gate

- [ ] All required tests and lint/typecheck/export commands pass on a network-enabled machine.
- [ ] Android preview EAS build reaches `finished`; APK installs and passes phone tests.
- [ ] Expo web export deploys successfully and passes laptop tests.
- [ ] No unresolved data-loss or revision-conflict issue remains.
- [ ] All incomplete parity items are explicitly documented before release.
