# M2-B.3 Authentication Implementation Plan

**Status:** Shared authentication foundation and MVP PBKDF2 profile are
implemented; root-app native platform verification remains outstanding.
**Assessment date:** 2026-12-04
**Decision:** Android and iOS use one authentication contract with platform
compatible native storage/cryptography. The root app contains the initial
implementation, but neither a main-app Android native run nor iOS build/runtime
validation has been recorded.

## 1. Executive decision

TaskManagerRN now has an AsyncStorage foundation, validated repositories,
authentication/bootstrap/session services, a SecureStore credential adapter,
and conditional root navigation. User records contain no credential material.
Registration, bootstrap, and login use the selected MVP PBKDF2 profile. This
does not imply native compatibility or production-grade local authentication.

Retain the approved credential contract: PBKDF2-HMAC-SHA-256, password bytes
encoded as exact UTF-8 without normalization, unique random salt of at least 16
bytes, a 32-byte derived verifier, and versioned parameters stored with each
credential. The selected MVP profile is parameter version 1 with 600,000
iterations and a 32-byte verifier; retain it consistently on Android and iOS.

Use one shared authentication-service contract and business-rule layer on
Android and iOS. Credential derivation is isolated behind a shared service
using Quick Crypto; random salt generation uses Expo Crypto, and credential
records are stored through Expo SecureStore. These packages and adapters are
present in the root app, but runtime/native build verification remains pending.
The separate Android spike is not evidence that the root app or iOS works. Web
authentication remains out of scope. Do not silently fall back to JavaScript
or change the algorithm/credential contract.

## 2. Current state and gaps

### Implemented

- Expo-managed React Native app; `package.json` declares Expo `^58.0.23`,
  React Native `0.88.1`, React `19.3.0`, and React Navigation 7 native stack.
- AsyncStorage persistence foundation and User, Category, Project, Task, and
  Reminder repositories are present.
- Storage keys cover versioned collections, session, bootstrap, and operation
  journal state; initialization and recovery are wired through the app startup.
- User records contain profile, canonical role, account status, and
  `authVersion`; the validator rejects embedded password/credential material.
  `UserRepository` exposes credential-free User records.
- `USER` and `ADMINISTRATOR` are the only accepted roles. Public registration
  fixes the role to `USER`; initial administrator creation is restricted to
  guarded bootstrap.
- The approved authentication and storage design documents specify guarded
  administrator bootstrap, local sessions, structured errors, and recovery
  requirements.

### Implemented foundation and remaining gaps

- `App.js` uses `AuthProvider` and `RootNavigator` for bootstrap, signed-out,
  and authenticated application state. Administrator/user destinations are
  placeholders; task-management and administrator workflows are not implemented.
- `authenticationService`, `bootstrapService`, `sessionService`, shared
  credential validation/derivation, SecureStore, and journal coordination are
  present. Public registration is USER-only, and session restoration revalidates
  the current User record.
- `expo-crypto`, `expo-secure-store`, `react-native-quick-crypto`, Nitro
  Modules, and Quick Base64 are declared in the root app. Quick Crypto requires
  a custom native binary; Expo Go is insufficient.
- `src/constants/credentialParameters.js` configures the MVP profile:
  PBKDF2-HMAC-SHA-256, parameter version 1, 600,000 iterations, and a 32-byte
  verifier. The existing Android emulator benchmark supports this choice but
  does not establish physical-device or iOS behavior.
- No migration has been implemented for older embedded credentials/lowercase
  roles. Migration is deferred; the MVP supports fresh installations only and
  does not claim existing-installation compatibility.
- No main-app Android native build/runtime result or iOS build/runtime result
  is available. The Android JavaScript export and Node test suite do not prove
  native compatibility. The isolated spike report remains unchanged pending
  actual iOS evidence.

Authentication policy belongs in shared services. Any protected task/domain
operation must derive owner identity from validated authenticated state rather
than trusting IDs or roles supplied by screens. Repository filters alone are
not the authorization boundary.

### Existing code and compatibility gaps

- The four design documents and source now separate ordinary data/session
  metadata in AsyncStorage from credential records in SecureStore and accept
  exactly `USER` / `ADMINISTRATOR`.
- The source coordinator supports a distinct cross-store credential journal
  alongside ordinary AsyncStorage redo records. Tests cover successful
  registration coordination and replay after a partial AsyncStorage write;
  broader failure-injection/native-storage verification remains necessary.
