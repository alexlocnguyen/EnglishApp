<!--
Sync Impact Report
Version change: unratified template -> 1.0.0
Modified principles: initial constitution; no prior principles
Added sections: Product and Technical Constraints; Development Workflow and Quality Gates
Removed sections: none
Follow-up TODOs: confirm the original ratification date before treating this constitution as formally adopted
-->

# ElevateEnglish Constitution

## Core Principles

### I. Mobile-First, Cross-Platform Experience
Features MUST be designed for phone-sized screens and work consistently across supported Android, iOS, and web targets. UI and navigation MUST follow existing Expo and Expo Router patterns. Avoid unnecessary rendering, network, and asset costs that reduce responsiveness on mobile devices.

### II. User-Centered, Clear Learning Flows
Learning features MUST make the learner's next action clear, provide understandable feedback, and preserve progress through expected success and failure paths. Interfaces MUST respect the app's existing language, visual patterns, and accessibility needs. Requirements MUST describe user outcomes and acceptance behavior before implementation details.

### III. Security and Privacy by Default
Authentication and authorization MUST be enforced by the backend for protected operations; hiding a control in the interface is not an access control. Secrets MUST remain on trusted server-side configuration and MUST NOT be exposed through client bundles or committed environment files. Audio and learning data MUST only be sent to services needed for the requested feature, with collection and retention behavior documented.

### IV. Reliable Data and Honest Product Behavior
Features MUST use the repository's actual data sources and persistence behavior. Specifications and user-facing messages MUST distinguish local-device data from backend/database data. Data ownership, validation, and failure behavior MUST be explicit, and changes to shared data contracts MUST account for their callers and migration needs.

### V. Maintainable Changes with Relevant Verification
Code changes MUST follow existing project architecture, keep route screens in `src/app/` and reusable code outside it, and avoid adding dependencies without a clear need. Feature plans MUST identify how changed behavior will be verified. Add or run tests only when the user or approved feature scope requests it. TypeScript and lint checks MUST pass before completion, or any pre-existing failures MUST be identified clearly.

## Product and Technical Constraints

- The client uses Expo, React Native, and Expo Router. Before changing Expo, EAS, or React Native APIs, consult the documentation for the Expo major version in `package.json` and the applicable versioned reference.
- Use Expo-compatible package versions through `npx expo install`. The repository uses npm and `package-lock.json`; do not introduce another JavaScript package manager without an explicit project decision.
- Do not create or hand-edit generated `ios/` or `android/` directories. Configure native behavior through app configuration and supported config plugins.
- The backend is Python/FastAPI. Keep API transport, authentication, and domain behavior aligned with the existing service boundaries.
- Before source changes, read `.grapuco/config.json` and inspect the relevant Grapuco graph for callers and impact. After source changes, run `grapuco push` from the repository root.
- Keep secrets and local environment files out of Git. Update example configuration files when adding required settings.

## Development Workflow and Quality Gates

- For a new feature or substantial behavior change, create a user-focused specification, then a technical plan and ordered tasks before implementation. Clarify high-impact ambiguity and check consistency before coding.
- Inspect existing code and data flows before designing a change. Keep feature specifications and implementation artifacts aligned with the behavior intended to ship.
- Validate relevant behavior with focused tests, then run the repository's lint and TypeScript checks. Report failures that predate the change separately from failures introduced by it.
- Review the final diff for security, platform compatibility, unintended generated files, and alignment with the specification before considering work complete.

## Governance

This constitution defines project-wide engineering principles and MUST be considered alongside `AGENTS.md` and the repository documentation. If instructions conflict, follow the more specific applicable project or platform constraint and record material deviations in the feature plan.

Amendments MUST update this document and increment the version using semantic versioning: MAJOR for incompatible principle changes, MINOR for new principles or materially expanded requirements, and PATCH for clarifications that do not change obligations. Feature specifications and implementation reviews MUST identify relevant principles and document any justified exception.

**Version**: 1.0.0 | **Ratified**: TODO(RATIFICATION_DATE): confirm adoption date | **Last Amended**: 2026-11-04
