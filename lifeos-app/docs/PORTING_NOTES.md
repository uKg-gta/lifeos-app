# LifeOS Native Porting Notes

**Reference:** `uKg-gta/Lifeos`, branch `main`  
**Reference inspected:** 2026-12-05  
**Target:** new `lifeos-app` project; no edits to the reference repository or production Supabase schema.

## 1. Repository inventory and product surface

The reference repository is a static browser application. Its tracked source is organised as follows:

- `index.html`: all page markup, CSS design system, responsive rules, script loading order, auth gate and settings controls. It defines 12 page containers: `home`, `tasks`, `habits`, `study`, `focus`, `notes`, `finance`, `library`, `projects` (visible label **Goals**), `calendar`, `settings`, and `profile`.
- `app.js`: application bootstrap, workspace normalization, cloud authentication and sync orchestration, page routing, dashboard and settings integration.
- Feature modules: `task-page.js`, `habit-page.js`, `projects-page.js`, `calendar-page.js`, `study-page.js`, `focus-timer.js`, `notes-page.js`, `finance-page.js`, `library-page.js`.
- Shared UI/utility modules: `entry-modal.js`, `modal-ui.js`, `profile-ui.js`, `search-ui.js`, `backup-ui.js`, `date-utils.js`, `format-utils.js`, `study-utils.js`.
- Data/sync modules: `sync-core.js`, `legacy-migration.js`.
- Browser/PWA: `sw.js`, `manifest.json`, `icons/`.
- Backend: `supabase/bootstrap.sql`, `supabase/README.md`, migrations, `push-config` and `push-dispatch` Edge Functions.
- Tests: Node built-in test runner with `jsdom` for boot/integration checks.
- Other tracked files: README, SECURITY, deployment docs, Dependabot and CI workflow, Supabase vendor bundle and its licence notice.

### Pages and features

| Page / area      | Existing behaviour to preserve                                                                                                                                                                                                                                                                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home / Dashboard | Priority-weighted completion score for today's tasks; today's tasks; scheduled habits and completion; today's study time against saved target; today's expense total and category breakdown; greeting/date/time. The dashboard does not show the removed upcoming-task panel.                                                                                              |
| Tasks            | Search and priority filter; Today, Upcoming, Overdue, Completed and No Date views; due date, priority, category, estimate, completion; edit/delete; rollover recalculates date bucket from due date. Unfinished tasks older than the three-day expiry cutoff are removed by the current rollover logic; this needs an explicit parity decision/test before implementation. |
| Habits           | Daily or selected weekdays; check-in history; current/best streak and 30-day completion rate; edit/delete.                                                                                                                                                                                                                                                                 |
| Routines         | `routines` is normalized and sync-merged as workspace data, but the current `index.html` has no Routines page/navigation item and `entry-modal.js` has no routine CRUD flow. Preserve this collection exactly through load/cache/sync/backup; do not invent a Routines screen or new interactions.                                                                         |
| Goals            | The visible navigation label is **Goals**. The route ID is `projects`, handled by `projects-page.js`; it renders goal cards and a details modal with area, target date, status, description, sub-goals, progress and timeline. Preserve this existing screen and route identity.                                                                                           |
| Projects data    | The separate `projects` workspace array is normalized and included in sync, but the current UI has no separate Projects page, CRUD flow, or navigation destination. Preserve its records unchanged through workspace load, local cache, merge, realtime and backup/import; do not add a Projects screen or invent project functionality.                                   |
| Study            | Exams; exam-scoped subjects and topics; syllabus statuses and revision counts; session history; daily target saved in preferences. Subject selectors are filtered by the selected exam. Custom activity sessions use their label as `topic` and intentionally have blank `subject` and `exam`.                                                                             |
| Focus            | Countdown and stopwatch modes; start/pause/resume/finish/reset; selected exam/subject/topic or custom activity; completed sessions are written to study history.                                                                                                                                                                                                           |
| Notes            | Search; title/body/category; pin/unpin; edit/delete.                                                                                                                                                                                                                                                                                                                       |
| Library          | Resources/books/articles/papers/PDFs/websites; search, type/status filters, card/list views, rating and pinning.                                                                                                                                                                                                                                                           |
| Finance          | Income/expense transactions; configurable budget-cycle reset day; category budgets; assets; investments; liabilities; net-worth totals; transaction/asset/investment/liability/budget editing and deletion. Currency is INR.                                                                                                                                               |
| Calendar         | Monday-first seven-day view of task due dates with previous/next week navigation. It currently visualizes dated tasks, not a full event scheduler.                                                                                                                                                                                                                         |
| Search           | Global search across tasks, notes, syllabus and library; finance is explicitly excluded.                                                                                                                                                                                                                                                                                   |
| Settings         | Theme (System/Dark/Light), eight accents, density, font size, date and clock formats, budget reset day, daily study target, dashboard summary visibility, module visibility, profile name/motto/avatar/photo, notification preferences and backup controls.                                                                                                                |
| Profile          | Profile identity/avatar/motto and account state. Sign-out is guarded by a successful cloud flush.                                                                                                                                                                                                                                                                          |
| Backup/restore   | JSON export; import validation/preview; merge or replace; pre-restore safety backup; cloud save verification and rollback of local state if cloud save fails.                                                                                                                                                                                                              |

