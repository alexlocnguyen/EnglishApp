# Feature Specification: One-Time Account Onboarding

**Feature Branch**: `001-onboarding-on-account-creation`

**Created**: 2026-11-04

**Status**: Draft

**Input**: User description: "chỉ hiển thị onboarding một lần khi tạo tài khoản"

## User Scenarios & Testing

### User Story 1 - Onboarding for a New Account (Priority: P1)

When a learner successfully creates a new account, the app presents the onboarding questionnaire in that account-creation flow. The learner may finish it or skip it and continue into the app. Signing in again later does not present the questionnaire again.

**Why this priority**: The questionnaire personalizes the first learning experience, while avoiding repeated setup for returning learners.

**Independent Test**: Create a new account, complete or skip onboarding, sign out, and sign in again. The onboarding questionnaire appears during account creation and is absent on the later sign-in.

**Acceptance Scenarios**:

1. **Given** a visitor who does not have an account, **When** account creation succeeds, **Then** the onboarding questionnaire is presented in the current flow.
2. **Given** a newly created account in onboarding, **When** the learner completes the questionnaire, **Then** the learner continues into the app.
3. **Given** a newly created account in onboarding, **When** the learner skips the questionnaire, **Then** the learner continues into the app and the questionnaire is not presented on a later sign-in.

### User Story 2 - Direct Sign-In for a Returning Account (Priority: P1)

A returning learner signs in and continues into the app without seeing account-creation onboarding.

**Why this priority**: Returning learners need a direct sign-in flow and should not repeat new-account setup.

**Independent Test**: Sign in with an existing account and confirm that the app reaches its normal signed-in screen without showing onboarding questions.

**Acceptance Scenarios**:

1. **Given** an existing account, **When** the learner signs in successfully, **Then** the app continues to its normal signed-in screen without presenting onboarding.
2. **Given** an existing account, **When** sign-in fails, **Then** the learner remains in the authentication flow and sees an error without being shown onboarding.

### Edge Cases

- If account creation fails, onboarding does not begin and the visitor can correct the authentication details.
- If a learner skips onboarding at any question, the app continues without requiring the remaining answers.
- If the app is closed after successful account creation, a later sign-in follows the returning-account path and does not restart onboarding.

## Requirements

### Functional Requirements

- **FR-001**: The app MUST present onboarding after a new account is successfully created.
- **FR-002**: The app MUST allow a new learner to complete or skip onboarding and continue into the app.
- **FR-003**: The app MUST bypass onboarding when an existing account signs in successfully.
- **FR-004**: Completing or skipping onboarding MUST NOT cause onboarding to appear during later sign-ins for that account.
- **FR-005**: Failed account creation or failed sign-in MUST NOT advance the user into onboarding.

### Key Entities

- **Account**: A learner identity that is either being created or already exists when authentication begins.
- **Onboarding responses**: Optional answers a new learner provides during the first account-creation flow; skipping may leave them incomplete.

## Success Criteria

### Measurable Outcomes

- **SC-001**: In every successful new-account flow, onboarding is presented once before the learner continues into the app.
- **SC-002**: In every successful existing-account sign-in, onboarding is not presented.
- **SC-003**: After completing or skipping onboarding, onboarding remains absent across at least three subsequent sign-in sessions for the same account.
- **SC-004**: Failed account creation and failed sign-in leave the user in authentication and do not present onboarding.

## Assumptions

- "Once" means the questionnaire is part of the successful account-creation flow; completing or skipping it does not make it eligible to appear on a later sign-in.
- The current product's supported account-creation method is the one covered by this feature; adding other identity providers is outside this scope.
- Onboarding answers may be incomplete when the learner skips; requiring completion is outside this scope.
- An explicit user action to change a learning roadmap is separate from automatic account-creation onboarding and may intentionally reopen its questionnaire.