- Existing local data may contain embedded credentials and lowercase roles.
  No stored user data was inspected or migrated. Legacy migration is deferred
  from this fresh-install MVP; do not treat an unsupported legacy store as an
  empty installation or create a replacement administrator over it.

## 3. Cross-platform credential strategy

| Component | Candidate and evidence | Gate / limitation |
|---|---|---|
| **Shared credential service** | `src/services/credentialService.js` and `credentialCrypto.js` implement shared create/verify behavior, strict validation, UTF-8 handling, base64url encoding, and stable errors without storage or UI policy. | Node unit tests pass; native Android/iOS vectors remain unverified. Keep all service rules platform-independent. |
| **PBKDF2/comparison backend** | Root `package.json` pins Quick Crypto 1.1.10 with Nitro Modules and Quick Base64 peers; the MVP profile is 600,000 iterations. | Native package runtime/build remains unverified in the root app; the separate Android spike is not root-app or iOS evidence. |
| **Secure credential storage** | The root app declares SDK 58 `expo-secure-store`; `src/database/secureCredentialStore.js` keeps credentials outside AsyncStorage. | No root-app native read/write/delete, payload, backup/reinstall, or error behavior has been verified on either OS. It is storage, not password derivation. |
| **Salt generation** | The root app declares SDK 58 `expo-crypto`; `credentialCrypto.js` uses its asynchronous random-byte API. | Node tests do not establish native RNG runtime behavior. Do not use the synchronous development fallback or `Math.random`. Expo Crypto does not expose PBKDF2. |
| **JavaScript PBKDF2 fallback** | No acceptable main-app Android/iOS performance or security evidence. | Do not silently fall back to Noble or any JS derivation backend. A different backend requires a separate compatibility and security decision. |

### Platform and Expo compatibility matrix

| Target / config | Workspace evidence | Required status |
|---|---|---|
| Android | Root app dependencies and service adapters are present; the separate spike has Android test evidence. The main app has no native build/runtime result. | Required. Build and verify vectors, SecureStore lifecycle, and performance in the root app. |
| iOS | No root-app native build or auth runtime test. | Required. Build and test independently; Android evidence does not establish iOS compatibility. |
| Web | The Expo manifest has a Web script/config, but authentication is not in scope. | Out of scope. |
| Expo SDK 58 / RN 0.88.1 | Root `package.json` declares Expo `^58.0.23`, RN `0.88.1`, SecureStore `~58.0.3`, Crypto `~58.0.9`, Quick Crypto `1.1.10`, Nitro Modules `0.37.2`, and Quick Base64 `3.0.3`. `app.json` includes the SecureStore plugin. | SDK-level package support and JS bundling are not native integration evidence. Quick Crypto requires a custom native build; validate plugin/prebuild requirements and peer compatibility separately on Android and iOS. |

The current Expo config lists `expo-status-bar` and `expo-secure-store`.
SecureStore is documented for Android and iOS; Expo Go may exercise it, but
Quick Crypto is native and requires a custom development/release binary.
The root app already declares the packages and has been JavaScript-bundled, but
native prebuild/build/runtime verification is still outstanding. Confirm
Quick Crypto plugin requirements, Android backup exclusions, iOS Keychain
accessibility, and reinstall behavior before production enablement.

## 4. Recommended credential record and crypto contract

Preserve the approved credential record fields, algorithm, salt rule, output
length, and encoding from `AUTHENTICATION_DESIGN.md` and `DATA_MODEL.md`.
Propose moving the record out of the User/AsyncStorage record:

```text
credential = {
  userId: <stable User ID>,
  algorithm: "PBKDF2-HMAC-SHA-256",
  parametersVersion: <approved supported version>,
  parameters: {
    iterations: <approved positive integer>,
    outputLength: 32
  },
  salt: <unpadded base64url of at least 16 random bytes>,
  derivedKey: <unpadded base64url of exactly 32 derived bytes>,
  updatedAt: <canonical UTC timestamp>,
  operationId: <non-secret cross-store correlation ID>
}
```

The credential record uses the nested `parameters` fields `iterations` and
`outputLength`, plus `parametersVersion: 1`. The MVP profile is 600,000
iterations and a 32-byte output. The authentication service must reject
unsupported versions and out-of-policy iteration values before invoking a
backend; stored JSON is locally editable and must not be allowed to request
unbounded work.