## 2. Workspace data model (source of truth)

The canonical normalized cloud payload is `{ workspace, preferences }`. The workspace is stored in `public.lifeos_workspace.data` as JSONB. The following fields are taken from `normalizeWorkspace()` in `app.js`, not inferred from feature names.

### Workspace collections

Every collection below is an array. Record IDs are numeric safe integers for the UI-managed ID collections unless stated otherwise. Records also carry the sync metadata `_lifeosUpdatedAt`.

| Workspace field | Record fields after normalization                                                                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tasks`         | `id`, `_lifeosUpdatedAt`, `title`, `date` (`today\|tomorrow\|later\|none`), `due` (YYYY-MM-DD or empty), `priority` (`High\|Medium\|Low`), `category`, `estimate` (0–1440 minutes), `status` (`done\|todo`)       |
| `habits`        | `id`, `_lifeosUpdatedAt`, `name`, `icon`, `frequency` (`selected` or daily), `days` (weekday numbers 0–6), `history` (date keys), `doneDate`, `streak` (normalizer resets to 0; streak is derived by habit logic) |
| `routines`      | `id`, `_lifeosUpdatedAt`, `name`, `steps[]`; each step has `id`, `_lifeosUpdatedAt`, `text`, `done`                                                                                                               |
| `notes`         | `id`, `_lifeosUpdatedAt`, `title`, `body`, `category`, `pinned`                                                                                                                                                   |
| `sessions`      | `id`, `_lifeosUpdatedAt`, `subject`, `topic`, `date`, `minutes`, `type`, optional `exam`                                                                                                                          |
| `syllabus`      | `id`, `_lifeosUpdatedAt`, `subject`, `topic`, `status` (`Not started\|In progress\|Completed`), `revisions`, optional `exam`                                                                                      |
| `transactions`  | `id`, `_lifeosUpdatedAt`, `title`, `amount`, `type` (`income\|expense`), `category`, `date`                                                                                                                       |
| `budgets`       | `_lifeosUpdatedAt`, `name`, `total`, `used`; no ID is assigned by the normalizer, and identity is by name in sync merge fallback                                                                                  |
| `resources`     | `id`, `_lifeosUpdatedAt`, `title`, `author`, `type`, `status` (`Want to Read\|Not started\|Reading\|Completed`), `rating` (1–5 or null), `pinned`                                                                 |
| `goals`         | `id`, `_lifeosUpdatedAt`, `title`, `area`, `date`, `status` (`Not started\|Active\|Ongoing\|Completed`), `desc`, `subgoals[]` (step shape), `timeline[]` (`date`, `text`)                                         |
| `projects`      | `id`, `_lifeosUpdatedAt`, `title`, `status`, `tasks`, `done`                                                                                                                                                      |
| `investments`   | `id`, `_lifeosUpdatedAt`, `name`, `type`, `units`, `invested`, `currentValue`, `date`                                                                                                                             |
| `assets`        | `id`, `_lifeosUpdatedAt`, `name`, `type`, `value`                                                                                                                                                                 |
| `liabilities`   | `id`, `_lifeosUpdatedAt`, `name`, `type`, `amount`                                                                                                                                                                |
| `exams`         | `_lifeosUpdatedAt`, `name`, `date`; normalizer does not assign an ID; name is the identity fallback                                                                                                               |
| `subjects`      | non-empty strings, sliced to 80 characters; the source filters whitespace-only values but does not trim retained strings                                                                                          |

Additional workspace fields:

- `studyToday` and `studyWeek`: normalized to zero and recomputed from `sessions`; derived values, not authoritative stored totals.
- `timer`: `mode` (`countdown\|stopwatch`), `duration`, `remaining`, `running`, `startedAt` (epoch milliseconds or null), `paused`.
- `_lifeosSync`: `tombstones` keyed by collection and record key; `preferenceStamps`; `scalarStamps`; `workspaceStamp`. This is required sync metadata and must survive persistence/backup/merge.

The sync core has a fixed collection list: `tasks`, `habits`, `routines`, `notes`, `sessions`, `syllabus`, `transactions`, `budgets`, `resources`, `goals`, `projects`, `investments`, `assets`, `liabilities`, `exams`, `subjects`.

### Preferences

`normalizePrefs()` returns:

- `theme`: `dark`, `light`, or `system` (default `dark`)
- `accent`: `gold`, `green`, `orange`, `grey`, `royal-blue`, `rose-pink`, `crimson-red`, `teal` (default `gold`); legacy values `amber`, `coral`, `slate`, `blue`, `violet` are mapped during normalization
- `accentVersion` (2)
- `density`: `compact`, `comfortable`, or `spacious` (default `comfortable`)
- `font`: `small`, `default`, or `large` (default `default`)
- `name` (max 60), `motto` (max 120), `avatar` (max 8), `picture` (validated data-image URL string or empty)
- `hiddenModules`: string array
- `summaries`: booleans `tasks`, `study`, `habits`
- `weekStart`: forced to 1 (Monday)
- `clock`: `12` or `24`
- `dateFormat`: `dmy`, `mdy`, or `iso`
- `budgetResetDay`: integer 1–28
- `studyTargetMins`: integer 5–1440, default 180

## 3. Authentication, storage, sync and conflict semantics

### Authentication

- Browser app creates a Supabase client for project `https://dtnyyqnyfksxvgedswhj.supabase.co` using the `sb_publishable_…` publishable key embedded in the current public client configuration. A publishable/anon key is not a privileged secret.
- Auth uses Supabase Auth Google OAuth via `signInWithOAuth({ provider: 'google' })`, with redirect to the current app URL and `prompt=select_account`.
- Browser client settings: `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`.
- `getSession()` restores the session; `onAuthStateChange()` handles `SIGNED_IN` and `SIGNED_OUT`.
- The authenticated user's `id` scopes all workspace reads and the realtime subscription. Account switch must not reuse another user's cache.
- Sign-out first calls `flushCloud()` if dirty. If the flush is unconfirmed, sign-out is paused. It then calls `auth.signOut({ scope: 'local' })`, clears in-memory state and removes the realtime channel; cloud records remain untouched.
- Legacy browser recovery migration reads `lifeos-review-v2`, `lifeos-review-prefs`, `lifeos-cloud-base`, `lifeos-sync-meta`, and account-tagged `lifeos-recovery-*` entries only for the matching authenticated user. It merges recovered data into the cloud snapshot and clears migrated browser copies only after a remote read-back verifies the cloud payload. Native app must not blindly import browser-local storage.

