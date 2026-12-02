# TaskManagerRN

TaskManagerRN is an Expo-managed React Native mobile application for organizing personal tasks. It is being developed in JavaScript with React Navigation. The current application contains Welcome, Login, and Register interface prototypes; authentication and task workflows are not functional yet.

## Objectives and agreed scope

The initial product is an offline-first task manager. It is intended to support personal task organization, categories, projects, deadlines, reminders, task history, and a limited administrator overview. Data is intended to remain on the device in the initial version. There is no remote backend or cloud synchronization in the agreed scope.

The agreed persistence direction is AsyncStorage with JSON records and dedicated persistence modules. AsyncStorage is a local key-value store, not a relational SQL database. It does not provide relational queries or server-side access control.

## Roles and permissions

- **Regular User:** may manage their own tasks, personal categories, projects, and reminders. A task belongs to one user, one category, and optionally one project.
- **Administrator:** may monitor registered users and view aggregate application statistics. The administrator cannot view personal task details, impersonate users, or manage their tasks.
- **System categories:** predefined global categories are available to all users and cannot be changed by regular users. Personal categories belong to their creator.

Task priority is Low, Medium, or High and defaults to Medium. Deadlines are optional and include a date and time. Overdue is derived when an incomplete task's deadline has passed; it is not a stored status. Completed tasks remain in completion history. Deletion is intended to use recoverable trash/soft deletion. Tasks may have zero or more reminders. Reminders are intended to support in-app presentation and local device notifications, with graceful handling of notification permission and scheduling failures. Recurring tasks are outside the initial scope.

## Main functional areas

The target application areas are account entry and role-aware navigation, personal task management, categories, projects/folders, deadlines and reminders, completion history and recoverable trash, and an administrator overview with aggregate statistics. These describe agreed scope, not completed features.

## Technology stack

Verified from `package.json`:

- Expo `^58.0.23`, React Native `0.88.1`, React `19.3.0`
- JavaScript
- React Navigation `^7.5.1` and `@react-navigation/native-stack` `^7.21.0`
- `expo-status-bar`, `react-native-safe-area-context`, and `react-native-screens`
- AsyncStorage `2.2.0` for local persistence
- npm, indicated by the checked-in `package-lock.json`

The persistence foundation and JSON collection repositories are implemented
under `src/database/`. SQLite and notification packages are not listed as
dependencies; notification delivery is not implemented.

## Target architecture and folders

`App.js` currently sets up the safe area provider, status bar, navigation container, and native stack. The target folder responsibilities are:

| Location | Responsibility |
| --- | --- |
| `src/navigation/` | React Navigation setup and route definitions. |
| `src/screens/` | Screen-level presentation and interaction. |
| `src/components/` | Shared interface components. |
| `src/database/` | Persistence-specific code, including AsyncStorage record operations. |
| `src/services/` | Application operations and integrations, including ownership checks. |
| `src/context/` | Shared application state providers. |
| `src/hooks/` | Reusable hooks. |
| `src/constants/` | Shared fixed values. |
| `src/utils/` | Helpers independent of infrastructure. |
| `assets/images/` | Static image assets. |
| `assets/fonts/` | Font assets. |
| `docs/` | Architecture and project decision records. |

These directories describe responsibilities; their presence does not imply
that every planned module, integration, or feature workflow is implemented.
See [src/README.md](src/README.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Current implementation status

Implemented: Expo application bootstrap, safe-area and status-bar setup, a
React Navigation native stack, and Welcome, Login, and Register UI prototypes
with shared visual components. The persistence layer includes an AsyncStorage
foundation and JSON collection repositories for Users, Categories, Projects,
Tasks, and Reminders. Repositories validate and persist records; application
services are responsible for authorization, cross-entity rules, and workflows.
Repository startup initialization and domain collection seeding are not wired
into the app.

Not implemented: functional authentication or authorization, session
management, service-layer business workflows, startup seeding, task/category/
project UI workflows, notification scheduling or delivery, administrator
monitoring, or task statistics. The repository layer alone does not establish
complete application functionality. No authentication security behavior
should be inferred from the prototype screens.

## Installation and startup

Prerequisites: Node.js/npm and an Expo-compatible device, emulator, or web browser.

```bash
npm install
npx expo start
```

Use the Expo CLI's displayed options or QR code to open the app on a supported target.

## Development commands

The following scripts are defined in `package.json`:

```bash
npm start       # Expo development server
npm run android # Start on Android
npm run ios     # Start on iOS
npm run web     # Start on web
```

No lint, typecheck, or test scripts are currently defined. For a new Expo-compatible package, use `npx expo install <package>` and consult documentation for the installed Expo SDK major version first.

## Git workflow

Work on a focused branch, make small commits with descriptive messages when a commit is requested, and review `git diff` before proposing changes. Do not commit, push, merge, or create pull requests without an explicit request. Follow the milestone scope in the task and do not expand it without approval.

## Milestone roadmap

1. **M1 — Architecture and repository foundation:** document scope, conventions, architecture, and decisions.
2. **M2 — Application foundation:** implement agreed state and persistence foundations after design validation.
3. **M3 — Authentication and role-aware navigation:** implement account flows and role boundaries.
4. **M4 — Personal organization:** implement task, category, project, history, and trash workflows.
5. **M5 — Reminders and administrator overview:** add local reminders/notifications and aggregate monitoring.
6. **M6 — Verification and release preparation:** validate cross-platform behavior, limitations, and final documentation.

This roadmap is a plan, not a status report.

## Known limitations and security

The current UI prototypes do not use the persistence repositories or
authenticate users. The implemented AsyncStorage foundation stores local JSON
key-value data; it does not provide relational database features, database
transactions, multi-device synchronization, or server-side authorization.
Repository operations are not yet wired through application services or startup
initialization. Local role checks and locally stored data are not equivalent
to server-enforced authorization. Never store plaintext passwords or secrets,
and do not describe this design as production-grade authentication security.
Device access, backups, and platform storage behavior also affect the privacy
of local data.

The supplied formal design report may describe a different architecture or permission model. Those differences are recorded in [docs/DECISIONS.md](docs/DECISIONS.md) for instructor validation before final academic submission.
