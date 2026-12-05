# Native and future server push notifications

## Current native implementation

The Expo Android app uses local scheduled notifications. The app calculates reminders from the signed-in account's already-synced workspace and schedules them on the device. It does not register Expo push tokens, call the existing push Edge Functions, or write to the push tables.

Local reminders are refreshed when the app starts, the account/workspace/study target changes, reminder settings are saved, the date changes, and the app returns to the foreground. The schedule is therefore based on the latest workspace snapshot available on that device. Changes made on another device while this phone is offline cannot cancel an already scheduled local notification until the phone reconnects and refreshes.

## Possible future server-push design (proposal only)

1. Register an Expo push token from the native app after notification permission is granted, associating it with the authenticated Supabase user and the app/device.
2. Store Expo tokens separately from browser Web Push subscriptions. The current `lifeos_push_subscriptions` rows contain browser endpoint, `p256dh`, and `auth` values; these are not Expo tokens.
3. Extend the existing `push-dispatch` Edge Function to send the same category decisions to both the current Web Push subscriptions and the Expo Push Service. Validate Expo receipts and remove invalid tokens.
4. Reuse the existing category preference and delivery-deduplication concepts, while defining explicit ownership, row-level security, token rotation, account sign-out cleanup, and delivery-log semantics for native devices.
5. Keep all Expo access tokens and service credentials server-side. Never embed them in the app or add service-role credentials to client configuration.

This proposal would require an explicitly reviewed database/RLS change and Edge Function deployment. It is not implemented here, and no schema, policy, RPC, or user data is changed by the native local-notification feature.

## Source discrepancies to resolve

- The original Settings help text says tasks, habits, and exams at 08:00 and study at 19:00. The original `push-dispatch` implementation actually checks tasks and study at 08:00, 15:00, and 22:00, and habits/exams at 08:00. Native scheduling follows the function.
- `docs/PUSH_NOTIFICATIONS.md` says reminders are subject to quiet hours, but the current dispatcher does not read or enforce quiet-hour fields. Native local reminders do not invent quiet-hour behaviour.
- The dispatcher decides whether a habit is complete from `doneDate` only, while the workspace also has a `history` array. Native local reminders treat either today's history entry or today's `doneDate` as complete to avoid a false reminder.