### Initial workspace load

- Read `lifeos_workspace` columns `data, updated_at, revision` with `.eq('user_id', user.id).maybeSingle()`.
- Workspace payload shape is `data.workspace` and `data.preferences`.
- If no row exists, start from the exact seed model and create it through the RPC, not a direct table write.
- Normalize the workspace and preferences before exposing them to screens.

### Save RPC and revision protocol

- All normal writes call `supabase.rpc('save_lifeos_workspace', { p_data: {workspace, preferences}, p_expected_revision: baseRevision })`.
- `save_lifeos_workspace(jsonb,bigint)` is SECURITY INVOKER and requires `auth.uid()`. For expected revision 0 it inserts only if no row exists; otherwise it updates only where `revision = p_expected_revision`, increments revision and updates `updated_at`.
- The RPC returns `{ saved, new_revision }`. `saved=false` means compare-and-swap conflict; the client must re-fetch and merge, never treat it as success.
- A database trigger advances revision for legacy direct updates that do not explicitly change revision. Do not run bootstrap SQL or migrations against production as part of this port.
- Web app debounces saves by 400 ms. Its push loop retries merge/save up to six iterations in one attempt. Failed writes retain dirty state and show an error/pending status.

### Merge/conflict handling (must be ported, not redesigned)

`sync-core.js` is the authoritative pure merge implementation:

