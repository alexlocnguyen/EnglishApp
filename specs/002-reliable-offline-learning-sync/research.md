# Research: Reliable Offline Learning Data Sync

## Current behavior found in the repository

- `src/services/practice-history.ts` stores practice history locally and attempts remote session sync, but the current best-effort path can swallow a failure. This does not provide a durable retry record.
- `src/services/learning-api.ts` supports local-first vocabulary/progress-related flows, with some remote failures treated as non-blocking. This behavior should be routed through a shared pending-operation mechanism.
- `src/app/TrangPhanHoi.tsx` attempts recording and pronunciation feedback uploads; failed uploads currently do not consistently surface a durable pending state.
- `backend/learning_api.py` already handles practice sessions using a client session identifier, which provides a starting point for idempotent session replay. Other writes need equivalent replay protection.
- `backend/sql/postgres_schema.sql` contains the existing destination tables. Preserve these tables and add only the constraints/columns needed to deduplicate retries and track stable client identifiers.

## Decisions

### 1. Use a durable local outbox, not retry-only network calls

**Decision**: Save each supported change and its sync metadata durably before attempting remote delivery. The queue is account-scoped, ordered where parent/child dependencies require it, and retained until the backend acknowledges the operation.

**Rationale**: An in-memory retry or swallowed promise rejection cannot recover after a force-close. Existing AsyncStorage is present, but a multi-record queue with atomic claim/update behavior may need a transactional store. Confirm an Expo SDK 57-compatible persistence option and its web behavior from versioned Expo documentation before implementation; keep the outbox behind a small service interface so the choice is isolated.

### 2. Make each server write replay-safe

**Decision**: Generate a stable client operation identifier at local save time and send it on every retry. Enforce uniqueness on the backend for the owning user plus operation identifier, and make duplicate requests return the original result. Retain the existing stable session ID pattern and extend equivalent protection to session children, vocabulary, recording metadata, review state, and lesson progress.

**Rationale**: The client cannot tell whether a timed-out request committed. Client-only deduplication cannot prevent duplicate PostgreSQL rows after a lost response.

### 3. Treat audio as a separately acknowledged child operation

**Decision**: Stage recording files locally and keep their queue entries until upload acknowledgement. Session text/messages/feedback can synchronize independently. Show a partial/pending recording status if the remaining upload fails.

**Rationale**: The current recording failure path can lose the only reference to the local file while other session data succeeds. Separating operations allows useful history to sync while preserving the audio for retry.

### 4. Scope queued work to the creating account

**Decision**: Store the authenticated account identifier on each queued operation. Before sending, require the active identity to match; on sign-out/account switch, pause the previous account's queue. Never attach anonymous work to an account implicitly.

**Rationale**: Prevents cross-account disclosure and follows the feature's guest-data assumption.

### 5. Retry in foreground and provide explicit retry

**Decision**: Retry with bounded exponential backoff when the app is active and after connectivity/backend availability returns; provide a user-triggered retry. Do not promise guaranteed OS background execution.

**Rationale**: This is predictable across Android, iOS, and web without relying on platform-specific background scheduling guarantees.

### 6. Surface state rather than suppressing failures

**Decision**: Keep local save success distinct from remote sync status. Show waiting, syncing, synchronized, or needs-attention states; retryable failures remain queued and have a user-visible retry path.

**Rationale**: A learner must not interpret a local write as a confirmed remote backup.

## Alternatives considered

- **Keep current best-effort requests and retry on next screen load**: rejected because failures are not durable and some screens swallow errors.
- **Retry the whole session as a single opaque request**: rejected because recording upload may fail independently and child operations need stable idempotency.
- **Move all learning data to a new server schema**: rejected; existing PostgreSQL tables and endpoints are the intended destination. Incremental migrations should preserve existing data.
- **Promise background sync while the app is suspended**: rejected because execution is controlled by the operating system and differs across platforms.

## Documentation / implementation research gate

Before any Expo/React Native storage or connectivity API changes, read `package.json` for the installed SDK major (57) and consult `https://docs.expo.dev/versions/v57.0.0/` plus `https://docs.expo.dev/llms.txt`. Choose and verify a persistence solution that supports all enabled targets and survives process termination. This plan intentionally does not assume an API name or add a dependency before that check.
