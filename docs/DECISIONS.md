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
- **Status:** Confirmed and final for the working project. Whether this satisfies the formal course database requirement remains an academic validation question; it does not reopen the selected provider.

## D4 — Monitor-only administrator permissions

- **Decision:** Administrators may monitor registered users and view aggregate application statistics. They may not see personal task details, impersonate users, or manage user tasks.
- **Reason:** This is the agreed privacy boundary for the working specification.
- **Consequences / trade-offs:** Administrator views and operations must remain aggregate and monitoring-focused. Local role checks alone do not provide server-enforced authorization.
- **Status:** Confirmed and final for the working project. Acceptance of the deviation from the formal academic permission model may require instructor confirmation.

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

- **Decision:** Keep the current working specification visible as distinct from the supplied formal design report. Differences include AsyncStorage instead of SQLite, monitor-only administrator permissions instead of broader administrative access, and the working additions/rules for projects, priority, personal categories, and recoverable deletion.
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

- **AsyncStorage and the course database requirement:** AsyncStorage is the final approved persistence technology for this project and will not be reconsidered. The supplied formal design report specifies SQLite, so instructor confirmation is needed to establish whether this deviation satisfies the course database requirement.
- **Administrator permissions versus formal design:** The formal design grants administrators broader permissions, including account/category management and application-wide task views. The working specification limits administrators to monitoring registered users and aggregate statistics. The instructor must confirm acceptance of this permission change.
- **Other material model differences:** The working model includes projects, Low/Medium/High priority, personal categories, and recoverable soft deletion; these are absent or differ from the supplied formal model. Confirm that the course accepts these deviations before final academic submission.
- **Other academic deviations:** Review other differences between the working specification and formal design with the instructor only where course acceptance is affected. M2-A record shapes, migration/recovery approach, and reminder lifecycle are specified in the design documents; Expo-compatible crypto APIs, calibrated PBKDF2 work factor, identifier generation, and platform notification API behavior remain implementation dependencies for M2-B.

No instructor approval is currently recorded in this register. Until validation is received, the decisions above remain the working project direction and the formal design remains a separate historical reference.

## M2-A design decisions

Detailed M2-A specifications are in [DATA_MODEL.md](DATA_MODEL.md),
[STORAGE_DESIGN.md](STORAGE_DESIGN.md), and
[AUTHENTICATION_DESIGN.md](AUTHENTICATION_DESIGN.md). Their architecture context
is in [ARCHITECTURE.md](ARCHITECTURE.md).

## D9 — Separate collection and singleton storage keys

- **Decision:** Store domain records in separate JSON-array collections for users,
  categories, projects, tasks, and reminders. Store session and bootstrap state in
  separate singleton keys.
- **Reason:** Separate collections reduce read/write scope and preserve a
  collection read-modify-save CRUD pattern.
- **Consequences / trade-offs:** Cross-record operations must prevalidate multiple
  collections and handle partial-write or reconciliation limitations because
  AsyncStorage has no transactions.
- **Status:** Confirmed for M2-A design.

## D10 — Password credential representation

- **Decision:** Store only a unique random per-user salt and a versioned
  PBKDF2-HMAC-SHA-256 verifier (32-byte derived value plus recorded parameters),
  never plaintext passwords or reusable password-derived session credentials.
- **Reason:** Passwords must not be recoverable directly from local storage.
- **Consequences / trade-offs:** M2-B must verify Expo SDK 58-compatible random
  and PBKDF2 APIs/libraries and calibrate the iteration count. Local authentication
  remains vulnerable to device-owner access, offline guessing, and storage edits.
- **Status:** Algorithm and credential format confirmed for M2-A; compatible
  implementation and calibrated parameters remain M2-B dependencies.

## D11 — Persistent session with launch and operation revalidation

- **Decision:** Persist one session singleton with user ID, authentication version,
  issuance time, and last-validation time. It has no fixed time-based expiration.
  Revalidate user existence, active account status, role, and authentication
  version on launch and before each protected service operation. Derive role from
  the current User record; do not trust session role data.
- **Reason:** A persisted session allows launch recovery and role-aware navigation
  without a remote backend.