1. `stampWorkspaceChanges()` compares records in each fixed collection by `id`, then `name`, then value fallback. Changed/new records get `_lifeosUpdatedAt = max(now, previous timestamp + 1, tombstone + 1)`. Removed records create tombstones. Timer changes update `scalarStamps.timer`. Any changes advance `workspaceStamp`.
2. `stampPreferenceChanges()` timestamps changed preference keys individually; nested `summaries` keys are stamped as `summaries.<field>`.
3. `mergeSnapshots(base, local, remote)` performs three-way merging. Unchanged-on-one-side values accept the other side; identical concurrent edits collapse; differing concurrent record edits choose the later timestamp. A delete tombstone at or after the chosen record timestamp wins and prevents resurrection.
4. Collections retain remote ordering first, then append local-only records. Tombstones and stamps are unioned using maximum timestamps.
5. Scalar workspace fields use scalar/workspace stamps. Preferences merge field-by-field; summary fields merge independently. On equal timestamps, remote wins because local is chosen only when `localStamp > remoteStamp`.
6. `parseSaveResult()` validates the RPC response and safe positive revision. `hasRevisionConflict()` compares revision values.

Remote realtime rows at revision `<= baseRevision` are ignored. If a newer row arrives while local edits or a save are pending, it is merged with the base/local/remote snapshots and any remaining dirty changes are pushed. Otherwise the remote snapshot is applied directly.

**Required new safety test:** simulate an old local cache and a newer remote revision/change; verify the client does not blindly replace the newer remote state. Also test stale save rejection, delete tombstone wins, and two-device merge.

### Realtime

- Channel: `lifeos-workspace-sync`.
- Event: Postgres `UPDATE` on schema `public`, table `lifeos_workspace`, filtered by `user_id=eq.<authenticated user id>`.
- Payload uses `payload.new.data` and `payload.new.revision` and passes through the revision guard above.
- Remove the channel on sign-out/account change.

### Existing online-only behaviour

The current app intentionally does not persist its active workspace to localStorage and offers no continue-offline mode. `writeCache()` is a no-op. The native app's AsyncStorage cache and offline write queue are a deliberate capability addition. They must preserve the same user/account boundary and merge protocol; the cache is not a replacement backend or a migration of production data.

## 4. Browser-only APIs and native/web replacements

