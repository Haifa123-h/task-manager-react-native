# M2-A AsyncStorage and Secure Credential Storage Design

This document records the approved persistence architecture for Android and
iOS. It does not itself add dependencies or implementation code; current source
status and remaining migration/platform gates are listed below.

The records and lifecycle rules are defined in [DATA_MODEL.md](DATA_MODEL.md);
authentication and session operations are in
[AUTHENTICATION_DESIGN.md](AUTHENTICATION_DESIGN.md). Overall layering and
implementation status are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Status

AsyncStorage remains the established provider for ordinary application records.
Password Credential records are the explicit exception: store them through a
dedicated platform adapter backed by Expo SecureStore. No SQL, remote database,
cloud synchronization, or alternative provider for ordinary records is proposed.
The source now implements the storage foundation, ordinary repositories,
SecureStore credential adapter, and initial cross-store journal recovery.
Migration of legacy embedded credentials/roles and native Android/iOS recovery
verification remain outstanding.

## Collection strategy

Store five ordinary domain collections and four supporting singleton keys:

| Key | Value |
|---|---|
| `taskmanagerrn:storage:metadata:v1` | JSON storage metadata, migration state, and reconciliation status |
| `taskmanagerrn:users:v1` | JSON array of User records |
| `taskmanagerrn:categories:v1` | JSON array of Category records |
| `taskmanagerrn:projects:v1` | JSON array of Project records |
| `taskmanagerrn:tasks:v1` | JSON array of Task records |
| `taskmanagerrn:reminders:v1` | JSON array of Reminder records |
| `taskmanagerrn:session:v1` | JSON singleton Session record or null |
| `taskmanagerrn:bootstrap:v1` | JSON singleton state (`required`/`complete`), initial administrator ID, and completion time |
| `taskmanagerrn:operation:v1` | JSON singleton journal for one AsyncStorage or cross-store operation, or absent when idle |

Separate collections isolate reads and writes and preserve the course-style array
CRUD approach. User records contain identity/profile, role, account status, and
`authVersion`; they do not contain password credentials. The session and
bootstrap values are singleton state, not domain collections. Keys include a
logical format version to allow future migration. AsyncStorage is the approved
ordinary-data provider. Its Expo-compatible package/version and API use are
implementation checks, not an open provider choice.

## Secure credential storage

The shared initial `CredentialStore` contract is `get(userId)` and
`create(userId, credential)`, where create is allowed only when the deterministic
key is absent and the operation coordinator holds the matching exclusive lock.
There is no credential update or delete operation in the initial product
contract. Its logical key is
`taskmanagerrn:credential:v1:<userId>`; the stable user ID is an identifier, not
a password or credential secret. Android and iOS adapters use the SDK-compatible
Expo SecureStore API and translate native errors to stable service errors. A
missing credential is distinct from a SecureStore read failure. Malformed
records are integrity errors; never treat them as absent, fall back to
AsyncStorage, or delete them automatically.

The SecureStore value contains the Credential record defined in
[DATA_MODEL.md](DATA_MODEL.md), including the exact PBKDF2 metadata, salt, and
derived verifier. Password text is never persisted. Operation IDs may be stored
in the secure value's envelope for journal reconciliation; the AsyncStorage
journal stores only the secure key reference and expected non-secret identity
metadata, never a password, salt, verifier, derived key, or credential digest.
All reads/writes go through the shared adapter and cross-store coordinator.

SDK 58 documents different native backing behavior: Android encrypted
SharedPreferences backed by Android Keystore; iOS Keychain generic-password
items. Android SecureStore data is not retained after uninstall and its
undecryptable items must be excluded from Auto Backup. iOS Keychain entries may
survive reinstall with the same bundle ID. Values must remain small (the SDK
documentation notes historical iOS rejection around 2048 bytes); adapter code
must handle native errors. Biometric-gated access and keychain accessibility
policy require explicit product/security approval. SecureStore availability on
Expo Go does not remove the need for root-app testing; the selected native crypto
backend separately requires its own development build/configuration.

