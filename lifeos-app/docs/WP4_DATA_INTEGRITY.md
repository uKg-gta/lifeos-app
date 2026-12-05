# WP4 data integrity

## Persistence contract

- The persisted workspace contains 16 collections: tasks, habits, routines, notes, sessions, syllabus, transactions, budgets, resources, goals, projects, investments, assets, liabilities, exams and subjects.
- Normalization sanitizes fields understood by the native app while retaining additive fields it does not understand. This applies to collection records, nested routine steps, goal subgoals and timeline entries, preferences, timer extensions and top-level workspace extensions.
- JSON cache serialization preserves the normalized snapshot, its base snapshot, server revision, update timestamp and pending-write marker.
- Cache keys are scoped to the authenticated user ID. Switching accounts hydrates only the new account's cache and stale Realtime callbacks are ignored.
- Deletions are represented by timestamped tombstones. Merge logic compares tombstone timestamps with record timestamps so an older remote edit cannot resurrect a newer deletion.
- Writes use the expected remote revision. Conflicts reload the latest remote snapshot, merge local and remote changes, then retry. Failed/offline writes remain marked pending until a later successful flush.

## Automated coverage

- `tests/core/workspace.test.ts`: full 16-collection JSON roundtrip and additive-field preservation, including nested records and sync metadata.
- `tests/core/sync-core.test.ts`: safe IDs, save-result validation, revision conflicts, concurrent additions, timestamp conflict resolution, tombstones and stale-cache protection.
- `tests/services/workspace-cache.test.ts`: cache serialization, unknown-field preservation, per-account keys and malformed-cache rejection.
- `tests/services/workspace-sync.test.ts`: cache/remote reconciliation, account isolation, tombstone persistence, failed queue retention, reconnect flush, stale Realtime callback rejection and stale RPC acknowledgement handling.

## Boundaries

This work changes only native TypeScript normalization, cache and tests. It does not alter the original web repository, Supabase schema, RPC definitions, RLS policies, secrets or existing user data. Physical multi-device/offline testing remains part of the device test plan.