| Existing browser dependency                                                                                    | Current purpose                                                                                            | Native replacement / shared-code rule                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `window`, `document`, `document.querySelector(All)`                                                            | Global app runtime and DOM lookup                                                                          | React component tree, hooks, context/store and Expo Router; no DOM in `src/core`.                                                                                                                                                                                                            |
| DOM `innerHTML`, `createElement`, `append`, `classList`, `dataset`, `style`, `closest`, `getClientRects`       | String-template rendering, modal/search creation, visibility and focus management                          | Native components, typed props, state-driven conditional rendering, StyleSheet/tokens, accessible modal/sheet components. Never inject HTML.                                                                                                                                                 |
| DOM event properties and `addEventListener`                                                                    | Click/change/keyboard/visibility/page lifecycle                                                            | React Native Pressable/TextInput events, navigation lifecycle, `AppState`, NetInfo; web keyboard events only in a web adapter.                                                                                                                                                               |
| `localStorage`                                                                                                 | Legacy recovery import only; active workspace is cloud-only                                                | Do not use as canonical data. Native secure session storage via `expo-secure-store`; workspace cache/queue via AsyncStorage with account-prefixed keys. On web, AsyncStorage uses its web storage adapter; verify persistence and large-payload behaviour in the Expo export before release. |
| `window.matchMedia('(prefers-color-scheme: dark)')`                                                            | System theme resolution and live theme changes                                                             | `useColorScheme()` on native; `matchMedia` in the Expo web adapter.                                                                                                                                                                                                                          |
| `window.location`, `location.href`, URL fragments                                                              | OAuth redirect and retry reload                                                                            | Native Google ID-token sign-in; web Supabase OAuth redirect with Expo Linking/deep-link handling.                                                                                                                                                                                            |
| `window.addEventListener('online'/'offline')`, `navigator`                                                     | Connectivity changes                                                                                       | `@react-native-community/netinfo`; browser online/offline events in web adapter.                                                                                                                                                                                                             |
| `document.visibilityState`, `visibilitychange`, `pagehide`, `beforeunload`                                     | Flush and timer pause/resume                                                                               | `AppState` and navigation/app lifecycle; web `visibilitychange` adapter. Persist timer timestamps and calculate elapsed time after resume.                                                                                                                                                   |
| `setInterval`, `setTimeout`, `clearInterval`                                                                   | Timer tick, debounce, UI refresh, toasts                                                                   | Timer display may schedule UI refresh but elapsed time must be computed from timestamps; debounce with managed async scheduling; native notification for completion.                                                                                                                         |
| `Blob`, `URL.createObjectURL`, anchor `.download`, `URL.revokeObjectURL`                                       | JSON backup download                                                                                       | Phone: `expo-file-system` + `expo-sharing`. Web: Blob/download adapter.                                                                                                                                                                                                                      |
| `FileReader`, HTML file input                                                                                  | Backup import                                                                                              | `expo-document-picker` + file-system read; web file picker adapter. Validate and preview before any write.                                                                                                                                                                                   |
| Service Worker `self`, `caches`, `clients`, `registration`                                                     | Retires legacy shell caches; handles Web Push display/click                                                | No service worker in native. Expo Notifications for local/device notifications. Expo web export may use PWA service worker only for installability/static shell, never cache private workspace without explicit design.                                                                      |
| Web Push `PushManager`, `pushManager.subscribe`, VAPID, `Notification`, `showNotification`, notification click | Device subscription and remote reminder delivery                                                           | `expo-notifications` local schedules. For server push, add Expo Push Tokens/FCM/APNs registration and a server-side dispatcher path; keep provider abstraction. Web keeps Web Push if needed.                                                                                                |
| `window.supabase` UMD global                                                                                   | Supabase JS browser bundle                                                                                 | Import `@supabase/supabase-js` with RN-safe storage adapter and platform-specific auth flow.                                                                                                                                                                                                 |
| `window.__lifeosChannel`, `window.__lifeosCloudLoaded`                                                         | Global sync channel/status flags                                                                           | Typed sync service/store state, lifecycle-managed channel subscription.                                                                                                                                                                                                                      |
| `document.activeElement`, focus trapping, `.focus()`                                                           | Modal and search keyboard accessibility                                                                    | Native focus/accessibility order and keyboard handling; web-specific focus management only in web shell.                                                                                                                                                                                     |
| `File`, `File.name`, `FileReader`                                                                              | Import filename and content                                                                                | DocumentPicker asset metadata and file-system read API.                                                                                                                                                                                                                                      |
| `createImageBitmap`, `Image`, `<canvas>`, `CanvasRenderingContext2D`, `toDataURL`                              | Resize/crop profile photos to a 256px JPEG data URL before saving the existing `preferences.picture` field | Use `expo-image-picker` and `expo-image-manipulator` behind a profile-photo adapter; preserve the current preference field/format unless a migration is separately approved.                                                                                                                 |
| `atob`, `Uint8Array`, `window.isSecureContext`                                                                 | Decode VAPID public key and check secure context before browser Web Push subscription                      | Keep only in the web-push adapter. Native local notifications do not use VAPID; an Expo Push/FCM path should use its own token registration and must not change the existing Web Push backend.                                                                                               |
| `URL` / date formatting / `Intl`                                                                               | Date/time display and URL parsing                                                                          | Platform-independent date helpers where possible; `Intl` is usable in JS runtime but test timezone-sensitive behaviour.                                                                                                                                                                      |

