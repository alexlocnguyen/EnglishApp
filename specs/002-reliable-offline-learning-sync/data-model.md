# Data Model: Reliable Offline Learning Data Sync

## Client-side entities

### Sync operation

One durable, replayable learner change.

| Field | Meaning |
|---|---|
| `operation_id` | Stable client-generated identifier reused for every retry |
| `owner_user_id` | Authenticated account that created the change; nullable only for local guest data that is never queued for upload |
| `entity_type` | `practice_session`, `practice_message`, `session_feedback`, `recording`, `vocabulary`, `review_state`, or `lesson_progress` |
| `entity_id` | Stable client identifier for the affected entity |
| `parent_operation_id` | Optional dependency, such as a recording/message belonging to a session |
| `payload` | Latest serializable state required by the remote operation; secrets/tokens are excluded |
| `local_file_uri` | Optional app-managed URI for staged audio; file is retained until acknowledged |
| `status` | `waiting`, `syncing`, `synced`, or `needs_attention` |
| `attempt_count` | Number of delivery attempts |
| `next_attempt_at` | Earliest automatic retry time |
| `last_error_code` | Non-secret classification for UI/support; avoid storing raw credentials or audio contents |
| `created_at`, `updated_at`, `acknowledged_at` | Local timestamps for ordering and lifecycle |

Constraints:

- A queued operation with an owner can only be delivered while that same owner is active.
- `operation_id` remains unchanged through retries and app restarts.
- A newer unsent state for the same entity may replace/coalesce an older state operation, while immutable events (messages/recordings) remain distinct.
- A dependent child is not sent until required parent identifiers are acknowledged or resolvable.
- Marking an operation synced and recording its acknowledgement must be atomic with respect to local queue state.

### Staged recording

Audio payload kept in app-managed local file storage, referenced by a recording operation. It is removed only after the server confirms storage and the local reference has no remaining pending operation. Session metadata can reach `synced` while its recording child remains `waiting`/`needs_attention`.

## Server-side identity and idempotency

Remote learner rows retain their existing primary keys and foreign keys. Add a stable client operation identifier (or equivalent client entity identifier) for each replayable write, scoped by authenticated user. Enforce a unique constraint on `(user_id, client_operation_id)` or the appropriate stable entity key. A duplicate request returns the existing row/result and must not duplicate child rows.

For mutable state such as review status and lesson progress, use an upsert keyed by authenticated user and target entity so the latest learner state wins. For immutable practice messages and recordings, use unique client identifiers so repeated delivery is a no-op after the first commit.

Migration requirements:

- Add nullable client identifiers first where existing rows need backfill compatibility, then enforce uniqueness for non-null identifiers.
- Preserve current rows and API clients during rollout.
- Derive user ownership from validated authentication on the server; do not trust a client-supplied owner as authorization.
- Do not store authentication tokens in the outbox.

## State transitions

```text
waiting -> syncing -> synced
             |          (server acknowledgement)
             +-> waiting         (retryable failure/backoff)
             +-> needs_attention (non-retryable/user action required)
needs_attention -> waiting      (user requests retry or corrects the item)
```

Only server acknowledgement permits `synced`. Account mismatch pauses delivery without changing ownership. Failed audio does not roll back successful session/message synchronization.
