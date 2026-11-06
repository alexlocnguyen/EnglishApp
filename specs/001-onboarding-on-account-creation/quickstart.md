# Quickstart: One-Time Account Onboarding

## Prerequisites

- Start the app using the repository setup instructions in `README.md`.
- Configure the authentication backend as described in `backend/README.md`.
- Use an unused account for the new-account scenario and a separate existing account for
  returning-sign-in scenarios.

## Manual Scenarios

1. **New account**: Register with an unused account. Expected: after successful registration, the
   onboarding questionnaire appears.
2. **Complete onboarding**: Finish all onboarding questions. Expected: the app continues to its
   signed-in screen.
3. **Skip onboarding**: Register another unused account, skip onboarding, sign out, then sign in
   again. Expected: skip continues into the app, and the next sign-in does not show onboarding.
4. **Returning account**: Sign out and sign in with an existing account. Expected: the app opens
   its normal signed-in screen without onboarding questions.
5. **Authentication failure**: Attempt registration with an already-used email or sign in with
   invalid credentials. Expected: the authentication screen displays an error and does not advance
   into onboarding.
6. **Intentional roadmap change**: While signed in, use the profile's explicit roadmap-change
   action. Expected: the questionnaire may open as a user-requested edit, independent of automatic
   sign-in behavior.

## Expected Results

- Automatic onboarding occurs only after successful account creation.
- Completing or skipping it does not make it appear on a later sign-in.
- Returning sign-in and failed authentication do not enter automatic onboarding.
