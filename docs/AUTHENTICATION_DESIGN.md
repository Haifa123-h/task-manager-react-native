# M2-A Authentication and Session Design

This document specifies proposed local authentication and navigation integration.
It does not implement authentication, sessions, AsyncStorage, or navigation.

User and reminder fields are defined in [DATA_MODEL.md](DATA_MODEL.md),
persistence and recovery contracts in [STORAGE_DESIGN.md](STORAGE_DESIGN.md),
and overall layering in [ARCHITECTURE.md](ARCHITECTURE.md).

## Security boundary

Local-only authentication cannot prove identity or enforce authorization against
a person who controls the device, app storage, backups, or process. UI role checks
and local repository checks are application safeguards, not server-enforced
security. No plaintext password or reusable secret must be stored.

The design also cannot prevent a device owner from editing AsyncStorage JSON,
installing another build, or bypassing the app. Aggregate statistics and personal
records must still avoid over-disclosure in the app UI, but local storage remains
tamperable.

This design enforces application-level least privilege: public registration
always sets `role=regularUser`; administrator operations expose registered-user
monitoring and aggregate statistics only; personal task details are not returned
to administrator screens or services. These checks remain bypassable by a device
owner and are not a server security boundary.

## Password credential derivation

Store a `passwordCredential` object on User with:

- `algorithm`: versioned identifier `PBKDF2-HMAC-SHA-256`;
- `parametersVersion`: parameter/encoding contract version;
- `parameters`: iteration count and output length (32 bytes);
- `salt`: a unique, cryptographically random salt of at least 16 bytes, encoded
  as unpadded base64url;
- `derivedKey`: the 32-byte PBKDF2 result, encoded as unpadded base64url;
- `updatedAt`: UTC timestamp of the credential change.

Registration treats the submitted password as its exact UTF-8 byte sequence
(without Unicode normalization), generates a fresh random salt for every account,
and derives the stored verifier from that byte sequence, salt, and recorded
parameters.
Login repeats derivation using the stored values and compares fixed-length bytes
in constant time. The salt is not secret. Parameters are stored with each user
so future changes can verify old credentials and deliberately re-derive after a
successful login. Do not store plaintext passwords, reversible encryption, or a
password-derived session token.

No cryptographic package or Expo API is selected or claimed compatible in M2-A.
M2-B must verify an Expo SDK 58-compatible cryptographically secure random source
and PBKDF2 implementation, verify behavior on supported platforms, and calibrate
an iteration count on slower supported devices. This is an implementation
dependency decision, not permission to replace the derivation approach or
storage provider. Passwords must never appear in logs, analytics, exception text,
form error messages, crash metadata, or operation identifiers; errors use generic
codes and messages only.

## Registration

Registration collects:

- Full name
- Email
- Password
- Password confirmation
- Terms acceptance

Social sign-in and password recovery remain out of scope until separately
implemented.

### Registration validation

- Full name: NFC-normalize and trim; require 1–120 Unicode code points.
- Email: NFC-normalize and trim; require a syntactically valid address of 3–254
  Unicode code points, then lowercase the full address into `emailNormalized`.
- Password: required, 8–128 Unicode code points, and with no rule more complex
  than what the UI can clearly communicate.
- Password confirmation: required; must exactly match the password.
- Terms: must be accepted.
- Duplicate account: compare against `emailNormalized` in the user collection.

Registration must not collect or accept a role. The only permitted role is
`regularUser` for public registration. Public registration is unavailable until
the guarded first-administrator bootstrap is complete; after setup, every public
registration creates only regular users.

### Registration workflow

1. The Register screen validates fields and surfaces field-level errors.
2. The authentication service receives a registration request with plaintext
   password only in transient memory.
3. It normalizes and validates email.
4. It reads the user collection and rejects an existing normalized email.
5. It verifies that no administrator role is being requested.
6. It creates a unique random salt and PBKDF2-HMAC-SHA-256 verifier using the
   versioned parameters described above.
7. It creates a User record with:
   - a stable unique ID;
   - active account status;
   - `regularUser`;
   - creation and update timestamps.
8. It appends the record to the user collection and initializes the new user's
   session as one journaled operation over the user and session keys. Under the
   user-key lock, it rechecks `emailNormalized` immediately before preparing the
   journal so concurrent registrations cannot create duplicates.
9. It clears password and confirmation values from screen state.
10. It resets navigation to the regular-user application navigator.

The journal commits user and session desired values together as a recoverable
operation. Return success only after both values are verified and the journal is
cleared. If the operation is incomplete, return `INCOMPLETE_OPERATION`; startup
replays it before exposing either key. The screen must not claim registration
failed or invite an immediate duplicate retry when the operation may be pending.

## Login

Login initially uses email as the identifier. The existing UI includes an
email-or-username affordance, but no username field or identity exists in the
current User design. M2-A therefore defines username login as out of scope and
requires the screen to accept an email address only for implementation.

### Login validation

