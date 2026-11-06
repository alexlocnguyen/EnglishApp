# Implementation Plan: Reliable Offline Learning Data Sync

**Branch**: `002-reliable-offline-learning-sync` | **Date**: 2026-11-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-reliable-offline-learning-sync/spec.md`

## Summary

Persist learner changes in an account-scoped local outbox before network requests; replay them safely with server-side idempotency, retain recording files until upload acknowledgement, and expose honest per-item sync status and retry. Reuse the existing FastAPI/PostgreSQL learning API and local history flows, extending them where retries are not currently safe.

## Technical Context

**Language/Version**: TypeScript 6.0.3; Python 3.12 (backend runtime target to confirm against deployment)
**Primary Dependencies**: Expo SDK 57, React Native 0.86.3, Expo Router 57, AsyncStorage 2.2.0; FastAPI, psycopg 3
**Storage**: Existing AsyncStorage/local files on device; existing PostgreSQL schema remotely. Plan a durable transactional outbox and staged recording storage. Select the concrete client storage API only after confirming its compatibility and persistence guarantees in Expo SDK 57 documentation.
**Testing**: Existing Jest/jest-expo and backend HTTP stack; implementation must include focused verification as requested by project quality gates. This spec does not require adding automated test files.
**Target Platform**: Android, iOS, and web targets supported by the app; foreground retry is guaranteed, OS-scheduled background work is not.
**Project Type**: Expo mobile application with FastAPI backend
**Performance Goals**: Meet SC-003; avoid blocking local learner actions on network requests and avoid replaying already acknowledged operations.
**Constraints**: Account isolation; idempotent retries across lost responses; staged audio retained until acknowledged; offline local data remains usable; SDK 57 compatibility must be verified before selecting Expo APIs.
**Scale/Scope**: Existing learner accounts and PostgreSQL service; practice sessions/messages/feedback/recordings, vocabulary, review state, and lesson progress only.

## Constitution Check

- Mobile-first and cross-platform: PASS. Local-first operations work without waiting on network; storage implementation must support the app's targets.
- Clear and honest learning flows: PASS. UI exposes waiting/syncing/synced/attention states and recording partial completion.
- Security and privacy: PASS WITH DESIGN GATE. Outbox entries are account-scoped; account identity is revalidated before upload; guest data is excluded. Confirm local sensitive-data handling and backend ownership checks during implementation.
- Reliable data and truthful persistence: PASS. Acknowledgements govern synced state; server writes are idempotent; local payloads/files survive transient failures.
- Maintainable changes and verification: PASS. Extend current services and API boundaries; verify with focused flows and required lint/typecheck.

Recheck after design: no known exception to constitution principles. The unresolved constitution ratification-date placeholder is governance metadata, not a feature design exception.

## Project Structure

### Documentation (this feature)

```text
specs/002-reliable-offline-learning-sync/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── services/
│   ├── practice-history.ts       # local-first practice history integration
│   ├── learning-api.ts           # remote learning API calls
│   ├── [new sync outbox/service] # durable queue, replay, retry, status
│   └── [new sync storage module] # transactional queue persistence abstraction
├── app/                          # learner screens and sync status/retry UI
└── components/                   # reusable sync status presentation
backend/
├── learning_api.py               # authenticated idempotent endpoints
└── sql/postgres_schema.sql       # keys/constraints needed for replay safety
```

**Structure Decision**: Keep client orchestration in `src/services/`, UI in Expo Router screens and reusable components, and remote validation/idempotency in the existing FastAPI module and PostgreSQL schema. Exact new filenames are finalized after inspecting current callers during implementation.

## Complexity Tracking

No constitution violations. The outbox and idempotency work are required by the specified durability and no-duplicate outcomes; a best-effort in-memory retry is insufficient after force-close.
