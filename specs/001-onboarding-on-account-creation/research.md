# Research: One-Time Account Onboarding

## Decisions

### Use the authentication action to distinguish new and returning accounts

- **Decision**: Start automatic onboarding only after account registration succeeds. Successful
  sign-in for an existing account bypasses it.
- **Rationale**: The existing authentication contract has separate register and login operations;
  the app does not need an additional account flag to distinguish the two journeys.
- **Alternatives considered**: Store an `onboarding_completed` flag in a profile or database.
  Rejected for this scope because the requirement controls the account-creation flow and does not
  request durable storage of survey answers or onboarding status.

### Keep completion and skip as terminal onboarding actions

- **Decision**: Completing or skipping onboarding both continue to the signed-in app. Subsequent
  sign-ins bypass the automatic onboarding flow.
- **Rationale**: The user explicitly asked that the onboarding screen not reappear at each login.
- **Alternatives considered**: Reopen onboarding until all answers are complete. Rejected because
  it would make skipping ineffective and repeat setup for the learner.

### Preserve intentional roadmap editing

- **Decision**: An explicit learner action to change the roadmap may reopen the questionnaire;
  this is distinct from automatic onboarding during sign-in.
- **Rationale**: The existing app presents a separate roadmap-change control in the profile.
- **Alternatives considered**: Remove all future access to the questionnaire. Rejected because it
  would remove an existing user-initiated capability outside the request's login concern.

## Open Questions

None for the stated feature scope.