The credential record retains the approved PBKDF2 fields and lengths, but it is
stored in the secure credential store at
`taskmanagerrn:credential:v1:<userId>`, not on the AsyncStorage User record.
`authVersion` invalidates sessions and does not select or version the secure
credential key. Exact nested field names, parameter version, and iteration
policy remain open as described below.

Credential service responsibilities:

1. Asynchronously generate at least 16 random bytes using the selected
   cryptographically secure source. The SDK 58 candidate is `expo-crypto`'s
   `getRandomBytesAsync`; verify its Android and iOS app-runtime behavior. Do
   not use `Math.random` or the synchronous development fallback.
2. Encode the submitted password as its exact UTF-8 bytes once. Do not trim or
   normalize it. Decode salt from base64url to its original bytes before
   derivation.
3. Derive PBKDF2-HMAC-SHA-256 asynchronously with the credential's approved
   work factor and exactly 32 output bytes. Quick Crypto's native API candidate
   uses digest `'sha256'` and key length `32`.
4. Require valid, equal-length 32-byte verifier inputs before comparison. Use
   a vetted fixed-length comparison operation available through the selected
   backend on both platforms. Do not claim the full login flow is constant-time.
5. Return stable, non-secret errors. Do not expose native exceptions, password
   input, salt, or verifier bytes. Never log credentials.

The same independently verified fixed public test vectors must produce
byte-for-byte identical output across Android and iOS builds/devices in scope
and supported parameter versions.

### Data and storage boundary

| Data | Store and rule |
|---|---|
| User profile, normalized email, canonical role (`USER` or `ADMINISTRATOR`), status, `authVersion`, tasks and other ordinary domain data | Existing AsyncStorage collections through repositories. User records must not include the password, salt, verifier, or credential parameters. |
| Salt, 32-byte derived verifier, algorithm/parameter metadata and credential timestamp | Per-user entry in a dedicated `CredentialStore` backed by Expo SecureStore. Never put these in AsyncStorage, logs, analytics, errors, session state, or operation-journal payloads. A hash/verifier remains sensitive because it enables offline guessing if obtained. `userId` and `operationId` are non-secret association/correlation metadata. |
| Session singleton (`userId`, `authVersion`, timestamps only) and bootstrap metadata | Keep the existing AsyncStorage singleton keys and storage foundation. These contain no password/verifier/bearer secret; they remain locally editable and are not server authentication. Validate session against the current User record on launch and before protected service operations. |
| Password derivation and verification | Shared `CredentialService` plus platform crypto backend adapter. The service validates version/work-factor bounds before invoking native crypto and never accesses storage or navigation. |

SecureStore's JS contract is shared, but its platform implementation is not
identical: SDK 58 documents Android encrypted SharedPreferences backed by
Android Keystore and iOS Keychain generic-password items. Android data does not
survive app uninstall; iOS Keychain data can survive reinstall with the same
bundle ID. Android Auto Backup must exclude undecryptable SecureStore entries.
Keep entries small (SDK docs note historical iOS rejection above roughly
2048 bytes), handle all native errors, and do not require biometrics unless that
separate UX and recovery decision is approved.

The canonical cross-store write and recovery state machine is specified in
`STORAGE_DESIGN.md` and has an initial implementation in the storage
coordinator. Registration and administrator bootstrap are not atomic across the
stores. The journal records credential-free prior/desired ordinary values and a
SecureStore key reference; it never includes passwords, salts, verifiers,
derived keys, or digests. It advances through `prepared`,
`credential_write_pending`, `credential_verified`, `async_write_pending`,
`async_verified`, and `committed`, with `failed_compensated` and
`manual_recovery` outcomes. Recovery compares actual records with the exact
recorded prior/desired states and only replays known desired values; it never
deletes or overwrites an ambiguous credential or User. A definitively absent
credential plus unchanged AsyncStorage prestate can be compensated; unreadable,
malformed, or mismatched state blocks authentication for manual recovery.
Initial cross-store writes are create-only; credential replacement and account
deletion are not supported. The source distinguishes cross-store credential
journals from ordinary AsyncStorage journal entries. Additional crash-state and
native failure-injection tests remain required.

## 5. Registration and login flows

### First-administrator bootstrap

1. At startup, reconcile the storage journal and evaluate bootstrap metadata
   before exposing public registration or normal application routes.
2. Show a dedicated first-run Administrator Setup screen only when bootstrap is
   required. It collects the administrator's name, email, password, and
   password confirmation. Public registration must never accept or assign an
   `ADMINISTRATOR` role.
