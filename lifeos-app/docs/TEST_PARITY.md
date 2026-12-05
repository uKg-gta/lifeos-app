# Original web test parity

Source suite: `uKg-gta/Lifeos/tests/` on `main`. Native tests live under `tests/core/`, `tests/services/` and `tests/ui/`. WP5 screen-level render and interaction coverage is tracked below.

| Original test | Native destination | Status / reason |
|---|---|---|
| `task-page.test.js` | `tests/core/task-utils.test.ts` | Ported task buckets, search, priority filtering and ordering |
| `habit-page.test.js` | `tests/core/habit-utils.test.ts` | Ported schedule days, completion history, streak and 30-day statistics |
| `study-page.test.js` | `tests/core/study-utils.test.ts` | Ported study totals and syllabus progress; screen interactions are covered in WP5 |
| `study-utils.test.js` | `tests/core/date-format-study.test.ts`, `tests/core/study-utils.test.ts` | Ported formatting, progress text, session totals and weekly target |
| `study-target-correctness.test.js` | `tests/core/study-target-correctness.test.ts` | Ported daily/weekly target arithmetic and current-week boundaries |
| `study-target-location.test.js` | `tests/ui/study-target-location.test.tsx` | Ported and running: asserts the target editor is in Settings, not the Study screen |
| `finance-page.test.js` | `tests/core/finance-utils.test.ts` | Ported budget reset cycles, historical transaction filtering, usage and net worth |
| `focus-timer.test.js` | `tests/core/focus-utils.test.ts` | Ported timestamp-based elapsed time, countdown completion, custom activity logging, and pure start/pause/resume/reset/mode/preset/finish state transitions |
| `library-page.test.js` | `tests/core/library-utils.test.ts` | Ported title/author/type search, type/status filters and pinned ordering |
| `notes-page.test.js` | `tests/core/note-utils.test.ts` | Ported note search and pinned ordering |
| `projects-page.test.js` | `tests/core/goal-utils.test.ts` | The original route is the Goals screen. The old test's `renderProjectCards` expectation is stale; projects/routines remain data-only |
| `calendar-page.test.js` | `tests/core/calendar-utils.test.ts` | Ported Monday-first week, date navigation, priority ordering and completed task visibility |
| `entry-modal.test.js` | `tests/core/entry-validation.test.ts` | Ported task, note, transaction, study, habit, goal, resource and budget validation |
| `backup-ui.test.js` | `tests/core/backup-utils.test.ts` | Ported wrapped/legacy backup parsing, record counts and matching-ID merge updates |
| `legacy-migration.test.js` | Not applicable | The native app does not read browser localStorage. Existing account data remains in Supabase; no browser-storage migration is run |
| `profile-ui.test.js` | `tests/core/profile-utils.test.ts`, `tests/core/preferences.test.ts` | Ported profile text/greeting and preference normalization; avatar picker interactions are covered in WP5 |
| `search-ui.test.js` | `tests/core/search.test.ts` | Ported global search matching and result categories |
| `date-utils.test.js` | `tests/core/date-format-study.test.ts` | Ported local day keys, weekdays, add-days, Monday-first week, exam days and clock formatting |
| `format-utils.test.js` | `tests/core/date-format-study.test.ts` | Ported priority, duration, rupee and clock formatting |
| `accent-preferences.test.js` | `tests/core/preferences.test.ts` | Ported legacy accent aliases and supported accent preference normalization |
| `system-theme.test.js` | `tests/core/theme.test.ts` | Ported system/dark/light theme resolution |
| `push-notifications.test.js` | `tests/core/reminders.test.ts`, `tests/services/reminder-scheduler.test.ts` | Ported local reminder candidates, category switches, notification replacement, focus completion and serialized schedule/cancel behaviour; server push remains out of scope |
| `reliability.test.js` | `tests/core/sync-core.test.ts`, `tests/services/workspace-sync.test.ts` | Ported merge, revision, stale acknowledgement, tombstone and offline queue invariants |
| `mobile-accessibility.test.js` | `tests/ui/mobile-accessibility.test.tsx` | Ported and running: asserts accessible input labels and button/switch roles; physical touch-target, screen-reader and font-scaling checks remain manual |
| `modal-ui.test.js` | `tests/ui/native-ui.test.tsx` | Partial port: covers ActionButton, ChoiceField, SwitchRow and Sheet save/close interactions; web Escape-close and physical modal behavior remain manual |
| `app-boot.test.js` | Not applicable | Browser script boot order is not used by Expo Router |
| `cloud-only.test.js` | Not applicable; see `tests/services/workspace-sync.test.ts` | The old online-only runtime is intentionally replaced by the native offline queue; service tests cover the new contract |
| `csp.test.js` | Not applicable | Browser Content Security Policy does not govern the native app |
| `css-cascade.test.js` | Not applicable | Native styles are not resolved through a browser CSS cascade |
| `inline-styles.test.js` | Not applicable | Native components use React Native style objects |
| `light-theme-css.test.js` | Not applicable | Light theme is validated through theme tokens rather than CSS |
| `service-worker.test.js` | Not applicable | The Expo app does not use a browser service worker |