## 5. Design tokens and responsive identity

The user-requested native/web dark base is `#111315`; the reference CSS app canvas uses `#0c0e12`, while its web manifest declares `#111315`. The native token implementation follows the requested `#111315` base and keeps the original panel palette. Main surfaces: `#14171f`, `#1b1f2a`, `#222836`; text `#f6f8fb`; muted `#8b95a5`; default accent Antique Gold `#B89A62`; mint `#10b981`; font stack Plus Jakarta Sans then Inter. Base radius is 18px, small radius 10px. The native implementation should match the actual CSS palette, typography and component hierarchy rather than infer from the manifest alone.

Light theme base: background `#f8fafc`, panel `#ffffff`, secondary panel `#eef2f7`, tertiary `#e2e8f0`, text `#0f172a`, muted `#475569`, mint `#047857`. Light accent overrides are deliberately darkened for contrast. All eight accents are supported in both themes.

Responsive reference uses a left sidebar on desktop and bottom navigation on mobile (CSS breakpoint 760px). Native/web target requested by product owner is a persistent laptop sidebar at width >= ~900px and phone bottom tabs. Use one responsive component set and shared screens; choose a clear 900px layout breakpoint as a porting target, not a change to workspace semantics.

## 6. Existing tests and regression inventory

The repository test command is `npm test` (`node --test`); `jsdom` is the only declared development dependency. Tests cover:

- Boot/authenticated workspace load without boot-time reference errors.
- Sync record IDs, RPC response parsing, revision mismatch, concurrent independent inserts, later timestamp wins and tombstone deletion wins.
- Cloud-only storage and account-scoped legacy migration behaviour.
- Workspace boot order and study controller wiring.
- Date helpers, study duration/progress helpers, currency/time formatting.
- Task buckets and task rendering; habit scheduling/history; exam-scoped study subject/topic navigation; custom study activity; focus session logging.
- Finance cycle calculations, totals and editable rows; notes/library/calendar/projects/profile/search/modal/backup controller contracts.
- Theme/accent support, CSS cascade, CSP, no inline script, mobile touch/accessibility, PWA worker behaviour and push reminder schedule/authentication.

Port pure functions to TypeScript and preserve their observable results. Existing tests should be ported to Jest or Vitest; add native integration tests for auth state, local cache queue, realtime merge, and stale remote revision protection. Browser-specific markup/CSS assertions should become native component/accessibility tests rather than be copied verbatim.

## 7. Current feature-parity status

The original discovery checklist below was superseded by [PHASE_2_PARITY.md](PHASE_2_PARITY.md), which is the authoritative screen-by-screen implementation map and remaining completion gate.

As of 2026-12-06:

