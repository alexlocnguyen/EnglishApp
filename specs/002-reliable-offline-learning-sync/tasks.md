# Tasks: Reliable Offline Learning Data Sync

**Input**: Design documents in `specs/002-reliable-offline-learning-sync/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`

**Tests**: No automated test implementation tasks are included; the user has not requested new tests. The tasks include manual acceptance verification and required project lint/typecheck commands.

## Phase 1: Foundation

**Purpose**: Verify platform constraints and establish durable account-scoped persistence and server idempotency before feature flows depend on them.

- [ ] T001 [P] Confirm Expo SDK 57 documentation and select a durable store/file staging approach in `src/services/` that supports iOS, Android, and web; record the decision in `specs/002-reliable-offline-learning-sync/research.md`.
- [ ] T002 Inspect auth identity, current persistence callers, and endpoint ownership in `src/services/practice-history.ts`, `src/services/learning-api.ts`, `src/app/TrangPhanHoi.tsx`, and `backend/learning_api.py`; document any path deviations in `specs/002-reliable-offline-learning-sync/plan.md`.
- [ ] T003 Implement the durable sync-operation store and account-scoped queue types in `src/services/` using the selected SDK 57-compatible persistence mechanism.
- [ ] T004 Add safe PostgreSQL migration changes in `backend/sql/postgres_schema.sql` for stable client operation identifiers and uniqueness needed to make retries idempotent, preserving existing rows.
- [ ] T005 Add shared server-side operation-key validation and authenticated user ownership enforcement in `backend/learning_api.py`.

## Phase 2: User Story 1 - Keep Practice Data and Sync It Later (Priority: P1)

**Goal**: Sessions and child messages, feedback, and recordings survive outages and safely synchronize later.

**Independent Test**: Follow the US1 offline/restart/restore flow in `specs/002-reliable-offline-learning-sync/spec.md`.

- [ ] T006 [US1] Enqueue practice session and message/feedback changes before remote calls in `src/services/practice-history.ts` and `src/services/learning-api.ts`.
- [ ] T007 [US1] Make session, message, and feedback endpoint writes idempotent by authenticated user and stable client identifier in `backend/learning_api.py` and `backend/sql/postgres_schema.sql`.
- [ ] T008 [US1] Stage recording files locally and enqueue recording uploads with stable identifiers in `src/app/TrangPhanHoi.tsx` and the new recording/sync service under `src/services/`.
- [ ] T009 [US1] Implement dependency-aware replay, acknowledgement persistence, retry/backoff, and cleanup only after acknowledgement in the sync service under `src/services/`.
- [ ] T010 [US1] Verify session and child data survive force-close, retry after service recovery, and remain single-copy after a simulated lost response using the acceptance walkthrough in `specs/002-reliable-offline-learning-sync/quickstart.md`.

## Phase 3: User Story 2 - Sync Other Learner Changes (Priority: P2)

**Goal**: Vocabulary, review state, and lesson progress are retained locally and latest state wins remotely.

**Independent Test**: Make each supported change offline, restore service, and confirm one remote latest state per item.

- [ ] T011 [US2] Route saved vocabulary writes through the durable outbox in `src/services/learning-api.ts` and the local vocabulary persistence service.
- [ ] T012 [US2] Make vocabulary writes replay-safe with authenticated-user-scoped client identifiers in `backend/learning_api.py` and `backend/sql/postgres_schema.sql`.
- [ ] T013 [US2] Enqueue review-card and lesson-progress mutations with coalescing for latest state in the relevant services under `src/services/`.
- [ ] T014 [US2] Implement idempotent/upsert handling for review state and lesson progress in `backend/learning_api.py` and `backend/sql/postgres_schema.sql`.
- [ ] T015 [US2] Verify offline retention and latest-state synchronization for vocabulary, review state, and lesson progress using `specs/002-reliable-offline-learning-sync/quickstart.md`.

## Phase 4: User Story 3 - Understand and Retry Sync Status (Priority: P2)

**Goal**: Learners can see honest sync state and explicitly retry pending work.

**Independent Test**: Cause a failure, inspect visible state, restore service, retry, and confirm state changes only after acknowledgement.

- [ ] T016 [US3] Expose per-operation status and retry actions from the sync service in a reusable module under `src/services/`.
- [ ] T017 [US3] Display waiting/syncing/synced/needs-attention status and a retry action for practice history in the relevant screen under `src/app/` and reusable UI under `src/components/`.
- [ ] T018 [US3] Display pending status and retry affordance for vocabulary, review, and lesson progress in their existing screens under `src/app/` and `src/components/`.
- [ ] T019 [US3] Show recording upload state independently from synchronized session text and preserve the staged file until acknowledgement in the practice-history UI under `src/app/`.
- [ ] T020 [US3] Pause replay on sign-out/account mismatch and resume only when the owning account is active in the auth integration and sync service under `src/services/`.
- [ ] T021 [US3] Verify account switching never uploads queued data to another account and verify manual retry/status behavior using `specs/002-reliable-offline-learning-sync/quickstart.md`.

## Phase 5: Integration and Quality

**Purpose**: Validate the full supported scope and repository quality gates.

- [ ] T022 Run the full manual acceptance walkthrough and reconcile any behavior gaps with `specs/002-reliable-offline-learning-sync/spec.md` and `quickstart.md`.
- [ ] T023 Run `npx expo lint` and `npx tsc --noEmit`; resolve introduced failures and report any pre-existing failures.
- [ ] T024 Review migration compatibility, local cleanup rules, account isolation, and user-facing sync wording across `backend/sql/postgres_schema.sql`, `backend/learning_api.py`, and relevant `src/` modules.