3. Bootstrap is available only when there are no users/admins and metadata is
   absent or `required`. Unexpected users, a mismatched completed record,
   multiple administrators, corrupt metadata, or an active/incompatible
   journal are integrity states, not permission to create another admin.
4. Serialize the operation and re-read users, metadata, and journal while
   holding the approved lifecycle/key locks. Create exactly one active
   `ADMINISTRATOR`. Do not embed a default password, PIN, or reusable
   credential.
5. Coordinate the SecureStore credential write with AsyncStorage administrator
   and bootstrap writes through the approved cross-store recovery protocol.
   Mark bootstrap complete only after all stores have been read back and
   verified; the existing AsyncStorage journal alone is insufficient.
6. Create a session only after bootstrap succeeds. If session creation fails
   after successful bootstrap, retain completed bootstrap and return to Login.
   Never create a second administrator to repair session failure.
7. Until setup completes, gate Login, public Register, and application routes.

### USER registration

1. The presentation layer collects full name, email, password, confirmation,
   and terms acceptance; it does not collect a role.
2. Validate full name (NFC, trim, 1–120 code points), email (NFC, trim,
   lowercase, valid syntax, 3–254 code points, no embedded whitespace),
   password (8–128 code points), exact confirmation, and accepted terms.
   Password text is never normalized.
3. Authentication service normalizes email and checks for duplicates through
   UserRepository's internal lookup. The repository also normalizes lookup
   input; its normalization is not a substitute for service-level email
   syntax validation. Map a concurrent create conflict to a safe duplicate
   result.
4. Credential service creates a fresh salt and verifier. Authentication service
   creates a validated User with a stable ID, `role=USER`,
   `accountStatus=active`, and `authVersion=1`. The credential record is
   written only through CredentialStore, never as part of the User record.
5. Coordinate the SecureStore credential write and AsyncStorage user/session
   writes through the approved cross-store recovery protocol. Return success
   only after both stores are read-back verified and the recovery intent is
   cleared; preserve and report incomplete operations rather than inviting a
   blind duplicate retry.
6. Clear password and confirmation values from screen state after either
   outcome. Reset navigation into the regular-user root only after success.

### Login

1. Accept email only; username login is not supported by the User model.
2. Validate email and a password of **1–128 Unicode code points**. Do not apply
   registration's 8-code-point minimum to login; valid existing credentials
   below that minimum must remain verifiable.
3. Normalize email, call `findByEmail()` internally, require an active account,
   fetch its credential by user ID from CredentialStore, validate the stored
   algorithm/version/parameters and bounded work factor, then derive and compare
   a candidate verifier. A missing/malformed credential for a known account is
   an internal integrity failure, but the login response remains generic to
   avoid disclosing account existence. A general secure-store outage returns a
   stable service error without exposing account-specific details.
4. Return one generic `INVALID_CREDENTIALS` result for unknown email, disabled
   account, or verifier mismatch. Never reveal account existence.
5. Under the approved user/session locking protocol, re-read and revalidate
   current account status and `authVersion` before writing the session singleton.
   Do not create a session after failed verification.
6. Clear password form state and reset navigation to the navigator selected from
   the currently validated user role.

Password recovery, social login, public administrator registration, and
administrator creation after bootstrap are out of scope unless separately
approved.

## 6. Session lifecycle and role boundaries

Use the existing AsyncStorage session singleton key; do not put a password,
salt, verifier, derived key, bearer secret, or copied role in session storage.
The session is local state, not a bearer credential or proof against the device
owner. The approved session record is:

| Field | Contract |
|---|---|
| `userId` | Required reference to a User. |
| `authVersion` | Must match the current User record. |
| `issuedAt` | Required UTC session creation time. |
| `lastValidatedAt` | Optional UTC time, refreshed after successful validation. |

On launch, after storage reconciliation and bootstrap evaluation, restore the
session. Require an existing active user and matching `authVersion`; derive role
only from that validated current User record. The approved local-session
assumption has no fixed time expiry. Revalidate on launch and before protected
service operations. Invalidate on logout, account disablement, credential
change, user removal/deactivation, or session/role inconsistency.

Distinguish malformed session data from unreadable/corrupt domain data. Per the
approved design, an absent or malformed session initializes signed-out state;
cleanup failures and storage read errors remain visible. Invalid/corrupt User,
bootstrap, or journal data must not be treated as an empty collection or trigger
a new bootstrap.