The ordinary User collection is the source of known user IDs. Ordinary startup
validates User records and sessions without reading every SecureStore entry;
session restoration does not require the password credential. Login fetches and
validates the specific credential for its known User ID. A User with no
credential is an integrity condition: preserve its profile and owned data,
block login, and require explicit recovery. A pending journal identifies an
in-flight secure entry by user ID and operation ID. Expo SecureStore does not
provide a general key-enumeration API, so an unjournaled secure entry with no
User cannot be reliably discovered or automatically deleted, including after
iOS reinstall. Do not claim orphan cleanup; before production, decide whether
to add a bounded secure index or require an explicit operator-confirmed reset.

## Collection format

Each collection key contains a JSON array of complete records. Empty collections
are stored as `[]`, not `null`. A missing key is interpreted as an unread
collection only for initialization; dedicated initialization functions seed
system data and metadata explicitly. Normal repositories must distinguish missing
data from invalid or corrupt data.

Metadata should contain:

```text
{
  schemaVersion,
  createdAt,
  updatedAt,
  migrationStatus
}
```

Metadata is not a user-facing domain record. Migration code must read it before
opening collection repositories and must refuse to apply an unknown version.

## Read-modify-save operation

Every mutable repository operation follows the same pattern:

1. Read the stored JSON value.
2. If missing, apply repository-specific initialization rules.
3. Parse JSON and validate the collection shape.
4. Validate each record before applying the operation.
5. Deep-copy or create a replacement collection in memory.
6. Apply exactly one requested array operation.
7. Validate the complete resulting collection.
8. Save the updated JSON value.
9. Return a predictable result or structured error.

Storage methods must not mutate caller-owned values in place. Repositories must
serialize all writes for the same key to avoid read-modify-save races within the
process. Cross-record operations must prevalidate every affected collection before
the first save.

### Same-collection write serialization

#### Universal lock order

All storage coordination uses this one in-process hierarchy:

1. **Tier 0 — lifecycle gate.** Ordinary repository operations acquire the gate
   in shared mode. Cross-collection operations, journal recovery, and startup
   reconciliation acquire it in exclusive mode.
2. **Tier 1 — per-key queues.** After Tier 0 is held, acquire exact AsyncStorage
   key queues in ordinal lexical order. This includes `operation:v1` whenever
   inspecting or changing the journal. A single-key operation acquires just
   that key.

The lifecycle gate must be writer-preferring (or otherwise fair) so queued
exclusive recovery/cross-collection work cannot be starved by new shared
operations. Existing shared holders finish before the exclusive holder proceeds.

Never acquire Tier 0 or upgrade its mode while holding any Tier 1 key. Never
acquire Tier 1 keys in an order other than ordinal lexical order. The rule applies
to normal reads and writes, journal inspection/recovery, multi-key reads and
writes, and startup. A keyed queue tail recovers from a rejected operation before
admitting its next callback; a failed operation returns its own error and does
not poison later queued work.

The normal journal probe is a separate, short Tier 1 acquisition: hold only the
`operation:v1` key while reading it, release that key, then acquire the normal
operation's data keys. Those sets are never held together. Whenever two or more
Tier 1 keys must be held at once, acquire the whole set in ordinal lexical order.

#### Ordinary repository operations

1. Acquire the lifecycle gate in shared mode.
2. Acquire the `operation:v1` key queue, inspect the journal, then release that
   key queue while retaining the shared gate. No writer can change the journal
   while a shared gate holder exists.
3. If a pending intent exists, release every held key and the shared gate before
   requesting the exclusive gate. Reconcile under the exclusive procedure below,
   release it, and retry the original operation from step 1. Do not upgrade the
   gate in place.
4. If no intent exists, acquire the operation's collection/singleton keys in
   ordinal lexical order and hold them through read, parse, validation, array
   modification, serialization, save, and result handling. Reads use the same
   per-key queues. Multi-collection reads hold all required keys together for a
   coherent read view.