- Email: required and syntactically valid after normalization.
- Password: required and no more than 128 Unicode code points; login does not
  require the registration minimum so it can verify any stored credential.
- Account status: must be `active`.

Login must use a generic invalid-credentials response. It must not disclose
whether the email exists.

### Login workflow

1. The Login screen validates input.
2. The authentication service normalizes email and reads the user collection.
3. It finds the account by `emailNormalized`.
4. It derives a verifier from the supplied password and the stored salt.
5. It performs a constant-time comparison of the derived credential.
6. If verification fails or the account is disabled, it returns the same generic
   authentication error.
7. While holding user and session key locks, it revalidates that the account is
   still active and the credential version is unchanged, then creates or replaces
   the session singleton.
8. It updates navigation according to the user's role.
9. It clears password state.

No session is created after a failed login. Password attempts may be rate-limited
in memory only, but this cannot prevent local storage manipulation.

## Reusable validation rules

All screens receive field and operation errors from services rather than parsing
storage errors directly.

- **User registration:** full name, normalized email, 8–128 code-point password,
  exact confirmation, terms acceptance, and duplicate email.
- **Login:** normalized email and required password.
- **Email:** Unicode NFC-normalize, trim, lowercase the full address, reject
  whitespace inside it and malformed syntax, and compare the exact normalized
  value.
- **Password:** registration requires 8–128 Unicode code points; login requires
  1–128. Clear password values after success or failure. Stronger complexity
  rules are not assumed.
- **Category name:** NFC-normalize and trim; require 1–60 Unicode code points;
  enforce case-insensitive uniqueness within the system set or owner's personal
  set.
- **Project name:** NFC-normalize and trim; require 1–80 Unicode code points;
  enforce case-insensitive uniqueness among that owner's active projects.
- **Task title:** trim; require 1–200 Unicode code points.
- **Task description:** optional; trim; blank becomes `null`; maximum 5,000
  Unicode code points.
- **Category description:** optional; trim; blank becomes `null`; maximum 1,000
  Unicode code points.
- **Project description:** optional; trim; blank becomes `null`; maximum 2,000
  Unicode code points.
- **Deadline:** optional. Convert a chosen device-local date/time to an
  ISO-8601 UTC instant on save and display it in the current device time zone.
  Reject values that cannot be resolved consistently. Past deadlines are valid.
- **Reminder schedule:** require a valid UTC instant later than creation/current
  time and an active task owned by the authenticated user. Reminders are fixed
  instants and do not shift when device time zone changes; deadline-relative
  reminders are outside the initial model.

Services return a predictable result envelope: `{ok, data, error}` where `error`
has a stable `code`, safe `message`, and optional `fieldErrors` map. Codes include
`VALIDATION_FAILED`, `DUPLICATE_EMAIL`, `INVALID_CREDENTIALS`, `SESSION_INVALID`,
`BOOTSTRAP_REQUIRED`, `STORAGE_READ_FAILED`, `STORAGE_WRITE_FAILED`, `INVALID_JSON`,
`INVALID_RECORD`, `FORBIDDEN`, `CONFLICT`, `UNSUPPORTED_VERSION`,
`INTEGRITY_VIOLATION`, and `INCOMPLETE_OPERATION`. Disabled and unknown accounts
share the same generic `INVALID_CREDENTIALS` response. Screens show field-level
validation inline and concise actionable operation messages. Never display raw
storage exceptions, credential values, malformed storage payloads, or passwords.

## Session

The session singleton contains:

| Field | Type | Rules |
|---|---|---|
| `userId` | string | Required; references an existing active user. |
| `authVersion` | integer | Must equal the current User record's auth version. |
| `issuedAt` | string | Required session creation time. |
| `lastValidatedAt` | string | Optional; updated after launch validation or protected-operation checks. |

The session must not contain plaintext password, password-derived key, or an
authentication secret reused outside the app.

### Launch initialization

After storage version/reconciliation checks and bootstrap-state evaluation, on
application launch:

1. Read session state.
2. If absent or malformed, treat the app as signed out.
3. Read and validate the referenced user record.
4. Require `accountStatus=active`.
5. Obtain role only from the validated current User record; never trust a role
   copied into session state.
6. Require `authVersion` to match the current User record.
7. If valid, initialize the role-specific application navigation.
8. If invalid or stale, remove session state and initialize the authentication
   navigator.

Storage read failure should return a recoverable session-state error. The app
must not silently replace an unreadable valid session with a permanent signed-out
state without informing the session service and, when appropriate, the UI.

### Role availability

The authenticated user object exposes `id`, `fullName`, `emailNormalized`,
`role`, and `accountStatus`. Role is available to navigation and UI presentation
only. Every operation must re-read or retain a trusted service-level session and
verify role and ownership before authorization.

Administrator navigation may expose registered-user monitoring and aggregate
statistics only. It must not expose personal task lists or ownership data.

### Session lifetime and invalidation

