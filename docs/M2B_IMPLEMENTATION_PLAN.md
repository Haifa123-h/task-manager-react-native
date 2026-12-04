# M2-B Implementation Readiness and Plan

> **Status note:** This readiness assessment is a pre-implementation snapshot.
> Its original workspace observations below are historical and are superseded
> by current status in [README.md](../README.md) and
> [M2B_AUTHENTICATION_IMPLEMENTATION_PLAN.md](M2B_AUTHENTICATION_IMPLEMENTATION_PLAN.md).
> The plans remain useful as requirements and verification checklists.

## Milestone objective and scope

M2-B implements the approved local-first persistence and authentication foundation for TaskManagerRN. It keeps the Expo-managed JavaScript application, React Navigation, AsyncStorage JSON collections, separate repository/service/context/screen responsibilities, and the approved administrator and regular-user roles.

The planned foundation covers storage initialization and recovery, CRUD repositories for User, Category, Project, Task, and Reminder, authentication, session restoration and logout, guarded initial administrator setup, and role-aware root navigation. User-facing task management workflows, local notification scheduling, aggregate administrator screens, remote services, and cloud synchronization are not part of this implementation plan unless separately scheduled and approved. The repositories and service contracts must make the five designed entities usable by later milestones without moving business logic into screens.

This document is a readiness plan. It does not implement code or change approved architecture decisions.

## Pre-implementation workspace snapshot (historical)

### Project configuration

- `package.json` identifies an Expo-managed JavaScript application with Expo `^58.0.23`, React Native `0.88.1`, React `19.3.0`, React Navigation 7 native stack, safe-area context, screens, and Expo StatusBar. `package-lock.json` is npm lockfile version 3 and reflects those declared dependencies.
- `app.json` has basic app identity, portrait orientation, iOS tablet support, Android adaptive icon assets, a web favicon, and the Expo StatusBar plugin. It does not configure a storage, crypto, or notification package.
- `index.js` registers `App` through Expo's `registerRootComponent`.
- `App.js` currently owns the NavigationContainer and a single native stack with Welcome, Login, and Register. Navigation setup has not yet moved to `src/navigation/`.
- There are no feature modules in `src/database/`, `src/services/`, `src/context/`, or `src/navigation/`; these directories are placeholders. Existing source consists of the three account-entry screens and shared presentation components.
- Login and Register maintain form state and basic inline validation, but their submit actions are placeholders. The alert copy incorrectly says authentication will connect to SQLite; the approved provider is AsyncStorage. Login offers email-or-username despite the designed account identity being email-only. Register validates terms and a minimum password length but does not implement confirmation, canonicalized duplicate checks, credential derivation, persistence, or session creation. Social login and forgot-password actions are informational placeholders.
- No task, category, project, reminder, user, session, bootstrap, storage versioning, authorization, or data recovery behavior is implemented.
- `package.json` defines only Expo start/platform scripts. It contains no lint, typecheck, or test script and no Jest/testing-library test dependencies. `node_modules` is present in the inspected workspace, but package presence is not evidence of runtime compatibility.
- The checkout is on `feature/m2b-persistence-auth`. At audit start, `git status --short` showed only untracked `REACT_NATIVE_PROJECT_AUDIT.md`; this plan must remain the only file changed by this task.

### SDK compatibility findings

The project declares Expo SDK 58. The SDK 58 reference documents `@react-native-async-storage/async-storage` as an asynchronous, persistent, unencrypted key-value library that supports Android, iOS, web, and Expo Go. It is not in the project dependencies and will need to be installed with an SDK-compatible version using `npx expo install @react-native-async-storage/async-storage` when implementation is authorized.