5. Release Tier 1 keys, then the shared Tier 0 gate.

This serializes each collection's complete read-modify-save sequence, not just
`setItem`, so two operations on `tasks:v1` cannot overwrite one another's
changes. Ordinary operations on independent keys may run concurrently because
they share Tier 0 and hold separate Tier 1 queues.

If a single-key storage write rejects, its result is an error even if the value
may have been written. A later queued operation starts with a fresh read and
validates it; stable IDs let create retries recognize an already-applied record.
Never turn a failed read/write into an empty collection or successful result.

#### Cross-collection operations and recovery

Acquire the lifecycle gate exclusively **before** acquiring any key queue. With
that gate held, acquire `operation:v1` and every involved collection/singleton
key in the same ordinal lexical order. Hold all locks through prevalidation,
journal preparation, deterministic collection writes, read-back verification,
commit marking, and journal removal. Ordinary operations cannot hold Tier 1 keys
while waiting for the exclusive gate: an ordinary operation that finds a pending
intent releases its Tier 1 keys and shared Tier 0 gate before requesting exclusive
access. Normal operations release Tier 1 keys before releasing Tier 0. The
exclusive request may wait for active shared holders to finish, but no holder can
be waiting for that exclusive request while still holding a key it needs. This
avoids a lock upgrade or per-key-to-global wait cycle.

After an incomplete operation releases its locks, a later ordinary access first
sees its pending journal at step 2, releases shared locks, then uses exclusive
recovery and retries. Startup takes the exclusive gate before any repository
access and follows the startup procedure below. Recovery uses low-level storage
primitives under the held lock context; it must not enqueue repository calls
again.

These locks coordinate callers in one JavaScript runtime only. They do not
protect against another process/runtime, manual storage edits, app termination,
device failure, or AsyncStorage implementation-level partial failure. This is
not a database lock, atomic transaction, or rollback guarantee.

## Repository responsibilities

Application services own business rules and authorization. Persistence modules:

- map stable storage keys;
- read, parse, validate, and save JSON collections;
- generate IDs or accept validated IDs from services;
- report storage, JSON, and record-validation errors;
- do not establish identity or derive authorization. Services provide the
  authenticated owner scope; repositories apply that scope to reads/mutations
  and reject owner mismatches as defense in depth;
- never silently treat a failed read or write as an empty collection.

Services and navigation do not call AsyncStorage directly. They call repositories
through application services or a repository interface. A cross-collection
coordinator passes a lock context to repository collection primitives so they do
not enqueue again and deadlock while the coordinator holds the per-key queues.

## Repository contracts

The following contracts are design-level names; implementation code is deferred.

Every repository operation returns a consistent result:

```text
{
  ok: boolean,
  data: value or null,
  error: {
    code,
    message,
    fieldErrors
  } or null
}
```

`fieldErrors` is an optional map of field names to readable validation messages.
Repository reads return `ok=true` and `data=null` when an entity is not found
only for explicit lookup operations. Normal collection reads must return data or
an error; they must not silently return an empty collection after a read failure.

### User repository

- `initializeSystem()`
- `findById(id)`
- `findByNormalizedEmail(normalizedEmail)`
- `listForAdministratorMonitoring()`
- `create(record)`
- `update(recordId, changes)`

User lookup returns identity/profile and account metadata only; it never reads or
returns a Credential record. Authentication first resolves a User by normalized
email, then obtains the Credential from `CredentialStore` using the stable User
ID. The User repository cannot fall back to embedded credential fields.
Administrator monitoring results contain only user ID, full name, normalized
email, account status, and account creation time, plus explicit aggregate
statistics. They never include password credentials, personal categories/
projects, or task details. `ADMINISTRATOR` access is read-only.

The monitor-only administrator has no account disable operation in the initial
scope. If a separately approved system operation changes status to `disabled`,
it increments `authVersion` and retains user-owned records.

### Category repository

