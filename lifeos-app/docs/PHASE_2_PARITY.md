# Phase 2 — Existing LifeOS feature parity

**Canonical working branch:** `main`  
**Target repository:** `uKg-gta/lifeos-app`  
**Source of truth:** `uKg-gta/Lifeos` — `main`

The `main` branch contains the port of existing LifeOS workflows into Expo and React Native. It does not change the original repository, Supabase schema, Supabase policies, or existing account records. APK builds, EAS release work, and deployment are intentionally out of scope until feature parity and QA are complete.

## Feature implementation map

| Existing LifeOS area               | Native implementation         | Ported behaviour                                                                                                                                                                                                                                                        |
| ---------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                          | `app/(tabs)/home.tsx`         | Greeting, priority-weighted daily task completion, today-only tasks, scheduled habits/check-ins, study target progress, today's expense total and breakdown. The removed Upcoming Tasks dashboard panel is not reintroduced.                                            |
| Tasks                              | `app/(tabs)/tasks.tsx`        | Today, Upcoming, Overdue, Completed and No Date buckets; title/category search; priority filter; create/edit/complete/reopen/delete; due date, category and estimate.                                                                                                   |
| Habits                             | `app/(tabs)/habits.tsx`       | Daily or selected-weekday schedules, check-in/undo, edit/delete, streaks and 30-day scheduled completion statistics.                                                                                                                                                    |
| Goals (original `/projects` route) | `app/(tabs)/projects.tsx`     | Goal create/edit/delete, area, target date, status, description, sub-goals, progress and activity timeline. There is no additional Projects or Routines screen.                                                                                                         |
| Study                              | `app/(tabs)/study.tsx`        | Exam management, exam-scoped subjects/topics, topic status and revision count, manual sessions, custom activities, exam-filtered session history and daily target. Legacy Semester 5 subjects are restored without importing subjects already assigned to another exam. |
| Focus                              | `app/(tabs)/focus.tsx`        | Countdown/stopwatch, presets, start/pause/resume/reset/finish, timestamp-based elapsed time and optional exam/subject/topic/custom-activity session linkage. Ongoing native notifications and reminder lifecycle are deferred to Phase 4.                               |
| Notes                              | `app/(tabs)/notes.tsx`        | Create/edit/delete, title/body/category search and pin/unpin.                                                                                                                                                                                                           |
| Library                            | `app/(tabs)/library.tsx`      | Resource create/edit/delete, title/author/type search, status/type filters, rating, pinning, card/list layouts and status counts.                                                                                                                                       |
| Finance                            | `app/(tabs)/finance.tsx`      | Income/expense transactions, historical budget cycles, budget usage, assets, investments, liabilities, net worth, edit and delete. Existing category/type values remain selectable when editing.                                                                        |
| Calendar                           | `app/(tabs)/calendar.tsx`     | Monday-first weekly navigation and dated tasks.                                                                                                                                                                                                                         |
| Global search                      | `src/components/AppShell.tsx` | Searches tasks, notes, syllabus and library; selecting a result opens the corresponding section with the query applied. Finance remains outside global search.                                                                                                          |
| Settings                           | `app/(tabs)/settings.tsx`     | Theme, accent, density, font size, clock/date format, budget reset day, daily study target, dashboard summaries, module visibility, preference reset, workspace reset and JSON backup/restore.                                                                          |
| Profile                            | `app/(tabs)/profile.tsx`      | Display name, motto, avatar, picture selection/removal and sign-out after a confirmed cloud flush.                                                                                                                                                                      |

## Data and safety rules

- All workspace and preference writes go through the existing `workspaceSync` service.
- Existing workspace collections, including data-only `routines` and `projects`, remain part of the persisted workspace shape.
- No Supabase schema, RLS policy, RPC contract, or user data was changed as part of this port.
- Daily rollover normalizes relative task dates but does not delete overdue or completed tasks. The legacy web app applies a three-day expiry filter; native intentionally keeps older overdue records visible until a safe archive/retention policy and non-destructive parity test are approved.
- Legacy unscoped syllabus entries and subject-linked study sessions can be migrated to the first exam; custom activity sessions without a subject remain unlinked.
- Backup import accepts the wrapped and legacy workspace/data JSON forms. Restore makes a safety export first, previews the imported record counts, asks before merge/replace, and confirms the cloud save. A failed save restores the prior snapshot.
- Resetting the workspace is separately confirmed and attempts a cloud rollback if the reset save cannot be confirmed.

## Remaining completion gate before release readiness

- [x] GitHub Actions passes Expo compatibility, TypeScript, ESLint, all 88 Vitest tests across 28 files and Expo web export on `main` (run [#81](https://github.com/uKg-gta/lifeos-app/actions/runs/47560998685), revision `6348a87`).
- [ ] Run the app and manually walk through each screen and its create/edit/delete/filter/toggle flows.
- [ ] Compare all 16 workspace collections and preferences with a real existing account without editing or deleting its records.
- [ ] Verify auth, sign-out, account switching, offline cache, revision protection and realtime sync on multiple clients.
- [ ] Exercise backup export/import/merge/replace and reset rollback on web and native platforms.
- [ ] Test the focus timer while backgrounded and after app suspension/resume on a physical device.
- [ ] Validate mobile and laptop layouts, keyboard behaviour, accessibility and date/clock preferences.
- [ ] Resolve any differences found against the original LifeOS main branch.

**Do not start APK/EAS builds, releases or deployment until every applicable completion-gate item is checked and explicitly reviewed.**
