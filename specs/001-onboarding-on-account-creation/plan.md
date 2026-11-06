# Implementation Plan: One-Time Account Onboarding

**Branch**: `001-onboarding-on-account-creation` | **Date**: 2026-11-04 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-onboarding-on-account-creation/spec.md`

## Summary

Present the onboarding questionnaire after successful account creation, and bypass it for
returning-account sign-in. Completing or skipping the questionnaire continues to the app. Keep
the existing user-initiated roadmap-change path distinct from automatic account onboarding.
Implement this through the existing authentication flow; no new account field or database
migration is needed because registration and sign-in are separate operations.

## Technical Context

**Language/Version**: TypeScript 6.0; Python 3.12 backend (no backend change planned)

**Primary Dependencies**: Expo SDK 57, React Native 0.86, Expo Router, existing `authService`

**Storage**: No new persistent storage. The feature branches on account creation versus sign-in;
onboarding answers remain optional and use the existing in-memory profile flow.

**Testing**: Manual account-creation, completion, skip, and returning-sign-in scenarios in
`quickstart.md`; no automated test tasks were requested.

**Target Platform**: Android, iOS, and web

**Project Type**: Expo mobile application with web target and Python/FastAPI backend

**Performance Goals**: Do not add a network request or perceptible delay to returning sign-in.

**Constraints**: Preserve existing Expo Router and authentication service boundaries. Failed
authentication must not advance to onboarding. An explicit roadmap-change action is not an
automatic account-creation prompt.

**Scale/Scope**: One authentication flow component and its home-screen integration; no API,
database, or dependency changes.

## Constitution Check

- **I. Mobile-First, Cross-Platform Experience**: Pass. Keep the current React Native flow and
  verify expected behavior on supported app targets.
- **II. User-Centered, Clear Learning Flows**: Pass. New accounts see setup once; returning
  learners continue directly after sign-in; skip remains available.
- **III. Security and Privacy by Default**: Pass. No authentication or authorization boundary
  changes; failed auth remains in the authentication flow.
- **IV. Reliable Data and Honest Product Behavior**: Pass. No new persistent field is introduced;
  the spec states that answers may remain incomplete when onboarding is skipped.
- **V. Maintainable Changes with Relevant Verification**: Pass. Use existing service and UI
  boundaries, avoid dependencies, and verify the specified account flows.

No constitution violations identified.

## Design Decisions

- Use the successful registration path as the automatic entry to onboarding and the successful
  sign-in path as the direct route into the signed-in app.
- Keep onboarding completion and skip as separate ways to leave the questionnaire, both leading
  to the app and neither causing automatic display on a later sign-in.
- Preserve explicit user-initiated roadmap changes as a separate action; they do not change the
  returning-sign-in behavior.
- Do not add a database column or preference flag. The feature concerns which authentication
  operation initiated the flow, not a new persisted account preference.

## Project Structure

### Documentation (this feature)

```text
specs/001-onboarding-on-account-creation/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── app/
│   └── index.tsx
├── components/
│   └── LoginOnboardingFlow.tsx
└── services/
    ├── auth-service.ts
    └── bff-auth.ts
```

**Structure Decision**: Keep the behavior in the existing `LoginOnboardingFlow` component and
home-screen integration. The auth service already distinguishes account registration from
sign-in, so this feature does not require new service modules, backend endpoints, or migrations.

## Complexity Tracking

No constitution violations or additional architectural complexity.