- `initializeSystemCategories()`
- `listVisibleForUser(userId)`
- `findById(id, ownerId)` (system categories are globally readable; personal categories are owner-scoped)
- `createPersonal(record)`
- `updatePersonal(recordId, ownerId, changes)`
- `softDeletePersonal(recordId, ownerId)`
- `restorePersonal(recordId, ownerId)`
- `permanentlyDeleteIfUnused(recordId, ownerId)`

System categories are read-only to regular users. Repository-level ownership
checks protect personal categories even if called by an application service.

### Project repository

- `findById(id, ownerId)`
- `listByOwner(ownerId)`
- `create(record)`
- `update(recordId, ownerId, changes)`
- `softDelete(recordId, ownerId)`
- `restore(recordId, ownerId)`
- `permanentlyDeleteIfUnreferenced(recordId, ownerId)`

Project soft deletion is a cross-record operation. The service must update
referencing tasks and save the project and task collections predictably.

### Task repository

- `findById(id, ownerId)`
- `listActiveByOwner(ownerId)` (all non-trash tasks, including completed tasks)
- `listCompletedByOwner(ownerId)` (completed, non-trash subset)
- `listTrashByOwner(ownerId)`
- `create(record)`
- `update(recordId, ownerId, changes)`
- `complete(recordId, ownerId)`
- `reopen(recordId, ownerId)`
- `softDelete(recordId, ownerId)`
- `restore(recordId, ownerId)`
- `permanentlyDelete(recordId, ownerId)`

The repository must not allow another owner to read or mutate a task.

### Reminder repository

- `findById(id, ownerId)`
- `listByTask(taskId, ownerId)`
- `create(record)`
- `update(recordId, ownerId, changes)`
- `reschedule(recordId, ownerId, scheduledAt)`
- `cancelById(recordId, ownerId)`
- `cancelByTask(taskId, ownerId)`
- `restoreEligibleByTask(taskId, ownerId)`
- `deleteByTask(taskId, ownerId)`

Reminder operations must validate that the reminder owner and task owner match.
Reminder repositories persist schedule/state changes only; a later reminder
service coordinates OS permission and notification API calls and records their
outcomes. Repositories do not schedule notifications.

### Session and bootstrap singleton stores

These are supporting key-value stores rather than domain-entity repositories.
Session storage reads/writes the single session record through the same keyed
queue and journal-aware error contract. Bootstrap metadata is changed only by the
guarded bootstrap coordinator as part of the cross-store user+credential+
metadata operation; normal registration cannot write it.

## Cross-collection consistency and recovery

AsyncStorage has no multi-key transaction or relational constraints. For every
ordinary AsyncStorage-only operation spanning keys (for example task
create/update with category/project references,
reminder create with task ownership validation, project deletion, task
trash/restore, permanent task
deletion, or category lifecycle coordination), use a
single redo journal and an explicit consistency protocol:

1. Acquire the lifecycle gate exclusively, then acquire `operation:v1` and the
   involved per-key queues in ordinal lexical order. This follows the universal
   hierarchy above.
2. Read, parse, and validate every current collection and metadata value before
   the first write. Check ownership, references, and the complete proposed
   result. If any precondition fails, write nothing.
3. Serialize the complete desired replacement value for each affected key and
   write an operation intent to `operation:v1`. The intent includes an operation
   ID, kind, schema version, `state=prepared`, affected keys, desired serialized
   values (or equivalent complete redo payloads), and creation time. If the intent write
   reports failure, reread the journal: if the matching intent is present, return
   `INCOMPLETE_OPERATION` and leave recovery to replay it; if absent, write no
   collections. If the journal cannot be read, block the affected operation and
   report an integrity/storage error.
4. Write affected collections in deterministic key order. This order aids
   diagnosis; correctness comes from the durable redo intent, not the order.
5. Read back each affected key and validate it against the intended result.
6. Mark the operation committed in the journal, then remove the journal. A
   journal-clear failure is still an incomplete operation until startup or a
   later reconciliation verifies and clears it.
