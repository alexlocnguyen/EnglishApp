# Tasks: One-Time Account Onboarding

**Input**: Design documents from `specs/001-onboarding-on-account-creation/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`

**Tests**: No automated test tasks are included because none were requested. Manual verification
scenarios are listed in `quickstart.md`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Task can run in parallel without touching the same file or depending on incomplete work.
- **[Story]**: User story represented by the task.
- Task descriptions name the exact project file to change or review.

## Phase 1: Setup

**Purpose**: Project initialization and basic structure.

No project setup changes are required; the Expo app and authentication service already exist.

## Phase 2: Foundational

**Purpose**: Shared prerequisites for the user stories.

No shared infrastructure changes are required for this behavior.

## Phase 3: User Story 1 - Onboarding for a New Account (Priority: P1)

**Goal**: Show onboarding after successful account creation; allow completion or skip and do not
show it automatically again on later sign-ins.

**Independent Test**: Create an account, complete or skip onboarding, sign out, and sign in again.
Onboarding appears during account creation and is absent on the later sign-in.

### Implementation for User Story 1

- [ ] T001 [US1] Route successful account creation into onboarding and keep failed registration in authentication (FR-001, FR-005) in `src/components/LoginOnboardingFlow.tsx`.
- [ ] T002 [US1] Make completion and skip continue into the app without making onboarding reappear on later sign-ins (FR-002, FR-004) in `src/components/LoginOnboardingFlow.tsx`.

## Phase 4: User Story 2 - Direct Sign-In for a Returning Account (Priority: P1)

**Goal**: Let existing accounts sign in without entering new-account onboarding.

**Independent Test**: Sign in with an existing account and confirm the normal signed-in screen
appears without onboarding; verify a failed sign-in stays in authentication.

### Implementation for User Story 2

- [ ] T003 [US2] Route successful existing-account sign-in directly to the signed-in app without showing onboarding (FR-003, FR-005) in `src/components/LoginOnboardingFlow.tsx`.
- [ ] T004 [US2] Keep the explicit roadmap-change action separate from automatic sign-in onboarding in `src/app/index.tsx`.

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Validate all account flows and project quality gates.

- [ ] T005 Run the manual account-flow scenarios in `specs/001-onboarding-on-account-creation/quickstart.md`.
- [ ] T006 [P] Run `npm run lint` from `package.json` and `npx tsc --noEmit` using `tsconfig.json`; identify any pre-existing failures.

## Dependencies & Execution Order

### Phase Dependencies

- **Setup**: No changes required.
- **Foundational**: No changes required.
- **User Story 1**: Can proceed immediately.
- **User Story 2**: Follows US1 tasks that touch the same authentication flow component; its
  separate home-screen action can be reviewed independently.
- **Polish**: Depends on both user stories.

### User Story Dependencies

- **US1 (P1)**: No dependencies on other stories.
- **US2 (P1)**: Shares `LoginOnboardingFlow.tsx` with US1 and is sequenced after it; conceptually,
  the existing-account journey is independently verifiable.

### Parallel Opportunities

- T004 reviews `src/app/index.tsx` and may proceed in parallel with T001-T003 if the shared
  `LoginOnboardingFlow.tsx` behavior is not changed by that review.
- T006 is independent of the manual account-flow run after implementation is ready.

## Parallel Example: User Story 1

T001 and T002 both affect `src/components/LoginOnboardingFlow.tsx`, so execute them sequentially.

## Implementation Strategy

### MVP First

Complete US1 and US2; both behaviors are required for the requested onboarding policy. Then run
the manual quickstart scenarios and the repository lint/typecheck gates.

### Incremental Delivery

Implement and verify the new-account path first, then the returning-account path, then validate the
explicit roadmap-change action and overall app quality gates.

## Notes

- [P] means the task uses a different file and has no dependency on incomplete work.
- Story labels map directly to user stories in `spec.md`.
- Automated test tasks are omitted because the feature request did not ask for tests.