Role policy:

- Public registration always creates `USER`.
- Regular users access only their own personal task workflows, enforced in
  application services using the authenticated user ID.
- The initial `ADMINISTRATOR` is monitor-only: registered-user monitoring and
  aggregate statistics only; no personal task details or ownership data.
- Role-aware navigation is presentation, not authorization. Every protected
  service operation checks the current service-level session, active status,
  role, and ownership. Repositories do not decide caller identity or grant
  access.
- Local AsyncStorage and role checks are editable by the device owner. This is
  application-level access control, not server-enforced identity or
  production-grade authorization.

Logout removes/clears the session, clears in-memory auth state and transient
credentials, and resets the React Navigation root to the signed-out entry.
Persistence failure must be returned and must not be reported as successful
logout.

## 7. Implemented modules and API boundaries

The current source implements the following foundation. The service contracts
remain the architectural boundary; task-domain operations are still future
work.

| Module | Responsibility and current behavior |
|---|---|
| `src/services/credentialCrypto.js` | Shared crypto adapter for async Expo Crypto random bytes and Quick Crypto PBKDF2/fixed-length comparison; no storage or UI policy. Native platform behavior remains unverified. |
| `src/services/credentialService.js` | Validates profile/password/salt/output and creates/verifies credential records using the configured MVP profile. |
| `src/database/secureCredentialStore.js` | Shared create-if-absent/read interface over Expo SecureStore. Never falls back to AsyncStorage. |
| `src/database/asyncStorageAdapter.js` | Storage initialization, ordinary collection/session/bootstrap persistence, and AsyncStorage/cross-store journal recovery. |
| `src/services/authenticationService.js` | USER-only public registration and login with normalized account lookup, generic invalid-credential errors, and session creation. |
| `src/services/bootstrapService.js` | Guarded creation of the single initial `ADMINISTRATOR`; public registration cannot assign this role. |
| `src/services/sessionService.js` | Restores/revalidates sessions against current User state and reports logout persistence failures. |
| `src/context/AuthProvider.js` | Initializes storage/session/bootstrap state and exposes authentication state/actions to UI. |
| `src/navigation/RootNavigator.js` and `src/screens/` | Conditional bootstrap, signed-out, and authenticated navigation with presentation-only forms and placeholder destinations. |

All service methods return the established structured result shape:
`{ ok, data, error }`; errors have stable codes, safe messages, and optional
`fieldErrors`. AsyncStorage and secure-store errors remain explicit and
distinct. No screen imports crypto or secure-storage libraries, reads
AsyncStorage, or interprets native exceptions.

## 8. Error handling

Keep stable operation results and never include passwords, salt/verifier values,
raw storage payloads, or native exception text.

| Situation | Result code / handling |
|---|---|
| Invalid form values | `VALIDATION_FAILED` with safe field-level errors. |
| Duplicate normalized email | `DUPLICATE_EMAIL`; map the repository create conflict consistently. |
| Unknown email, disabled account, wrong password | Same generic `INVALID_CREDENTIALS`. |
| Bootstrap is not allowed in current state | `BOOTSTRAP_REQUIRED`, `CONFLICT`, or `INTEGRITY_VIOLATION` according to the state; never create a second admin. |
| Stale/malformed session | `SESSION_INVALID` or signed-out state per the approved session contract; do not hide cleanup failures. |
| Unsupported/malformed credential parameters | `UNSUPPORTED_VERSION` or `INVALID_RECORD`; never run attacker-controlled unbounded work. |
| RNG, derivation, or comparison backend unavailable/fails | Stable `CRYPTO_UNAVAILABLE`, `CRYPTO_DERIVATION_FAILED`, or `INVALID_CREDENTIAL_RECORD`; do not fall back to another algorithm or parameter set. |
| Secure credential missing/unreadable/create failure | Stable secure-store error; do not treat it as an empty credential or fall back to AsyncStorage. |
| Storage read/write/JSON/record error | Preserve the storage foundation's structured code; do not convert it to an empty collection or a login failure. |
| Cross-store journal/recovery incomplete | `INCOMPLETE_OPERATION` or `INTEGRITY_VIOLATION`; preserve non-secret recovery intent and do not claim rollback or success. |
| Authenticated operation violates role/ownership | `FORBIDDEN`; do not expose another account's personal records. |

## 9. Test and platform acceptance plan