7. Return success only after verification and journal cleanup. If any write or
   verification fails, leave the intent when possible and return
   `INCOMPLETE_OPERATION` with the operation ID and affected entity/key context.

At startup, acquire the lifecycle gate exclusively before any repository access.
Acquire only the `operation:v1` key queue, inspect the journal, then release that
key queue. Dispatch by journal format and operation kind: legacy/current
AsyncStorage-only intents use the redo procedure in this section; cross-store
authentication and migration intents use the explicitly versioned protocol in
the following section and must inspect SecureStore before any replay. Never pass
a cross-store or migration record to the AsyncStorage-only redo handler. If an
AsyncStorage-only intent is present, its payload identifies the affected keys.
With the exclusive gate still held, acquire `operation:v1` and those affected
keys together in ordinal lexical order, then reread and verify the same operation
ID. If no intent is present, acquire `operation:v1` and all collections/singletons
needed for startup integrity validation together in ordinal lexical order, reread
the journal to confirm it is still empty, and validate the records. If an AsyncStorage-only prepared
intent exists, validate its schema and redo payload, then idempotently write all
desired collection values, read them back, validate them, mark/clear the intent,
and only then make those collections available. If the journal says `committed`,
verify the desired values and clear it; if verification differs, replay the valid
redo payload before clearing. This handles interruption after
some or all collection writes: replaying the desired arrays has the same result.
If replay fails, retain the intent, block mutations that touch its keys, surface
a recoverable storage-integrity state, and do not report the original operation
as successful. If journal contents are corrupt or incompatible, do not guess or
silently discard records; keep affected operations blocked and return an
integrity error for an explicit recovery path.

The calling service reports `INCOMPLETE_OPERATION` (not success and not a false
rollback claim), including whether startup reconciliation is pending. Screens
show a concise retry/recovery message; raw storage contents and exceptions remain
internal. This AsyncStorage-only protocol is best-effort crash recovery, not atomicity, isolation
across processes, or a rollback guarantee. The journal's payload size and
retention/backup policy must be checked against expected collection sizes in
M2-B.

Registration and administrator bootstrap also create a SecureStore credential;
they require the cross-store protocol below and must not use this AsyncStorage-
only helper as if it covered SecureStore. Category
lifecycle changes coordinate with task references under the cross-key
lock; soft deletion preserves existing references and permanent deletion requires
zero references. Project deletion updates task references. Task completion,
trash, restoration, and permanent deletion require reminder consistency.
Bootstrap updates the User, SecureStore Credential, and bootstrap metadata
through the cross-store protocol below. Its subsequent session write is a
separate AsyncStorage session operation; if that write fails, bootstrap remains
complete and the administrator signs in normally.
User deletion and a user-facing disable operation are outside the initial scope.
If an approved system operation disables a user, it increments `authVersion`,
invalidates sessions, and retains personal data.

### Journaled AsyncStorage and SecureStore coordination

The approved credential-storage boundary spans two stores, neither of which
offers a transaction with the other. The AsyncStorage journal is the durable
coordinator, not a claim of atomicity. The current `operation:v1` implementation
distinguishes ordinary `prepared`/`committed` AsyncStorage redo records from
versioned `credential-v1` cross-store records. Credential recovery inspects
SecureStore and follows its own state machine; it is not replayed through the
AsyncStorage-only handler. Existing AsyncStorage-only records remain
recoverable through their original path.

Initially supported cross-store writes are `registerUser` and
`bootstrapAdministrator`, both using the SecureStore `create` action for a
previously absent credential key. Credential replacement and account deletion
are not supported in the initial scope. If later approved, they require a
separately reviewed versioned-write/delete protocol; in particular, replacement
must preserve the old credential until the new credential and User metadata
are committed, and no cleanup may delete an entry whose ownership/state is
ambiguous.

The cross-store intent contains no credential secrets. It may contain ordinary
User/session/bootstrap data (including profile fields) in its prior/desired
AsyncStorage snapshots, so it remains local application data subject to the
same access, backup, and retention protections:

- schema/format version, stable `operationId`, operation kind, state, and UTC
  creation time;
- sorted affected AsyncStorage keys and exact prior and desired serialized
  values for those keys (these values contain no Credential record);
- secure action `create`, User ID, deterministic SecureStore key reference,
  and operation ID to expect in the SecureStore envelope;
- operation-specific preconditions, such as the target User ID and normalized
  email being absent, or bootstrap being required.

It must never contain a plaintext password, salt, verifier/derived key,
credential digest, or any secret copied from SecureStore. The secure value
contains the Credential record and its matching `operationId` envelope. The
deterministic key is `taskmanagerrn:credential:v1:<userId>`. Prior/desired
AsyncStorage snapshots make recovery compare-and-replay; unknown external state
is not overwritten.

Use the existing lifecycle gate as an exclusive gate for the full operation
and recovery. Acquire it before any key lock. The extended coordinator must
serialize every authentication operation through the same gate and acquire
AsyncStorage keys plus a namespaced secure-key lock in deterministic lexical
order. No screen, repository, or other service may bypass the coordinator to
access SecureStore. These locks cover this JavaScript runtime only.

#### Registration/bootstrap write sequence

1. Reconcile any existing journal first. Under the exclusive lifecycle gate,
   read and validate all prior AsyncStorage values and confirm the target User
   and normalized email (or bootstrap state) satisfy the preconditions. Generate
   the password Credential in memory; do not persist or log it yet.
2. Write and read-back-verify a `prepared` journal with the operation ID,
   preconditions, prior/desired ordinary values, and secure key reference.
   No SecureStore or ordinary User/session/bootstrap value is changed before
   this intent is durable.
3. Persist `credential_write_pending` before requesting `CredentialStore.create`.
   create the Credential record with the same operation ID, then read it back
   and validate the user association, format, parameter bounds, and operation
   ID. Compare it in memory to the intended record; never put the record in the
   journal.
4. Persist `credential_verified`. Then persist `async_write_pending`, write
   each desired AsyncStorage value in deterministic key order, and read back
   and validate every value. User records contain no credential fields.
5. Persist `async_verified` after all ordinary values match. Read and verify
   the secure entry and all desired AsyncStorage values again.
6. Persist `committed`, verify that marker, then remove the journal. Return
   success only after journal removal is confirmed. A failed/ambiguous journal
   cleanup remains `INCOMPLETE_OPERATION` until startup reconciliation proves
   the committed state and clears it.

Every phase-marker write must be confirmed by reading back the same operation
ID and state before issuing the next store side effect. If a marker write/read is
ambiguous, stop and leave reconciliation to startup; never assume a failed
promise means the marker was not persisted.

The journal state machine is:

| State | Meaning and recovery action |
|---|---|
| `prepared` | Intent is durable; no SecureStore request has been issued. Confirm all AsyncStorage keys still equal their prior values and the target secure key is absent. If confirmed, record `failed_compensated` and clear; otherwise enter `manual_recovery`. |
| `credential_write_pending` | SecureStore write may or may not have completed. Read the referenced key. A valid record with matching user ID and operation ID advances to `credential_verified`. A definitively absent record plus unchanged AsyncStorage prestate may be compensated. Read failure, malformed/different content, or an uncertain absence requires `manual_recovery`; never delete/overwrite it. |
| `credential_verified` | SecureStore contains the verified record from this operation. Continue to `async_write_pending`; do not recreate or overwrite it. |
| `async_write_pending` | SecureStore must still match. For each AsyncStorage key, actual data must equal either its recorded prior value or desired value. Replay desired values idempotently and verify. Any third value or missing/malformed secure record requires `manual_recovery`; do not overwrite unknown data. |
| `async_verified` | All desired AsyncStorage values and the matching secure entry were read back and validated. Recheck both stores, then mark `committed`. |
| `committed` | Both stores were verified before commit. Verify again and clear the journal. If data is only partly desired but matches recorded prior/desired states and the secure entry matches this operation, finish replay; otherwise require manual recovery. |
| `failed_compensated` | No valid secure write occurred and AsyncStorage remains at its prior state. Verify these facts before clearing; this state never authorizes deleting a credential or User. |
| `manual_recovery` | State cannot be safely determined. Retain the journal, block session restoration, authentication/bootstrap, and writes touching affected keys; report `MANUAL_RECOVERY_REQUIRED` and require an explicit recovery procedure. Never guess, roll back, or delete valid-looking credentials/users. |