- [x] Native source implementations for the existing visible LifeOS areas: dashboard, tasks, habits, Goals, Study, Focus, Notes, Library, Finance, Calendar, Settings and Profile.
- [x] Typed data model and normalization for all 16 workspace collections, preferences and timer state; data-only `routines` and `projects` remain preserved.
- [x] Supabase auth/session adapters, account-scoped local cache, revision-aware sync, realtime update handling and offline-safe reconciliation are merged into `main`.
- [x] Global Search covers Tasks, Notes, Syllabus and Library and intentionally excludes Finance; search terms are carried into the destination section.
- [x] Latest automated CI passed Expo compatibility, app TypeScript, ESLint, 88 Vitest tests across 28 files and static Expo web export on `main` revision `6348a87` (GitHub Actions run [#81](https://github.com/uKg-gta/lifeos-app/actions/runs/47560998685)).
- [ ] Manual screen-by-screen verification on an Android device and laptop browser.
- [ ] Non-destructive comparison of all 16 collections and preferences against a safe existing-account/test-account snapshot.
- [ ] Real Google authentication, session restore, account switching, sign-out flush, realtime and offline multi-client verification.
- [ ] Backup export/import, merge/replace and rollback exercised on both web and native platforms.
- [ ] Focus timer suspension/resume verification; ongoing local notification and reminder lifecycle remains a Phase 4 item.
- [ ] Accessibility, keyboard, responsive layout and dynamic-font manual QA.
- [ ] EAS/APK build and distribution. These remain deliberately deferred until source parity and the applicable manual checks are complete.

The legacy three-day task-expiry filter is intentionally not reproduced yet: older overdue records remain visible in native until a data-preserving archival/retention rule is explicitly validated. See Known item 10 below.

## 8. Known items to verify during implementation (not permission to change backend)

1. `normalizeWorkspace()` intentionally resets `studyToday` and `studyWeek`; confirm native screens derive them from sessions exactly as the web app does.
2. `subjects` is a legacy/global string list while current syllabus subjects are exam-scoped. Preserve the exam-specific selector filter; do not display global subjects across exams.
3. `budgets` and `exams` do not receive IDs in normalization. Preserve their name-based identity unless evidence from the live payload establishes a different invariant.
4. **Goals/Projects naming and stale test mismatch (resolved):** the `projects` route ID and filename `projects-page.js` are legacy naming; the visible product screen is Goals and renders `workspace.goals`. The independent `workspace.projects` collection has no user-facing screen/CRUD in the checked-in reference. Product owner confirmed: preserve existing behaviour only, with no separate Projects screen. Keep the collection untouched. `tests/projects-page.test.js` currently expects a missing `renderProjectCards` method; treat that assertion as stale, and port tests for the actual `goalsPage`/`openGoal` behaviour rather than inventing a method or page.
5. The web focus timer currently uses an interval and pauses on page lifecycle events. Native implementation should instead use persisted timestamps and notifications, as requested.
6. The workspace currently contains `routines` and `projects` collections with no corresponding visible CRUD pages in this reference version. Their data must be preserved, but no new feature UI should be added.
7. The current browser app is online-only; native offline mode is a deliberate new capability and must not be allowed to overwrite a newer cloud revision.
8. Web Push schemas and cron dispatch are separate from workspace data. Native local notifications can ship without altering those tables/functions; server push token support may require a proposed schema/function change and must wait for approval.
9. `supabase/bootstrap.sql` is for a brand-new project only. Never run it against the existing LifeOS project. No schema or function changes are proposed in this discovery phase.
10. The current task rollover code filters out tasks whose due date is earlier than the three-day expiry cutoff (`due < today - 3 days`). This behaviour was observed in `app.js`; it is a potential data-loss edge case and must be covered by a parity test plus an explicit non-destructive validation plan before any test touches a live workspace.

## 9. Current Expo baseline checked 2026-12-05

The official Expo SDK reference currently identifies **Expo SDK 58.0.0** as the latest stable SDK (not a canary), with React Native 0.88, React 19.3.0, React Native Web 0.21.0, and minimum Node.js 22.13.x. The documented Expo Router version is `~58.0.34`; the documented `expo-sqlite` version is `~58.0.18`. Pin the compatible versions actually resolved by `npx expo install` and commit the lockfile. Sources: https://docs.expo.dev/versions/latest/ and https://docs.expo.dev/versions/latest/sdk/router/ and https://docs.expo.dev/versions/latest/sdk/sqlite/

Expo's current Google-auth guide lists `react-native-nitro-google-signin` (uses Android Credential Manager) and `@react-native-google-signin/google-signin` as supported native options. Prefer the Credential Manager-based current option after confirming its SDK 58 config plugin/API. Native Google sign-in requires a development build, not Expo Go. Supabase confirms that the Google ID token is exchanged through `supabase.auth.signInWithIdToken`. Sources: https://docs.expo.dev/guides/google-authentication/ and https://supabase.com/docs/guides/auth/social-sign-in/auth-google