### Unit and integration coverage

- Android and iOS credential adapters: independently verified
  PBKDF2-HMAC-SHA-256
  known-answer test vectors, including a fixed 32-byte test vector; exact UTF-8
  including supplementary Unicode; decoded salt-byte parity; output length;
  random salt length/uniqueness; valid and malformed parameters; backend error
  mapping; equal/unequal comparisons; differing first/middle/last bytes; and
  rejection of unequal/malformed verifier lengths. Verify each vector against
  two independent implementations before adopting it as a test oracle, and
  require byte-for-byte parity between Android and iOS.
- Secure credential store on each platform: write/read/delete, missing entry,
  malformed payload, native failure mapping, app restart, backup/restore and
  uninstall/reinstall behavior, and maximum supported serialized record size.
- Cross-store recovery: inject termination/failure before and after each
  journal, SecureStore write/read-back, AsyncStorage write/read-back, session,
  and bootstrap step. Verify idempotent replay, no duplicate account/admin,
  no credential bytes in the journal, and explicit handling of orphaned or
  missing secure entries.
- Legacy migration (deferred; not an MVP acceptance gate): test each known old
  role, verified bootstrap provenance,
  supported and unsupported credential parameters, interruption before/after
  secure read-back and User sanitization, mixed old/new records, session
  invalidation, no legacy credential copied into a journal/backup/log, and
  manual recovery for unknown roles or ambiguous administrators.
- User/authentication: registration success, field validation, confirmation and
  terms, only `USER` can be publicly registered, role cannot be supplied,
  duplicate and concurrent duplicate email, generic login failures, disabled
  user, credential mismatch, unsupported version, login password boundaries
  (1 and 128 code points accepted; 0 and 129 rejected), and
  no session after failed login.
- Bootstrap: exactly one admin, no bootstrap with unexpected users, duplicate
  or concurrent attempts, malformed/mismatched metadata, interruption at each
  journal/write/verification stage, recovery without duplicate user, session
  failure after successful bootstrap, and public registration blocked until
  completion.
- Session: absent/malformed/corrupt session, missing/disabled user, stale
  `authVersion`, current role loaded from User rather than session, restore after
  restart, logout persistence failure, and invalidation after credential/status
  change.
- Authorization boundary: regular user cannot act on another user's records or
  invoke administrator operations; administrator receives only approved
  monitoring/aggregate data and cannot access task details; screen-supplied
  owner/role values are ignored.
- Persistence regression: preserve the existing seven database test suites and
  verify session/bootstrap journal recovery through the real AsyncStorage
  foundation plus the cross-store recovery protocol. Add no repository-side
  authorization logic.
- UI/navigation: setup gates, email-only login, role-based root selection,
  reset/no back navigation into auth after success, logout reset, generic auth
  messaging, and clearing password/confirmation fields on success and failure.

### Android verification before platform acceptance

1. Pin and inspect exact package/peer versions against Expo SDK 58. Do not add
   packages until dependency approval; use the SDK-compatible Expo installer
   for Expo packages when authorized.
2. Build the Android app with the approved Expo prebuild/config-plugin path and
   custom development/release binary. Record SDK, RN, Nitro, Quick Base64,
   Gradle/NDK, build mode, and device/runtime.
3. Run independently verified PBKDF2-HMAC-SHA-256 vectors and validate Expo
   Crypto async RNG and SecureStore read/write/delete on the built app.
4. Benchmark the same 32-byte derivation path on representative Android
   emulators and physical devices. Record enough samples for meaningful
   median/p95, cold/warm runs, and UI responsiveness.
5. Validate the selected 600,000-iteration profile on representative physical
   Android and iOS devices and record median/p95 and UI responsiveness. If
   measurements show it is unsuitable, request an explicit profile decision;
   never silently reduce or vary the work factor.

### iOS verification before platform acceptance

1. Build the iOS app with the approved Expo prebuild/config-plugin path and
   custom development/release binary; record Xcode, CocoaPods, SDK/RN/native
   peer versions, build mode, and physical/simulator runtime.
2. Run the same independently verified PBKDF2 vectors, UTF-8 cases, comparison
   cases, and async RNG checks as Android; require exact output parity.
3. Validate SecureStore Keychain read/write/delete, accessibility behavior,
   payload-size limits, app restart, backup, and uninstall/reinstall semantics.
4. Benchmark on representative iOS simulators and physical devices and record
   median/p95 and UI responsiveness against the same approved target.

