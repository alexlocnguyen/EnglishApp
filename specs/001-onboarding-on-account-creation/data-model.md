# Data Model: One-Time Account Onboarding

This feature introduces no new persisted entities or schema changes.

## Existing Concepts

### Account

- Represents a learner identity.
- Relevant distinction for this feature: account creation versus sign-in to an existing account.
- The authentication service remains responsible for account operations and errors.

### Onboarding Responses

- Optional answers collected during the onboarding questionnaire.
- May be incomplete if the learner skips.
- Persistence of these responses is outside this feature's scope.

## Flow States

| Starting state | Action | Result |
|---|---|---|
| Visitor | Account creation succeeds | Show onboarding in the current account-creation flow |
| Visitor | Account creation fails | Remain in authentication; do not show onboarding |
| New account in onboarding | Complete or skip | Continue to the signed-in app |
| Existing account | Sign-in succeeds | Continue to the signed-in app without automatic onboarding |
| Existing account | Sign-in fails | Remain in authentication; do not show onboarding |
| Signed-in learner | Explicitly chooses roadmap change | May open the questionnaire by user request |
