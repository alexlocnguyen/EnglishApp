# Quickstart: Reliable Offline Learning Data Sync

## Prerequisites

- Node/npm dependencies installed for the app; Python backend dependencies installed.
- A PostgreSQL database configured using the existing backend setup and environment variables.
- An authenticated test account and a development build/browser target supported by this repository.
- Read the Expo SDK 57 versioned documentation before selecting or changing Expo storage/connectivity APIs.

## Implementation walkthrough

1. Inspect current persistence and callers in `src/services/practice-history.ts`, `src/services/learning-api.ts`, recording/feedback screens, and the auth identity source.
2. Add the durable outbox abstraction and staged-file handling. Enqueue account-owned changes before network delivery.
3. Add backend idempotency keys and PostgreSQL constraints/migrations for supported writes. Verify the server derives ownership from authentication.
4. Add foreground retry/backoff and account-switch pausing. Keep non-retryable operations visible for user action.
5. Add per-item sync status and retry controls to relevant history, vocabulary, review, and progress UI.
6. Confirm pending local rows and audio are cleaned up only after acknowledgement and no longer needed by any pending operation.

## Manual acceptance walkthrough

1. Sign in as account A, disable backend connectivity, save a practice session with a recording, a vocabulary item, a review-state change, and lesson progress.
2. Confirm each change remains available locally and shows a waiting/pending state.
3. Force-close and reopen the app. Confirm pending data remains and no request runs under another signed-in account.
4. Sign in as account B and trigger retry. Confirm account A's queue remains paused and none of its data appears under B.
5. Return to account A, restore backend connectivity, and retry. Confirm all supported records appear remotely, status changes only after acknowledgement, and the recording remains pending if only its upload fails.
6. Simulate a committed response being lost, then retry. Confirm the remote database contains one logical copy of each operation.
7. Run `npx expo lint` and `npx tsc --noEmit` from the repository root. Run the focused manual walkthrough on supported targets.