Android and iOS are both required acceptance targets. Web authentication
remains out of scope.

## 10. Implementation status and remaining sequence

The initial source foundation and service/navigation layers have been
implemented for the fresh-install MVP. The sequence below records remaining
verification and future work; it is not evidence that these checks have passed.

1. Keep the MVP limited to fresh installations; defer legacy-data migration
   until after the core application workflows work.
2. Verify the configured PBKDF2 profile and native adapters in the root app on
   Android and iOS, including
   known-answer vectors, RNG, fixed-length comparisons, SecureStore lifecycle,
   app restart, backup/reinstall behavior, and responsiveness.
3. Add failure-injection coverage for all cross-store journal states, ambiguous
   SecureStore outcomes, malformed/conflicting records, and manual recovery.
4. Do not block fresh-install authentication on deferred legacy migration.
   Implement task-domain services with service-level role/ownership checks
   before exposing task-management UI.

## 11. Unresolved technical and product decisions

1. **PBKDF2 policy:** The MVP selects parameter version 1 and 600,000
   iterations; verify the profile on representative Android/iOS hardware and
   define a future parameter-version migration policy before changing it.
2. **Native crypto backend:** Quick Crypto 1.1.10 is the backend currently
   wired into the shared adapter, but it is not accepted for production until
   root-app Android and iOS builds/runtime tests verify parity, comparison,
   and responsiveness.
3. **SecureStore policy:** Confirm keychain accessibility, biometric policy
   (if any), SecureStore payload/backup settings, and how iOS Keychain entries
   surviving reinstall should be surfaced to the user. Biometric gating is not
   part of the approved initial flow.
4. **Secure orphan recovery:** Decide whether to add a bounded secure index or
   require an operator-confirmed reset for unenumerable orphan entries. Never
   auto-delete an unknown SecureStore item.
5. **Legacy data edge cases:** Define operator recovery for unsupported legacy
   PBKDF2 parameters, unknown roles, absent/mismatched bootstrap provenance,
   or multiple administrator candidates. The safe default is preserve-and-block,
   not a silent role/credential conversion.
6. **Platform acceptance:** Identify minimum Android/iOS versions and
   representative devices/build channels for build, storage-lifecycle, and
   performance tests.
7. **Bootstrap operations:** Define how the authorized operator reaches and
   completes first-run Administrator Setup and handles a device with already
   populated legacy data.
8. **Remaining product scope:** Confirm whether password recovery,
   account-disable operations, administrator management beyond monitoring,
   social sign-in, or multiple-account switching should be considered in a
   later milestone; none is part of this initial design.

## 12. Evidence and references

### Repository evidence

- `docs/AUTHENTICATION_DESIGN.md` — approved shared Android/iOS auth/session
  contract, SecureStore credentials, session rules, roles, and validation.
- `docs/DATA_MODEL.md` — approved User/Credential separation and exact role
  values; D19 in `docs/DECISIONS.md` records the selected MVP work factor.
- `docs/STORAGE_DESIGN.md` — approved AsyncStorage/SecureStore boundary,
  cross-store recovery protocol, and staged legacy migration; the current
  source implements the cross-store registration/bootstrap coordinator, while
  legacy migration remains deferred.
- `src/database/asyncStorageAdapter.js` and `src/constants/storageKeys.js` —
  implemented AsyncStorage recovery coordination and current auth-related
  singleton keys.
- `package.json`, `app.json`, `App.js`, and
  `src/screens/{LoginScreen,RegisterScreen,WelcomeScreen}.js` — current
  dependencies, Expo config, native stack, and placeholder screens.
- `src/database/userRepository.js` and `src/database/entityValidators.js` —
  UserRepository returns credential-free public User projections, and the
  validator rejects embedded password/credential material and noncanonical
  role values.
- `quick-crypto-spike/` — separate native crypto spike, not the main app and not
  evidence of iOS or root-app authentication acceptance.

### Platform documentation

- [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/)
- [Expo SDK 58 Crypto API](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)
- [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/)
- [Expo SDK 58 SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/)
- [Expo SDK 58 SecureStore config plugin](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/#configuration-in-app-config)
- [Quick Crypto 1.1.10 README](https://github.com/margelo/react-native-quick-crypto/blob/v1.1.10/README.md)
- [Quick Crypto setup guide](https://margelo.github.io/react-native-quick-crypto/docs/introduction/complete-setup)
