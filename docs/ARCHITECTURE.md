# Architecture and Implementation Status

This document records the agreed architecture and distinguishes implemented
modules from planned application features. Current implementation status is
summarized in the repository [README](../README.md).

## Overall architecture and responsibilities

The application is an Expo-managed JavaScript React Native app. It uses React
Navigation, with navigation definitions separated from screens. The dependency
flow is: screens and shared components present state and collect input;
application services validate and apply business rules; persistence modules
read and write local records. Shared context/providers and hooks may expose
state and reusable behavior to screens. Utility helpers should remain
independent of infrastructure.

- `src/navigation/`: navigation containers, navigators, and route definitions.
- `src/screens/`: screen-level presentation and interaction.
- `src/components/`: reusable interface elements.
- `src/services/`: application operations, business rules, ownership checks, and integrations.
- `src/database/`: persistence-specific storage and CRUD modules.
- `src/context/`, `src/hooks/`: shared state and reusable hooks.
- `src/constants/`, `src/utils/`: shared fixed values and infrastructure-independent helpers.
- `assets/images/`, `assets/fonts/`: static images and fonts.

## Startup flow

Currently, Expo loads `index.js`, which registers `App` via `registerRootComponent`. `App.js` provides safe-area context and the status bar, then mounts a React Navigation `NavigationContainer` around a native stack with Welcome, Login, and Register routes. This startup and navigation are implemented. Persisted session and user initialization are designed in [AUTHENTICATION_DESIGN.md](AUTHENTICATION_DESIGN.md) but are not implemented.

## React Navigation and role-aware navigation target

React Navigation remains the navigation library unless an explicit architecture decision changes it. Navigation setup and route definitions belong in `src/navigation/`; screens belong in `src/screens/`.

The target is to present account-entry routes while signed out and role-appropriate application routes after a user is identified. Regular users should reach only their personal task-management area. Administrators should reach user monitoring and aggregate statistics. Route visibility is a user-interface boundary, not a security boundary: application operations must also validate ownership and permissions. Neither target authentication nor role-aware navigation is implemented today.

## Roles and boundaries

There are two agreed roles: Administrator and regular User. A regular user may manage only their own tasks, personal categories, projects, and reminders. Global predefined system categories are shared and cannot be modified by regular users. An administrator may monitor registered users and view aggregate application statistics, but cannot view personal task details, impersonate users, or manage their tasks. These rules must be applied in application operations, not only by hiding screens.

## Services and persistence

Application services are responsible for input validation, business rules,
authorization/ownership checks, and coordinating persistence or integrations.
Screens should not contain storage-specific behavior. Persistence modules in
`src/database/` are responsible for storage access, record validation at the
persistence boundary, caller-supplied record IDs, and collection operations.
They must report failures to callers rather than silently swallowing them.

The approved initial storage is AsyncStorage, a local persistent key-value
store. The implemented persistence foundation and JSON collection repositories
cover Users, Categories, Projects, Tasks, and Reminders. They use shared
validation and structured errors, preserve the collection read-modify-save
pattern, and serialize same-key mutations in-process. Repositories do not
authorize users or coordinate business workflows spanning collections; those
responsibilities belong to application services, which are not yet
implemented. Startup initialization and domain collection seeding are also
not wired into the app. The detailed key and recovery design is in
[STORAGE_DESIGN.md](STORAGE_DESIGN.md); model and lifecycle rules are in
[DATA_MODEL.md](DATA_MODEL.md).

AsyncStorage is not a relational SQL database. It does not provide SQL
queries, relational constraints, database transactions, server authorization,
or cloud synchronization. AsyncStorage is declared as a dependency in
`package.json`.

## Domain entities and relationships

The entity validators and JSON collection repositories are implemented. The
following describes the approved domain model; application workflows are not
thereby considered complete:

- **User:** a locally represented account with an identifier and role (Administrator or regular User). Never store plaintext passwords. The proposed credential format and local authentication workflow are documented in [AUTHENTICATION_DESIGN.md](AUTHENTICATION_DESIGN.md); implementation remains future work.
- **Task:** belongs to exactly one user and one category, and may optionally belong to one project. Priority is Low, Medium, or High, defaulting to Medium. It may have a date-and-time deadline. Completion is retained in history. Deletion is recoverable through a trash/soft-delete approach.
- **Category:** either a global predefined system category or a personal category owned by its creator. Regular users cannot modify system categories.
- **Project:** a personal folder/project owned by one user; tasks can optionally reference it.
- **Reminder:** zero or more reminders can reference a task. A reminder may be presented in-app or scheduled as a local device notification.

Overdue is derived dynamically when a task is incomplete and its deadline has passed; it is not stored as a separate task status. Recurring tasks are outside the initial scope. OS notification permission and scheduling failures must be handled gracefully if local notifications are implemented.

Ownership relationships must be enforced in service operations: a user may read or change only their own personal records. Administrator aggregate reporting must not expose personal task details.

## Validation and error handling

Validate inputs at operation boundaries and before persisting records. Use stable identifiers, check ownership before reads or mutations, and handle asynchronous storage and device-integration errors explicitly. Surface actionable failures to the calling UI or a suitable error boundary; do not silently treat failed persistence as success. Cross-record consistency requires deliberate handling because key-value storage does not supply relational constraints or broad transactions.

## Local-first and security limitations

The initial design is offline-first and local-only, with no remote backend or cloud synchronization. Local role checks and locally stored data are not equivalent to server-enforced authorization. Device access and platform backup behavior affect data exposure. This design must not be described as production-grade authentication security. No plaintext passwords or secrets may be stored. A future backend or stronger threat model would require a separate architecture decision.

## M2-A design specifications

The M2-A design is recorded in:

- [DATA_MODEL.md](DATA_MODEL.md): entity fields, relationships, lifecycle,
  ownership, and deletion behavior.
- [STORAGE_DESIGN.md](STORAGE_DESIGN.md): AsyncStorage collection keys,
  repository contracts, read-modify-save operations, versioning, and errors.
- [AUTHENTICATION_DESIGN.md](AUTHENTICATION_DESIGN.md): registration, login,
  session, logout, first-administrator initialization, and navigation integration.
- [DECISIONS.md](DECISIONS.md): approved working decisions and pending academic
  validation.

These documents record design and lifecycle requirements. They do not imply
that authentication, service-layer task workflows, startup seeding, or
notification APIs are implemented in the current application.