Recovery runs before session restoration, bootstrap decisions, registration,
login, or access to affected User/session/bootstrap keys:

- `prepared`: because the protocol forbids writes before advancing the state,
  only verify the unchanged prestate and absent secure key, then compensate.
- `credential_write_pending`: inspect the secure key as above. If it contains a
  valid record for this operation, continue; if it is definitively absent and
  all prior values remain unchanged, compensate. Any read/write ambiguity blocks
  automatic action and enters `manual_recovery`.
- `credential_verified` or `async_write_pending`: require the matching secure
  record, then compare every ordinary key with its prior/desired snapshot.
  Complete the desired writes only when every key is in one of those two known
  states; otherwise preserve data and require manual recovery.
- `async_verified` or `committed`: verify both stores, finalize/clear the
  journal. A lost journal-clear acknowledgment is resolved by rereading the
  journal and values; do not rerun creation as a new operation.
- `failed_compensated`: clear only after re-verifying the prior AsyncStorage
  state and absence of the operation's secure record.

The current write failure may be ambiguous. A SecureStore read error is not
equivalent to a missing value. If the adapter cannot prove absence, recovery
must stop; do not delete a credential, clear the intent, or create a second
account. A User record that exists without its SecureStore Credential is
preserved with its tasks, excluded from successful login, and reported as an
integrity condition through a safe user-facing response. An orphaned credential
created by an in-flight operation is found by its retained journal. A secure
entry without a User and without a journal cannot be enumerated through the
documented SecureStore API; retain it and do not claim automatic orphan
detection/cleanup. An index or operator-confirmed reset policy remains an open
technical/product decision, especially because iOS Keychain entries may survive
reinstallation.

## Validation and data integrity

Repositories validate:

- collection is an array;
- every required field exists and has the expected type;
- User roles are exactly `USER` or `ADMINISTRATOR`; User records contain no
  password/credential fields;
- enum values are supported;
- timestamps are valid ISO-8601 values;
- IDs are strings and unique within a collection;
- user email normalization is canonical;
- `priority` is `Low`, `Medium`, or `High`;
- task category and project references are valid;
- deleted category references may remain on existing tasks but cannot be assigned
  to new/updated tasks; restore makes existing assignments valid again;
- deleted project references are cleared from all referencing tasks in the same
  journaled operation;
- reminder task and owner references match;
- completion and deletion timestamps follow lifecycle rules;
- soft-deleted projects and categories are not used in newly created tasks.

Unknown fields may be retained during migrations but must not alter repository
behavior. Unknown collection records or unknown schema versions must produce a
meaningful error rather than silent data loss.

## Error categories

All repository failures should use:

- `STORAGE_READ_FAILED`
- `STORAGE_WRITE_FAILED`
- `INVALID_JSON`
- `INVALID_COLLECTION`
- `INVALID_RECORD`
- `NOT_FOUND`
- `CONFLICT`
- `FORBIDDEN`
- `UNSUPPORTED_VERSION`
- `INTEGRITY_VIOLATION`
- `INCOMPLETE_OPERATION`

Business services map these codes into screen-level validation or operation
errors. Sensitive persistence details must not be displayed raw.

## Migration and versioning

The metadata key records `schemaVersion=1` for the currently implemented
AsyncStorage foundation. The approved cross-platform target requires a new
schema/migration version; do not treat the current schema as already migrated.
Future migrations must:

