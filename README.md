# TaskManagerRN

TaskManagerRN is an Android and iOS academic Expo-managed React Native application for organizing personal tasks. It is developed in JavaScript with React Navigation. Android and iOS are the required delivery targets; Web is out of scope. The application has a local persistence and authentication foundation, but task-management workflows are not implemented.

## Objectives and agreed scope

The initial product is an offline-first Android and iOS task manager. It is intended to support personal task organization, categories, projects, deadlines, reminders, task history, and a limited administrator overview. Data remains on the device in the initial version. There is no remote backend or cloud synchronization in the agreed scope.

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
- Expo Crypto `~58.0.9` for secure random generation and Expo SecureStore `~58.0.3` for credential storage
- React Native Quick Crypto `1.1.10` with Nitro Modules `0.37.2` and Quick Base64 `3.0.3` for native PBKDF2/comparison
- npm, indicated by the checked-in `package-lock.json`

The persistence foundation and JSON collection repositories are implemented
under `src/database/`. SQLite and notification packages are not listed as
dependencies; notification delivery is not implemented.

Development and delivery target Android and iOS, using Windows/Android SDK
tooling and macOS/Xcode when iOS builds and simulator verification are needed.
Web builds and verification are not project requirements. See D18 in
[docs/DECISIONS.md](docs/DECISIONS.md); earlier cross-platform research is
historical exploratory evidence.

## Target architecture and folders

`App.js` mounts the auth and safe-area providers, status bar, and navigation
container. `RootNavigator` selects bootstrap, signed-out, or authenticated
routes and owns the signed-out native stack. The target folder responsibilities are:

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

Implemented: the Expo bootstrap and conditional root navigation; AsyncStorage
initialization, JSON repositories, serialization/validation, and redo-journal
recovery; shared authentication, registration, guarded administrator bootstrap,
session restore/logout, credential derivation, and a SecureStore adapter. Public
registration assigns only `USER`; the only roles are `USER` and
`ADMINISTRATOR`. Credential material is kept in SecureStore rather than
AsyncStorage, while ordinary records and session/bootstrap metadata remain in
AsyncStorage.

The fresh-install MVP configures PBKDF2-HMAC-SHA-256 parameter version 1 with
600,000 iterations, a 32-byte verifier, and a fresh 16-byte salt. This choice
uses the existing Android release-emulator measurements and OWASP's published
reference setting; it is not a security certification or FIPS-compliance claim.
The benchmark used one emulator and five samples; physical Android and iOS
performance/runtime verification remain outstanding. Legacy User/data
migration is deferred, so existing installations with older records are not
supported by this MVP.

Not implemented: task/category/project/reminder service workflows and screens,
notification scheduling or delivery, administrator monitoring, and task
statistics. The full automated suite currently passes 227 tests and
`npx expo export --platform android` successfully bundles JavaScript. An
Android Expo development build has been built, installed, and launched; the
device-side registration/login consistency issue remains unresolved. iOS native
build and runtime verification remain pending, so these results do not establish
cross-platform acceptance. The separate iOS cryptography spike is still pending.

## Installation and startup

Prerequisites: Node.js/npm, Android SDK tooling for Android, and macOS/Xcode
for iOS native builds. An emulator or simulator is sufficient for development
smoke checks.

```bash
npm install
npx expo start
```

Use the Expo CLI's Android or iOS option to open the app on a compatible
emulator, simulator, or device. Native modules may require a custom development
build rather than Expo Go.

## Development commands

The following scripts are defined in `package.json`:

```bash
npm start       # Expo development server
npm run android # Start on Android
npm test        # Run the Node built-in test suite
```

The Web script present in the package manifest is outside the approved project
scope. The iOS script is in scope; native-module changes require iOS build and
runtime verification on macOS/Xcode before cross-platform acceptance.

No lint or typecheck scripts are currently defined. Quick Crypto includes
native modules, so Expo Go is not sufficient; use a custom development build
and verify Android and iOS separately. For future Expo-compatible dependencies,
use `npx expo install <package>` and consult documentation matching the installed
Expo SDK major version.

## Git workflow

Work on a focused branch, make small commits with descriptive messages when a commit is requested, and review `git diff` before proposing changes. Do not commit, push, merge, or create pull requests without an explicit request. Follow the milestone scope in the task and do not expand it without approval.

## Milestone roadmap

1. **M1 — Architecture and repository foundation:** document scope, conventions, architecture, and decisions.
2. **M2 — Application foundation:** implement agreed state and persistence foundations after design validation.
3. **M3 — Authentication and role-aware navigation:** implement account flows and role boundaries.
4. **M4 — Personal organization:** implement task, category, project, history, and trash workflows.
5. **M5 — Reminders and administrator overview:** add local reminders/notifications and aggregate monitoring.
6. **M6 — Verification and release preparation:** validate Android builds,
   behavior, limitations, and final documentation.

This roadmap is a plan, not a status report.

## Known limitations and security

The app is local-only. AsyncStorage is unencrypted ordinary-data storage, not a
relational database, multi-key transaction system, or server-side authorization
layer. Local role checks are not equivalent to server-enforced authorization.
The cross-store journal supports recoverable coordination but does not make
AsyncStorage and SecureStore atomic. Never store plaintext passwords or secrets,
and do not describe this design as production-grade authentication security.
Platform backup and reinstall behavior differs; Android and iOS secure-storage
behavior and the native authentication runtime still require separate
verification.

The supplied formal design report may describe a different architecture or permission model. Those differences are recorded in [docs/DECISIONS.md](docs/DECISIONS.md) for instructor validation before final academic submission.