**Approved M2-A working assumption:** a local session has no fixed time-based
expiration. It remains valid until explicitly invalidated, supporting offline
use without periodic network checks. This is a local convenience policy, not
proof of identity. On every launch and before each protected service operation,
re-read the user by `userId`; require the user to exist, be active, and have a
recognized role, and compare `authVersion`. Role always comes from the current
User record. Update `lastValidatedAt` after successful revalidation. Invalidate
the session on:

- logout;
- account disablement;
- password credential update;
- user removal or account deactivation;
- evidence of session-record or role inconsistency.

There is no 30-day expiration or sliding inactivity rule in this design. A
future change requires a new product decision; instructor approval is not needed
for this local-session assumption unless a course rule explicitly imposes it.

## Logout

Logout:

1. removes or clears the session key;
2. does not delete user or task data;
3. resets the React Navigation state to `Welcome` or an unauthenticated
   auth-flow entry route;
4. clears any in-memory authenticated user and role;
5. clears transient form and credential state;
6. reports storage cleanup failure because session cleanup must not be silently
   swallowed.

If session cleanup fails, the app must not claim logout succeeded and must route
to a signed-out fallback only after in-memory state is cleared. The persistence
failure remains visible to the caller.

## Administrator initialization

Bootstrap metadata has `state` (`required` or `complete`), an
operation ID, and on completion the first administrator's user ID and UTC
completion time. Setup is required only when no users/admin exist and metadata is
absent or `required`. In-progress setup exists only as an active journal intent,
not as a separately persisted state. A completed state is valid only when exactly one
administrator exists and its ID matches metadata. No second administrator can
be created in the initial scope. Other combinations are integrity errors, not
invitations to create another administrator. Public registration remains gated
until bootstrap is complete.

Exactly one initial administrator is created through a serialized operation
guarded by the cross-collection journal in `STORAGE_DESIGN.md`:

1. Acquire the bootstrap/global operation lock; re-read users, bootstrap state,
   and any pending journal.
2. Reject setup if an administrator exists, setup is complete, any unexpected
   user exists before bootstrap, or another setup is in progress.
3. Collect full name, normalized email, password, and confirmation through a
   setup-only flow outside public registration.
4. Prepare one `administrator`, `active` User and matching `complete` metadata.
   Prevalidate both desired collections.
5. Persist both desired values through one redo-journal operation. Initialize an
   administrator session only after verification confirms both values.

Normal registration always assigns `regularUser` in the authentication service;
it ignores or rejects any caller-supplied role. Concurrent or repeated bootstrap
attempts serialize and recheck under the same lock; after the first admin exists,
the next attempt is rejected.

If the user collection is saved but bootstrap metadata fails, retain the journal
and return `INCOMPLETE_OPERATION`; setup stays blocked. On startup, reconciliation
replays the intended user and metadata values, then validates that exactly one
initial admin matches the metadata. It does not create a second user. If the
journal is unavailable/corrupt and an administrator exists without matching
metadata, startup enters an integrity state and permits neither another setup
nor success. If more than one initial administrator exists, report an integrity
violation and do not choose or delete one automatically.

If the admin and bootstrap records are complete but the subsequent session write
fails, keep bootstrap complete, report the session storage error, and let the
administrator sign in normally. Never repeat setup to recover a session failure.

This flow is only a safe application-level strategy. It is not server-enforced.
Anyone with device-storage access or enough app-control ability may bypass a
local bootstrap flag or modify the stored role. The implementation must also
avoid hardcoded administrator passwords and credential seeds.

The setup screen and operator's first-run procedure are M2-B implementation
details. They must be reachable only through the guarded initial state, use no
reusable hardcoded password/PIN, and never let public registration request the
administrator role. A device owner can still edit local records or bypass the
app; local bootstrap cannot guarantee privileged identity against that threat.

## Navigation integration

The existing application is a native stack containing Welcome, Login, and Register.
The target design retains React Navigation but adds bootstrap, authentication, and
role-aware root state:

- First-run bootstrap-required state: administrator setup only; public Register,
  Login, and normal app routes are gated until bootstrap completes.
- Signed-out state:
  - Welcome
  - Login
  - Register
- Regular-user state:
  - personal task management application navigator
- Administrator state:
  - administrator monitoring and aggregate-statistics navigator

Authentication state determines the root navigator. Role determines which
application navigator is mounted after session validation.

Authenticated users must not retain or return to authentication routes through
back navigation. The root navigator reset or conditional route structure must
remove authentication screens from the active stack. If deep-link or route-state
restoration is later used, route authorization must still be checked at the
screen/service boundary.

Logout resets the root navigator to the signed-out entry route and clears stale
role state. UI route visibility is not an authorization control; repositories
and services enforce user ownership and role boundaries.

The current login and registration alerts are UI placeholders. Later authentication
implementation will follow the approved local AsyncStorage architecture described
in [STORAGE_DESIGN.md](STORAGE_DESIGN.md); the alerts do not define persistence
behavior.