- **Consequences / trade-offs:** Sessions can be tampered with locally and persist
  until logout, account disablement, credential change, invalid user state, or
  explicit future policy change.
- **Status:** Approved M2-A working assumption; no 30-day expiration remains.

## D12 — Recoverable lifecycle integrity

- **Decision:** Soft-delete tasks and personal categories/projects. Existing task
  references to a deleted category remain historical but cannot be newly assigned;
  restore the category to make them usable. Clear project references rather than
  deleting tasks when a project is deleted. Keep completion/reopen events in task
  history. Cancel reminder records on completion/trash and remove them only on
  permanent task deletion; restoration requires explicit reminder reactivation.
- **Reason:** These rules preserve task history and personal data without silent
  cascades.
- **Consequences / trade-offs:** Cross-record cleanup and restoration must be
  explicit, and project restoration does not automatically reattach tasks.
- **Status:** Confirmed for M2-A design.

## D13 — Serialize collection mutations and journal cross-collection writes

- **Decision:** Serialize all repository access through a shared in-process
  mutex/queue per AsyncStorage key; hold multiple keys in sorted order for
  coherent multi-key operations. For multi-key writes,
  prevalidate all collections and write an idempotent redo intent before saving
  desired collection values; startup reconciles pending intents before exposing
  affected data.
- **Reason:** Prevent lost updates within a collection and provide a practical
  recovery path for interrupted cross-collection operations while preserving
  Lab 03 collection CRUD.
- **Consequences / trade-offs:** This is not a transaction, rollback guarantee,
  or cross-process lock. A failed operation may remain pending and must report
  `INCOMPLETE_OPERATION` until reconciliation succeeds.
- **Status:** Confirmed for M2-A design.

## D14 — One-time administrator bootstrap and registration gate

- **Decision:** Require guarded first-run setup of exactly one initial
  administrator before enabling public registration. Bootstrap writes the admin
  record and completion metadata through the cross-collection redo journal.
  Public registration always creates `regularUser`; it can never create another
  administrator.
- **Reason:** Prevent ordinary registration from acquiring administrator role
  and recover cleanly if account and bootstrap metadata writes are interrupted.
- **Consequences / trade-offs:** Setup remains local and can be bypassed by a
  device owner; inconsistent bootstrap state blocks setup and requires explicit
  reconciliation rather than creating another admin.
- **Status:** Confirmed for M2-A design.

## D15 — UTC instants for deadlines and reminders

- **Decision:** Interpret user-selected device-local date/time values at entry,
  convert them to UTC ISO-8601 instants for persistence, and display them in the
  current device time zone. Reminder schedules are fixed instants and do not
  shift when the device time zone changes.
- **Reason:** A single instant representation makes overdue and notification
  comparisons consistent across launches and time-zone changes.
- **Consequences / trade-offs:** Ambiguous/nonexistent daylight-saving local
  times need explicit input resolution; deadline-relative reminder behavior is
  outside the initial model.
- **Status:** Confirmed for M2-A design.

## D16 — Canonical email and owner-scoped name uniqueness

- **Decision:** Normalize email with Unicode NFC, surrounding trim, and
  lowercase of the full address; use the exact normalized value for unique
  account checks. Normalize category/project names with NFC and trim, then
  enforce case-insensitive uniqueness within their applicable global or owner
  scope (active names only).
- **Reason:** Registration, lookup, and restoration must apply duplicate rules
  consistently across the same JSON collections.
- **Consequences / trade-offs:** The entered email display casing is not needed
  for identity; category/project restoration can be blocked by a name collision.
- **Status:** Confirmed for M2-A design.

## D17 — Initial field length limits

- **Decision:** Use Unicode code-point limits: full name 1–120, email 3–254,
  registration password 8–128 (login 1–128), category name 1–60, project name
  1–80, task title 1–200, category description up to 1,000, project description
  up to 2,000, and task description up to 5,000. Blank optional descriptions
  normalize to `null`.
- **Reason:** Consistent limits reduce invalid/unbounded local records and make
  screen validation predictable.
- **Consequences / trade-offs:** Implementations must count Unicode code points,
  not UTF-16 code units, and use these limits consistently at service and
  persistence boundaries.
- **Status:** Confirmed for M2-A design.
