# Feature Specification: Reliable Offline Learning Data Sync

**Feature Branch**: `002-reliable-offline-learning-sync`

**Created**: 2026-11-04

**Status**: Draft

**Input**: User description: "Đồng bộ offline đáng tin cậy"

## User Scenarios & Testing

### User Story 1 - Keep Practice Data and Sync It Later (Priority: P1)

An authenticated learner can finish a practice session while the backend or PostgreSQL is
temporarily unavailable. The app keeps the session and its related messages, feedback, and
recording data on the device, then sends the pending changes when the same account can reconnect.

**Why this priority**: Practice history is central to the app. A temporary outage must not erase a
completed session or require the learner to repeat it.

**Independent Test**: Sign in, finish a session while the backend cannot save it, force-close and
reopen the app, restore the backend, and confirm the session and related data appear in the
account's remote history without duplicates.

**Acceptance Scenarios**:

1. **Given** an authenticated learner and an unavailable backend, **When** a practice session is
   saved, **Then** it remains available in local history and is marked as waiting to sync.
2. **Given** a pending session and an app restart, **When** the same account signs in and the
   backend becomes available, **Then** the app retries the session and its related data without
   creating duplicate records.
3. **Given** the backend commits a session but the response is lost, **When** the app retries,
   **Then** the remote history still contains only one copy of that session and its child records.

### User Story 2 - Sync Other Learner Changes (Priority: P2)

A learner can save vocabulary, mark a review card as reviewed, or complete a lesson while the
backend is unavailable. The app retains the latest change and synchronizes it when service returns.

**Why this priority**: Learner progress and saved study material need the same resilience as
practice history.

**Independent Test**: Make each supported learner change while the backend is unavailable, restore
the backend, and confirm each change appears remotely once with its latest state.

**Acceptance Scenarios**:

1. **Given** the backend is unavailable, **When** a learner saves a vocabulary item, **Then** the
   item remains in the local collection and is queued for synchronization.
2. **Given** a pending review or lesson-progress change, **When** the same account reconnects,
   **Then** the remote state reflects the latest learner action without duplicate records.

### User Story 3 - Understand and Retry Sync Status (Priority: P2)

A learner can tell whether their learning data is waiting, syncing, synchronized, or needs
attention, and can request another attempt when a change remains pending.

**Why this priority**: Clear status prevents learners from mistaking a local save for a completed
remote backup and gives them a way to recover from persistent errors.

**Independent Test**: Cause a sync failure, confirm the learner can identify the pending item and
its state, restore service, request a retry, and see the item become synchronized.

**Acceptance Scenarios**:

1. **Given** a local change that has not been acknowledged by the backend, **When** the learner
   views its history or collection, **Then** its pending or failed sync state is visible.
2. **Given** a pending or failed change and a reachable backend, **When** the learner requests a
   retry, **Then** the app retries and shows synchronized only after receiving confirmation.

### Edge Cases

- The app is force-closed after saving locally but before the backend acknowledges the change.
- The backend commits a change but the response is lost, causing a retry of an already-committed
  operation.
- An account signs out or another account signs in while the first account has pending changes.
- A learner edits the same item several times before it synchronizes; the latest state must win.
- A recording cannot be uploaded even though its practice transcript and feedback can be saved.
- The backend remains unavailable across multiple app launches; local data must remain usable.

## Requirements

### Functional Requirements

- **FR-001**: The app MUST save supported learner changes locally before attempting remote
  synchronization.
- **FR-002**: Pending changes MUST survive app force-close and restart while the app's local data
  remains installed.
- **FR-003**: The app MUST automatically retry pending changes when network and backend access
  return while the app is active, and MUST provide a user-requested retry.
- **FR-004**: A change MUST be shown as synchronized only after the backend acknowledges it.
- **FR-005**: Replaying the same pending change MUST NOT create duplicate sessions, messages,
  recordings, vocabulary links, review states, or lesson-progress records.
- **FR-006**: When an item changes again before synchronization, the latest learner action MUST be
  the state sent to the backend.
- **FR-007**: Pending changes MUST remain associated with the account that created them and MUST
  never be uploaded under a different signed-in account.
- **FR-008**: Data created while the learner is signed out MUST remain local and MUST NOT be
  silently assigned to an account at a later sign-in.
- **FR-009**: Supported learner data MUST include practice sessions and their messages, feedback,
  and recordings; saved vocabulary; review-card state; and lesson progress.
- **FR-010**: A failed remote save MUST NOT block the learner from using the locally saved data.
- **FR-011**: If a recording cannot be synchronized, the app MUST retain its local recording while
  continuing to synchronize other session data and MUST make the incomplete recording status
  visible.

### Key Entities

- **Learner change**: A user-owned update to a practice session, recording, vocabulary item, review
  state, or lesson progress.
- **Pending synchronization**: A locally retained learner change awaiting backend acknowledgement,
  including its owning account and latest state.
- **Synchronization status**: The learner-visible state of a change: waiting, syncing,
  synchronized, or needs attention.

## Success Criteria

### Measurable Outcomes

- **SC-001**: 100% of pending learner changes remain available after an app force-close and restart
  while the app's local data remains installed.
- **SC-002**: After service returns, retrying a pending session three times results in exactly one
  remote session and one set of related records.
- **SC-003**: At least 95% of pending changes synchronize within 60 seconds after network and
  backend access return while the app is active and the learner is signed in to the owning account.
- **SC-004**: In account-switch scenarios, 100% of pending changes are either synchronized under
  their owning account or remain pending; none appear under another account.
- **SC-005**: Every unsynchronized change displays a non-synchronized status until the backend
  acknowledges it.

## Assumptions

- The app remains installed and its local data has not been cleared; recovery after reinstall or
  explicit data deletion is outside this feature.
- Only changes made while signed in are eligible for automatic account synchronization. Guest
  data remains local; importing it into an account is outside this scope.
- Automatic retry is expected while the app is active or when it returns to the foreground;
  guaranteed background execution while the operating system suspends the app is outside scope.
- Course catalog content, account roles, authentication sessions, notifications, and reminder
  settings are outside the synchronization scope for this feature.
- The existing PostgreSQL tables and authenticated learning API remain the remote destination;
  required schema changes will be determined during planning.
