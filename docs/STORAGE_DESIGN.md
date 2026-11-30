# M2-A AsyncStorage Persistence Design

This document specifies the proposed persistence architecture. It does not add
AsyncStorage dependencies or implementation code.

The records and lifecycle rules are defined in [DATA_MODEL.md](DATA_MODEL.md);
authentication and session operations are in
[AUTHENTICATION_DESIGN.md](AUTHENTICATION_DESIGN.md). Overall layering and
implementation status are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Status

AsyncStorage is the established persistence solution. No SQL, remote database,
cloud synchronization, or alternative storage provider is proposed.

## Collection strategy

Store five domain collections and four supporting singleton keys:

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
| `taskmanagerrn:operation:v1` | JSON singleton redo journal for one cross-collection operation, or absent when idle |

Separate collections isolate reads and writes and preserve the course-style array
CRUD approach. The session and bootstrap values are singleton state, not domain
collections. Keys include a logical format version to allow future migration.
AsyncStorage is the approved provider. Its Expo-compatible package/version and
API use are implementation checks for M2-B, not an open database-provider choice.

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

Authentication may receive the credential object through a narrowly scoped
internal lookup used only by the authentication service. Ordinary user DTOs,
profile reads, and administrator monitoring results exclude credential fields
and session data. The administrator monitoring list may contain only user ID,
full name, normalized email, account status, and account creation time, plus
explicit aggregate statistics. It never includes password credentials, personal
categories/projects, or task details. Administrator access is read-only.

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
guarded bootstrap coordinator as part of the journaled user+metadata operation;
normal registration cannot write it.

## Cross-collection consistency and recovery

AsyncStorage has no multi-key transaction or relational constraints. For every
operation spanning keys (for example registration plus session initialization,
task create/update with category/project references, reminder create with task
ownership validation, project deletion, task trash/restore, permanent task
deletion, category lifecycle coordination, or bootstrap account+metadata), use a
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
key queue. If an intent is present, its payload identifies the affected keys.
With the exclusive gate still held, acquire `operation:v1` and those affected
keys together in ordinal lexical order, then reread and verify the same operation
ID. If no intent is present, acquire `operation:v1` and all collections/singletons
needed for startup integrity validation together in ordinal lexical order, reread
the journal to confirm it is still empty, and validate the records. If a prepared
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
internal. This protocol is best-effort crash recovery, not atomicity, isolation
across processes, or a rollback guarantee. The journal's payload size and
retention/backup policy must be checked against expected collection sizes in
M2-B.

Registration coordinates user and session writes through the journal. Category
lifecycle changes coordinate with task references under the cross-key
lock; soft deletion preserves existing references and permanent deletion requires
zero references. Project deletion updates task references. Task completion,
trash, restoration, and permanent deletion require reminder consistency.
Bootstrap updates the user and bootstrap collections through the same journal.
User deletion and a user-facing disable operation are outside the initial scope.
If an approved system operation disables a user, it increments `authVersion`,
invalidates sessions, and retains personal data.

## Validation and data integrity

Repositories validate:

- collection is an array;
- every required field exists and has the expected type;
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

The metadata key records `schemaVersion=1` for M2-A. Future migrations must:

- be explicitly registered;
- read and backup or retain the source state;
- validate source collections;
- write an updated schema only after validation;
- update metadata only after collection migration succeeds;
- use the redo journal when a migration changes multiple collections and metadata;
- refuse unknown or backwards-incompatible versions.

The design does not promise automatic recovery from corrupted JSON or partial
cross-collection writes. It requires a startup integrity check and visible error
handling.