SDK 58 documents `expo-crypto` APIs including `getRandomBytesAsync` for cryptographically random bytes across Android, iOS, and web, and `randomUUID`. The SDK 58 Expo Crypto reference does not document PBKDF2-HMAC-SHA-256. Its general hashing/digest API is not a substitute for the approved password KDF. Before credential code is implemented, a small compatibility spike must establish a supported, maintained PBKDF2 implementation for the actual targets (Android, iOS, and web if web remains a supported app target), verify UTF-8 input and byte output semantics, confirm Expo Go/development-build compatibility, and measure a work factor on representative devices. The chosen KDF and parameters must meet the approved credential contract and be recorded in the credential version metadata. If no compatible route is established, this is a blocker for registration and login; do not replace PBKDF2 with a fast digest or silently change the design.

References consulted: [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/), [SDK 58 AsyncStorage reference](https://docs.expo.dev/versions/v58.0.0/sdk/async-storage/), [SDK 58 Expo Crypto reference](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/), and [Expo documentation index](https://docs.expo.dev/llms.txt). Check the installed Expo version and the corresponding SDK documentation again when implementation begins, since dependency and documentation versions can change.

## Target folder structure

Keep existing UI components and screens, and add modules along these responsibility boundaries:

```text
src/
  constants/
    roles.js
    storageKeys.js
    validationLimits.js
  context/
    AppStateProvider.js
    AuthProvider.js
  database/
    asyncStorageAdapter.js
    storageCoordinator.js
    storageInitialization.js
    storageErrors.js
    recordValidators.js
    userRepository.js
    categoryRepository.js
    projectRepository.js
    taskRepository.js
    reminderRepository.js
    sessionStore.js
    bootstrapStore.js
  navigation/
    RootNavigator.js
    AuthNavigator.js
    BootstrapNavigator.js
    UserNavigator.js
    AdminNavigator.js
  screens/
    WelcomeScreen.js
    LoginScreen.js
    RegisterScreen.js
    AdministratorSetupScreen.js
  services/
    authenticationService.js
    sessionService.js
    bootstrapService.js
    userService.js
    categoryService.js
    projectService.js
    taskService.js
    reminderService.js
  utils/
    identifiers.js
    normalization.js
    dateTime.js
    encoding.js
```

Names are an initial organization, not a requirement to create empty files. Keep crypto behind a narrow credential derivation adapter in `src/services/` or a dedicated security module; keep AsyncStorage calls inside the database layer. Add only modules needed by the agreed milestone. No source code currently exists in these target feature folders.

## Implementation architecture

Use the dependency flow **screens/components → context/hooks → services → repositories/coordinator → AsyncStorage adapter**. Screens collect data, present progress and safe errors, and request service operations. Services validate input, enforce roles and ownership, coordinate multi-collection invariants, and return stable `{ok, data, error}` results. Repositories implement entity-specific validation and CRUD over collection arrays. Only the storage adapter talks to AsyncStorage.

Keep serialization and storage error mapping centralized. Repositories must reject malformed JSON, unsupported storage versions, malformed records, duplicate IDs, and violated invariants with stable error codes. Do not return a default empty collection after a read/parse error. Never silently swallow a rejected read or write. Treat local role and ownership checks as application safeguards, not server-enforced authorization or secure authentication.

The root provider performs ordered initialization before normal navigation renders: inspect storage metadata, reconcile any pending journal, validate collection envelopes/records and bootstrap state, then restore/revalidate the session. Expose explicit loading, ready/bootstrap-required, signed-out, authenticated-user, and recoverable-error states so a failed read cannot masquerade as a first run.

## Dependency requirements and compatibility checks

1. Keep current React Navigation and Expo SDK 58 versions unless compatibility inspection reveals a concrete issue; do not replace the navigation library.
2. Add `@react-native-async-storage/async-storage` through `npx expo install` and verify the installed package version with the SDK 58 compatibility tooling and on supported platforms.
3. Add `expo-crypto` through `npx expo install` if the audited SDK 58 random-byte and UUID APIs are selected. Use an asynchronous cryptographically secure random-byte method for password salts; do not use `Math.random`, including the synchronous API's documented debug fallback.
4. Resolve the PBKDF2 implementation before storing any credential. Verify SDK/platform compatibility, maintained package status, Expo Go versus development build behavior, output encoding, constant-time comparison support or a correct byte comparison strategy, and acceptable UI responsiveness. Benchmark parameter candidates on low-end Android and supported iOS hardware. Do not claim Expo Crypto provides PBKDF2.
5. If tests are introduced, select a Jest/React Native test setup compatible with the installed Expo SDK and React Native version; do not assume a generic web Jest setup can import native modules unchanged. Provide AsyncStorage and crypto adapter mocks at their boundaries.
6. No notification package is needed for this persistence/authentication milestone unless a separately approved reminder integration is explicitly scheduled. Reminder repository records are separate from OS notification scheduling.

Before dependency installation, run the repository's SDK compatibility check (`npx expo install --check`) and inspect the SDK 58 package documentation. After installation, re-run compatibility checks and verify `package.json` and `package-lock.json` together. No dependency has been installed as part of this audit.

## Persistence implementation strategy

### Keys and collection boundaries

Implement the five domain collections and four support keys defined by `STORAGE_DESIGN.md`: users, categories, projects, tasks, reminders, storage metadata, session, bootstrap metadata, and one redo journal. Use the exact versioned logical key names and JSON structures in that design. Domain collection values are complete JSON arrays, including `[]` for an initialized empty collection; missing keys are interpreted according to startup initialization rules, not as proof that parsing succeeded.

### Initialization, locks, and collection operations

- Define and validate the storage metadata and schema version before exposing repositories. Refuse unknown or backward-incompatible versions; do not overwrite data as a recovery shortcut.
- Implement the storage coordinator's universal lock order exactly: lifecycle gate first, then per-key queues in ordinal lexical order. Ordinary operations probe the journal safely, acquire required collection keys, validate and read-modify-save, verify writes as required by the storage contract, and release locks in reverse order. Keep lock-tail recovery correct after a rejected promise.
- Centralize serialization, record/collection validators, deterministic key ordering, read-back verification, and `StorageError` mapping in the database layer.
- Repository APIs remain entity-specific: User lookup by ID/canonical email and controlled account updates; Category system/personal listing plus owner-scoped create/update/soft-delete/restore; Project owner-scoped CRUD and lifecycle; Task owner-scoped CRUD, completion/history, trash/restore/permanent-delete, category/project validation and overdue derivation; Reminder owner/task-scoped create/update/cancel/list, with delivery metadata independent from the operating system scheduler.
- Entity repositories should not accept caller-provided trust in owner IDs. Services determine the authenticated user and pass validated scope. Any repository method returning personal records must be explicitly scoped to the authenticated owner.

### Cross-key redo journal and recovery

Implement the approved journal protocol before features that depend on cross-collection writes. Under exclusive lifecycle coordination and sorted locks, prevalidate all involved current and desired collections, serialize complete desired replacement values, persist a prepared redo intent, write affected keys deterministically, read back and validate them, mark committed, then clear the journal. Report `INCOMPLETE_OPERATION` with a safe operation identifier/context if any step remains incomplete. Startup reconciliation replays a valid prepared intent idempotently and verifies completion before exposing affected collections. Corrupt, incompatible, or unreplayable journal content blocks affected operations and surfaces an integrity/recovery error; never guess, silently clear the journal, or claim transaction/rollback semantics.

Same-key mutation serialization prevents in-process lost updates. Document the agreed limitation that this is not a cross-process lock and AsyncStorage offers no general multi-key transaction. Add failure injection around journal writes, partial collection writes, read-back, journal commit, and journal clearing.

### Repository/service mapping for all five entities

| Entity | Persistence module responsibilities | Application service responsibilities |
| --- | --- | --- |
| User | Validate User records, IDs, normalized email uniqueness, credential envelope shape and account fields; expose narrow lookups/mutations. | Registration, login lookup, allowed self/account operations, role-safe user monitoring projections; never expose credential data to UI or admin views. |
| Category | Validate system/personal shape, IDs, soft-delete state, names; provide system catalog and collection operations. | Permit global system reads; scope personal reads/mutations to owner; enforce active-name uniqueness, system category immutability, referenced-category lifecycle rules. |
| Project | Validate owner, fields, IDs, active/deleted state and names; implement collection CRUD. | Scope every read/mutation to owner; validate task references; journal project deletion and task projectId clearing. |
| Task | Validate all fields, completion history, references and lifecycle state; support collection CRUD. | Derive owner from session; enforce category/project ownership, completion/reopen rules, deadline normalization, trash/restore and confirmed permanent delete; coordinate reminders and journaled references. |
| Reminder | Validate task/owner references, schedule instant, channel/status/delivery fields; persist reminder collection CRUD. | Enforce task ownership and eligibility; cancel on task completion/trash; require explicit rescheduling on restore; report integration state rather than treating OS scheduling as source of truth. |

User-facing task screens may be scheduled after this foundation, but repository and service contracts must conform to the approved model, lifecycle, and storage error behavior. Avoid building notification APIs in this milestone simply because Reminder persistence exists.

## Authentication and session implementation strategy

Put canonicalization, field limits, KDF adapter calls, account decisions, and credential verification in authentication services, never in screen components. The credential record contains only algorithm/parameter version and values, unique random per-user salt, and derived verifier; no plaintext password, password in logs/errors, or reusable password-derived session secret is permitted. Use the exact approved UTF-8 input and constant-time verifier comparison contract. Clear credential form values after success and failure.

Registration accepts full name, email, password, confirmation, and terms acceptance; normalize email, enforce approved code-point limits, reject duplicate normalized emails under the user-key lock, derive a credential, and create only `regularUser`. Its user record and session must be committed through the specified journaled operation. The designed flow gates public registration until bootstrap completes.

Login is email-only; update the current UI affordance that says “Email or Username” when screen implementation is authorized. Return the same generic invalid-credentials result for unknown, wrong-password, and disabled accounts. Revalidate account status and auth version under the required lock before saving a session. Do not implement password recovery or social login as if they were available; the current controls are placeholders and should remain clearly unavailable until separately designed.

The session stores user ID, auth version, issued timestamp, and last validation timestamp only. At launch and before protected service operations, validate the stored session against the current active User and current role/auth version. Role comes from the User record, never session or UI state. The approved session has no time-based expiration. Logout clears session storage, in-memory identity/role, and transient credential state, reports persistence failure, and resets the root navigation only according to the service outcome described in the authentication design.

Expose stable error codes and safe messages through an auth context/provider. The UI must distinguish loading/bootstrap-required/signed-out/authenticated/recoverable-error states, disable duplicate submits while a request is pending, display validation field errors, avoid leaking account-existence information at login, and not report failure/success contrary to an incomplete journaled operation.

## Administrator bootstrap strategy

Add a setup-only administrator flow gated by bootstrap evaluation. At first run, public Login/Register and normal app navigation are unavailable. The bootstrap service takes a global/bootstrap lock, re-reads users, metadata, and pending intent, and permits setup only when the designed empty/required state is valid. It collects one-time operator-supplied account credentials; it must not use a default password, hard-coded credential, shared PIN, or public registration role selector.

Create one active administrator User and matching complete bootstrap metadata in one redo-journaled user+metadata operation. Only create the administrator session after verified completion. A completed bootstrap record is valid only when exactly one administrator matches its recorded user ID. Unexpected existing users/admins, corrupt metadata, orphaned admin state, or multiple administrators are integrity states: block repeat setup and require explicit recovery. If session creation fails after bootstrap completes, report that session failure and allow a normal login; never repeat bootstrap to recover it.

Local bootstrap is an application-level guard only. A device owner can manipulate local records or bypass local checks; do not present it as server-enforced administrator identity.

## Role and ownership enforcement strategy

- Public registration hard-codes the service result to `regularUser`; reject or ignore caller-supplied roles.
- The authenticated principal is derived by session service validation. Do not accept owner IDs from screens as authorization evidence.
- User services scope task, personal category, project, and reminder operations to the current user. Validate cross-record ownership (task owner, category owner/system status, project owner, reminder owner/task owner) before every mutation and protected read.
- Administrator navigation and service projections expose registered-user monitoring and aggregate statistics only. Do not expose personal task detail, task content, impersonation, or task-management methods to administrator-facing operations.
- System categories are globally readable and protected from regular-user mutation. Personal categories are owner-scoped.
- Role-aware route visibility is a presentation boundary, not authorization. Services remain the authorization boundary for every operation. Use conditional root navigators or resets so an authenticated user cannot back-navigate into login/register; clear stale role state on logout.
- Keep local security limitations visible in code documentation and user-facing claims: this is local storage and local role enforcement, not server authorization or production-grade authentication security.

## Testing and verification strategy

There is no existing automated test infrastructure or test script. M2-B should establish focused automated verification before relying on manual UI checks. Select an SDK-compatible Jest/React Native setup and test adapters; provide deterministic mocks for AsyncStorage and cryptographic interfaces. Keep tests scoped to this milestone and avoid coupling domain/service tests to React rendering.

Recommended test layers:

1. **Pure utility tests:** Unicode code-point length, NFC/email/name normalization, base64url encoding, UTC instant conversion and malformed date handling, ID uniqueness validation, and fixed-length constant-time verifier comparison.
2. **Storage coordinator tests:** empty/missing collections, valid and malformed JSON, unsupported schema version, same-key concurrent mutations, deterministic lock order, promise rejection recovery, all journal boundaries, idempotent replay, corrupt intent blocking, read-back mismatch, and preservation of unrelated keys.
3. **Repository tests:** record shape and duplicate IDs; each entity's CRUD; owner-scoped reads; cross-reference invariants; soft-delete/restore/permanent-delete constraints; task completion history; reminder cancellation state.
4. **Service tests:** registration duplicate-race handling and regular-user role; generic login failures; disabled/stale session invalidation; bootstrap exact-once behavior and integrity states; ownership and monitor-only administrator restrictions; safe error envelopes and no credential leakage.
5. **Provider/navigation and screen checks:** startup loading before route exposure, bootstrap gating, session restoration, role-based root state, back-stack reset, logout state clearing, disabled submit/loading states, field errors, and generic credential failure presentation.
6. **Platform verification:** Expo SDK dependency compatibility check; start/launch in Expo Go or development builds on Android and iOS; verify AsyncStorage persistence over reload/restart, crypto APIs and KDF spike on each target, and web behavior if it remains supported. Validate the app configuration and build target separately if native modules require a development build.

At each workstream boundary run only scripts that exist or are deliberately added. Current scripts are `start`, `android`, `ios`, and `web`; there is no current lint, test, or typecheck command. Do not claim those commands are available until infrastructure is added. Record manual platform checks and their device/build details.

## Internal workstreams and logical commit boundaries

These are planning boundaries, not authorization to commit. Any commit requires an explicit request under repository guidance.

1. **M2-B.1 — Dependency and crypto compatibility spike:** verify SDK 58 AsyncStorage and secure random package paths; establish and benchmark PBKDF2 for supported platforms; document chosen compatible APIs and parameter calibration. This is a gate before credential persistence.
2. **M2-B.2 — Test harness and storage primitives:** establish unit test configuration/mocks; add storage keys, errors, adapters, validators, metadata initialization, lock coordinator, and storage unit tests.
3. **M2-B.3 — Collections and recovery:** implement five repositories, singleton stores, redo journal, startup reconciliation, schema validation, and failure-injection tests.
4. **M2-B.4 — Domain/auth services and bootstrap:** implement service result envelopes, registration/login credential workflows, persistent session, bootstrap, validation/normalization utilities, and ownership checks with service tests.
5. **M2-B.5 — App initialization and navigation integration:** introduce root provider and navigation structure, bootstrap/signed-out/role-specific states, adapt Login/Register screens to services, and verify session/logout/back-stack behavior.
6. **M2-B.6 — Integration verification and docs closeout:** run automated checks and platform smoke tests, record known local-security/recovery limits, update implementation status documentation, and review diffs for scope.

## Risks and unresolved implementation dependencies

- **PBKDF2 compatibility is the primary blocker.** Expo SDK 58 documents secure random APIs but not PBKDF2 in Expo Crypto. Do not implement credential storage until a compatible, maintained KDF route and supported-target behavior are established.
- **Work-factor calibration:** the approved design leaves PBKDF2 iterations to be calibrated. Weak values reduce resistance to offline guessing; excessive work can freeze or slow mobile login. Benchmark and document selected parameters and version before creating accounts.
- **Journal and locking correctness:** the approved redo protocol is more complex than a simple AsyncStorage array update. Lock ordering, crash points, recovery idempotence, and error paths require tests before dependent cross-key services are trusted.
- **Platform coverage:** AsyncStorage and Expo Crypto support should be verified against actual Expo Go/development builds for Android, iOS, and web. The app currently has a web start script, so web support scope must be retained or explicitly adjusted in a separate decision.
- **Bootstrap recovery:** a failed/corrupt journal or orphaned administrator must fail closed without offering repeat setup. Define a deliberate operator recovery procedure and make integrity errors diagnosable without exposing credentials.
- **Scope density:** five repositories plus bootstrap, sessions, and robust recovery is substantial for one milestone. Keep task workflows, screens, notifications, analytics, and visual redesign outside this foundation unless separately approved.
- **Test tooling:** no current tests or test scripts exist. The harness itself and native module mocks are implementation dependencies; ensure chosen versions work with Expo SDK 58 and React Native 0.88.1.
- **Prototype mismatch:** screen validation currently has different semantics from the approved rules, and placeholder copy mentions SQLite. Screen changes belong in the navigation/auth integration workstream; source remains untouched in this audit.
- **Local threat model:** passwords are never stored in plaintext, but local JSON, session records, and roles are device-editable and AsyncStorage is unencrypted. Do not claim server-grade access control or production-grade authentication security.

## M2-B completion criteria

- Approved AsyncStorage JSON keys, schema metadata, repositories, singleton stores, locking, validation, and redo-journal recovery are implemented with stable surfaced errors and no silent persistence success.
- User, Category, Project, Task, and Reminder repository contracts enforce their designed record invariants, lifecycle constraints, and ownership relationships.
- A compatible PBKDF2 path is verified for supported targets, with calibrated versioned parameters; credentials contain no plaintext or logged password data.
- Registration creates only regular users after bootstrap; login uses normalized email and generic invalid-credential responses; sessions restore/revalidate and logout reports storage errors correctly.
- Guarded bootstrap creates exactly one initial administrator through the journal and blocks unsafe or inconsistent repeat setup.
- Root initialization and React Navigation expose bootstrap, signed-out, regular-user, and monitor-only administrator states with stale routes/roles removed at authentication boundaries.
- Application services enforce ownership and administrator privacy restrictions independently of route visibility.
- Automated storage, repository, service, auth, bootstrap, and relevant navigation/state tests pass; Android and iOS smoke checks (and web if retained) are recorded with dependency compatibility results.
- Existing `npm` lockfile/dependencies remain consistent with any authorized implementation additions, and documentation accurately separates implemented behavior from future roadmap work.

Until these criteria and the PBKDF2 compatibility gate are resolved, implementation should not be described as complete or production-secure.