- be explicitly registered;
- read and validate the source state without copying sensitive credential
  material into backup files, logs, or journal payloads;
- validate source collections;
- write an updated schema only after validation;
- update metadata only after collection migration succeeds;
- use a migration-aware journal when a migration changes multiple collections
  and metadata; do not put a legacy User collection snapshot containing embedded
  `passwordCredential` values in a generic redo payload;
- refuse unknown or backwards-incompatible versions.

### Legacy authentication-data compatibility migration

Legacy installations may contain `passwordCredential` inside an AsyncStorage
User and lowercase `regularUser`/`administrator` roles. The current schema has
no embedded credential and accepts exactly `USER`/`ADMINISTRATOR`. No existing
device data is inspected or migrated by this implementation. Authentication
must remain gated until a supported migration succeeds; do not silently
reinterpret an old record as an empty collection or create a new admin.

The migration is forward-only and user-by-user. Before implementation, define a
new schema/migration version and a migration journal variant whose payload
contains only migration ID, source/target versions, current User ID, stage,
operation ID, secure key reference, and non-secret status. Do not copy complete
legacy User snapshots, embedded Credential records, salts, verifiers, or hashes
into the journal or a backup. Migration code reads legacy values from their
existing AsyncStorage source, validates and temporarily holds one credential in
memory, and performs no diagnostic logging of it.

For each User, under the exclusive lifecycle gate:

1. Validate the full legacy User and credential format, including algorithm,
   iteration/output bounds, lengths, and base64url. Map only known legacy roles:
   `regularUser` to `USER`; map `administrator` to `ADMINISTRATOR` only when
   the old bootstrap state and single-admin invariant prove it is the authorized
   initial administrator. An unproven administrator, unknown role, or invalid
   credential is preserved and blocks authentication for explicit manual
   resolution; never grant elevated access by guess.
2. Record `credential_write_pending` with the non-secret User/operation
   references, then create the credential at its deterministic SecureStore key,
   adding stable `userId` and migration `operationId` metadata. Read it back and
   validate it against the in-memory source record. Do not change the User yet.
3. Record `credential_verified`, then update that User to the canonical role,
   remove `passwordCredential`, and increment `authVersion` to invalidate
   pre-migration sessions. Keep all other profile and ownership fields intact.
   Read back the entire users collection and confirm the target is sanitized.
4. Record per-user completion only after both stores verify. Continue the next
   User; on restart, reread current source records and the referenced secure
   entry, then continue idempotently. Never use an AsyncStorage redo payload
   containing the old full users collection.
5. After every User is migrated and verified, clear the session singleton,
   validate that no User contains credential material and all roles are
   canonical, then update migration/schema metadata last. Public registration,
   login, bootstrap, and protected routes remain blocked until this final
   completion marker is verified.

There is an unavoidable temporary interval between SecureStore read-back
verification and removal of the old embedded value from AsyncStorage. On
failure, both copies can remain; resume the same migration by operation ID and
finish sanitizing the AsyncStorage record. Do not delete the SecureStore copy or
discard the source record as compensation when state is ambiguous. If secure
write/read status is unknown, the credential is malformed, the AsyncStorage
record matches neither its legacy nor target shape, or the stored operation ID
does not match, retain all evidence and enter `MANUAL_RECOVERY_REQUIRED`.
Because AsyncStorage snapshots may include legacy credential fields, migration
recovery must inspect/reconcile the source directly and must not invoke the
generic `prepared`/`committed` collection-redo replay for that migration.

This migration cannot authenticate a plaintext password to re-derive a
credential; it can only validate and securely move a supported existing
PBKDF2 verifier. If legacy records use incompatible parameters, no matching
administrator/bootstrap provenance exists, or there are multiple candidate
administrators, stop for an explicit recovery/product decision. The policy for
secure orphan indexing/reset, user-facing recovery, and backup handling remains
to be decided before implementation. The design does not promise automatic
recovery from corrupted JSON or arbitrary partial writes; it requires startup
integrity checks and visible errors.