## Notes

- Core tests are deterministic and pass explicit dates/timestamps instead of depending on the machine clock.
- Focus timer state transitions are pure immutable functions in `src/core/focus-utils.ts`; the screen delegates timer changes to these helpers while retaining workspace persistence and the existing focus-completion notification flow.
- React Native Testing Library 14.1.1, Test Renderer 1.3.0 and vitest-native 0.14.0 now run the UI tests under the existing Vitest 4 toolchain. RNTL v14 render and event calls are awaited. These tests do not replace physical-device or screen-reader QA.
- Native backup merge now updates matching records and appends new records, matching the original web backup contract. It preserves existing unknown fields not overwritten by the imported record.

## WP4 data integrity

- `tests/core/workspace.test.ts` exercises all 16 persisted collections in one JSON serialize/reload/normalize fixture, including unknown fields on records, nested routine steps, goal subgoals/timeline entries, top-level workspace fields, timer extensions and sync tombstones.
- `tests/services/workspace-cache.test.ts` verifies account-keyed cache isolation, JSON roundtrips of unknown fields and rejection of malformed cache payloads.
- `tests/services/workspace-sync.test.ts` covers account switching with two independently cached users, tombstone hydration/merge/cloud persistence, failed-write queue retention and successful reconnect flush, in addition to the existing revision, Realtime and multi-device merge cases.
- Normalization validates known fields but spreads each incoming record before overriding those known fields, so additive server fields survive native reads and subsequent writes. No database schema, RPC, RLS policy or existing user data is changed.


## WP5 automated UI coverage

- `tests/ui/module-screen-interactions.test.tsx` mounts all 12 user-facing modules (Home, Tasks, Habits, Goals, Calendar, Study, Focus, Notes, Library, Finance, Settings and Profile) against a shared fixture containing representative records.
- The suite exercises task search/create/edit/complete/delete; habit create/edit/delete/check-in; goal create/edit/delete/sub-goal completion; note search/create/edit/pin/delete; resource filter/create/edit/status/pin/delete; study session create/delete; finance transaction creation; focus start/pause/resume/reset; calendar week navigation; dashboard task completion; profile preference saving; and a Settings dashboard-summary toggle.
- Existing `tests/ui/app-shell.test.tsx` covers Quick Add routes and theme preference updates. `tests/ui/native-ui.test.tsx` covers shared buttons, choice fields, sheets, switches and 44-point minimum control heights. `tests/ui/mobile-accessibility.test.tsx` covers basic accessible names and roles. `tests/ui/study-target-location.test.tsx` covers the study target editor location.
- The test fixture is deterministic in record shape but uses the current local date for date-sensitive screen calculations. UI tests run in the standard Vitest/RNTL environment; they are not a physical device test.
- Remaining WP5 limits: module-screen tests do not yet exhaust every edit/delete/filter/toggle permutation for every data type on every screen; Calendar and Focus do not expose the same CRUD/filter affordances as record-management screens. Dedicated responsive snapshots at 390px and 900px+, screen-level loading/empty/error assertions, and full screen-reader/device checks remain separate follow-up QA.

## WP6 polish and accessibility coverage

- Shared NativeUI controls retain React Native system font scaling alongside the app's explicit small/default/large typography preference.
- Multi-select choices announce checkbox roles and checked state; switches expose labels, descriptions and checked state; buttons and actionable record rows expose accessible names.
- Empty-state and metric summaries expose a single concise accessible text value. Sheet content exposes modal context and a semantic heading.
- App-shell quick actions and modal close controls have 44×44-point hit areas; sidebar items and phone navigation meet the 44-point minimum and expose accessible names/selection state.
- tests/ui/native-ui.test.tsx covers multi-select checkbox state, accessible empty states and actionable record rows. tests/ui/app-shell.test.tsx checks quick-action and phone-navigation target dimensions.
- Automated component tests do not validate actual TalkBack traversal, OS-level font scaling behavior, contrast under device display settings, physical hit areas, or real responsive layouts. These remain explicit manual QA gates in docs/QA.md.
- Loading and error handling is not yet uniform across all screens. The signed-out entry flow has a visible restore/loading state and retry affordance; several create/edit and backup/reminder workflows surface validation or operation failures, but there is no complete screen-by-screen loading/error-state matrix. Do not treat the presence of an EmptyState as proof of full state coverage.
