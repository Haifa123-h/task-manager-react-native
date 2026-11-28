# Architecture Decision Register

This register records the agreed working specification for the initial application. “Confirmed” means agreed for the working project specification; it does not imply instructor approval where validation is specifically outstanding.

## D1 — Expo-managed JavaScript application

- **Decision:** Continue with the existing Expo-managed React Native application written in JavaScript.
- **Reason:** This matches the current repository and project implementation.
- **Consequences / trade-offs:** Retain Expo's managed workflow and use SDK-compatible packages. Platform-specific behavior must be checked for Expo compatibility.
- **Status:** Confirmed.

## D2 — React Navigation native stack

- **Decision:** Keep React Navigation and its existing native-stack setup. Place navigation setup and route definitions in `src/navigation/` as the architecture is developed.
- **Reason:** React Navigation is already used by the application, and the agreed specification preserves it.
- **Consequences / trade-offs:** Route and role changes must follow React Navigation patterns; do not introduce Expo Router without an explicit architecture decision.
- **Status:** Confirmed.

## D3 — Local AsyncStorage JSON persistence

- **Decision:** Use AsyncStorage as the initial local, offline-first key-value persistence layer, with structured JSON and dedicated persistence modules using validated collection read-modify-save operations.
- **Reason:** This is the agreed working project specification and follows the course Lab 03 approach with stronger validation, error handling, identifiers, and ownership checks.
- **Consequences / trade-offs:** AsyncStorage is not relational SQL. It lacks SQL querying, relational constraints, server authorization, and cloud synchronization. Multi-record consistency and migration need explicit handling. AsyncStorage is not yet listed in `package.json` and is not implemented.
- **Status:** Confirmed for the working specification; requires instructor validation because the supplied formal design report differs.

## D4 — Monitor-only administrator permissions

- **Decision:** Administrators may monitor registered users and view aggregate application statistics. They may not see personal task details, impersonate users, or manage user tasks.
- **Reason:** This is the agreed privacy boundary for the working specification.
- **Consequences / trade-offs:** Administrator views and operations must remain aggregate and monitoring-focused. Local role checks alone do not provide server-enforced authorization.
- **Status:** Confirmed for the working specification; requires instructor validation because the supplied formal design report differs.

## D5 — Separate application operations from persistence

- **Decision:** Keep screen presentation, application operations/integrations, and persistence-specific code in their respective layers. Enforce ownership in application operations and validate inputs and async errors.
- **Reason:** This makes behavior easier to maintain and prevents screens from bypassing ownership or storage rules.
- **Consequences / trade-offs:** Adds module boundaries and some coordination, but centralizes business rules and error handling.
- **Status:** Confirmed.

## D6 — Personal ownership and global system categories

- **Decision:** Regular users own their tasks, personal categories, projects, and reminders. Each task has one owner and one category and may have one project. Predefined system categories are global and regular users cannot modify them.
- **Reason:** This defines consistent data ownership and shared classification behavior.
- **Consequences / trade-offs:** Ownership checks are required for every personal record operation; category rules must distinguish system from personal categories.
- **Status:** Confirmed.

## D7 — Task lifecycle and reminders

- **Decision:** Priority is Low, Medium, or High (default Medium); deadlines are optional date/time values; overdue is derived for incomplete tasks; completed tasks remain in history; deleted tasks are recoverable; tasks can have zero or more reminders. Recurring tasks are excluded from the initial scope.
- **Reason:** These rules specify the initial task lifecycle while avoiding duplicated derived state.
- **Consequences / trade-offs:** Overdue display depends on current time. Trash and completion history need explicit lifecycle handling. Local notification permission and OS scheduling can fail and must be handled gracefully.
- **Status:** Confirmed.

## D8 — Explicit difference from the formal design report

- **Decision:** Keep the current working specification visible as distinct from the supplied formal design report. In particular, the working specification selects AsyncStorage instead of SQLite and monitor-only administrator permissions instead of broader administrative access.
- **Reason:** The mismatch must not be silently reconciled or represented as if the formal report had already been updated or approved.
- **Consequences / trade-offs:** The project documents can consistently describe the working direction, but the final academic submission may need to align with an instructor-approved design. The formal design PDF is preserved and is not modified in this milestone.
- **Status:** Instructor confirmation required before final academic submission.

## Open Decisions and Academic Validation

### Confirmed working project decisions

The following decisions are confirmed for the working project specification, but are not evidence of instructor approval and are not claims that these features are implemented:

- Expo-managed React Native with JavaScript and React Navigation.
- Local-first JSON persistence using AsyncStorage, with dedicated persistence modules.
- Regular users own and manage their personal tasks, categories, projects, and reminders.
- Administrators have monitor-only access to registered-user monitoring and aggregate statistics; they do not view personal task details or manage user data.
- The task lifecycle, system and personal category rules, reminders, recoverable deletion, and security limits are as recorded in D5–D8 and the architecture documentation.

### Pending instructor approval or confirmation

- **AsyncStorage versus formal SQLite design:** The supplied formal design report specifies SQLite. The working specification uses AsyncStorage, which is key-value storage rather than relational SQL. The instructor must confirm whether AsyncStorage satisfies the course database requirement and whether this deviation is acceptable.
- **Administrator permissions versus formal design:** The formal design grants administrators broader permissions, including account/category management and application-wide task views. The working specification limits administrators to monitoring registered users and aggregate statistics. The instructor must confirm acceptance of this permission change.
- **Accepted database approach:** Obtain explicit instructor confirmation of the database approach before treating the academic database requirement as settled or making a final academic submission.
- **Other deviations and remaining implementation choices:** Review any other differences between the working specification and formal design with the instructor where course acceptance is affected. Technical details not fixed by D1–D8—such as exact AsyncStorage record shapes, migration strategy, and notification scheduling behavior—remain implementation decisions to define before those features are built.

No instructor approval is currently recorded in this register. Until validation is received, the decisions above remain the working project direction and the formal design remains a separate historical reference.
