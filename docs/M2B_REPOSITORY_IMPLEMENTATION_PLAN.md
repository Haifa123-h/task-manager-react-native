# M2-B.2-B.0 Entity Repository Implementation Plan

## 1. Purpose and scope

This document plans the five entity repositories over the existing AsyncStorage
foundation. It does not implement repositories, services, authentication,
sessions, UI, notification scheduling, or collection initialization.

Repositories persist and retrieve complete JSON records and enforce
record/collection shape. Application services validate caller authority, enforce
ownership and cross-entity integrity, and coordinate lifecycle operations that
span collections. Screens must not call repositories directly.

The current source layout follows this separation: persistence code is in
`src/database/`; `src/services/` and `src/utils/` are currently empty. The
five repositories, shared entity validators, and their test suites now exist
under `src/database/`; application services remain future work.

## 2. Responsibilities and boundaries

**Repositories**

- Use the five collection keys defined in `src/constants/storageKeys.js`.
- Use only the injected storage foundation for JSON collection access.
- Validate the entire stored collection and all records before returning or
  changing it; preserve unknown fields when applying patches.
- Reject duplicate IDs and invalid resulting collections without overwriting
  records or dropping data.
- Return the foundation's structured `{ ok, data, error }` result shape.
- Filter `getByOwner` results by the supplied owner ID. This is a data query,
  not authentication: the service must derive the authorized owner scope.
- Do not verify passwords, authorize roles, schedule notifications, or enforce
  references to other collections.

**Application services**

- Validate user input, derive the trusted owner scope, and enforce authorization.
- Check cross-collection references and ownership before persisting.
- Coordinate project deletion, task/reminder lifecycle changes, permanent
  deletion, category reference checks, and other multi-key operations through
  the persistence foundation's journaled-operation path, subject to the caller
  boundary described below.
- Call no raw AsyncStorage API. Journal preparation uses its locked snapshots
  and returns complete replacement arrays; it must not re-enter the adapter.

The existing `STORAGE_DESIGN.md` says a cross-collection coordinator passes a
lock context to repository primitives, but the current foundation instead
exposes `runJournaledOperation({ operationId, kind, keys, prepare })`, whose
callback receives snapshots and returns replacements. Service-owned
cross-collection operations should use that implemented API. Whether a future
transaction-scoped repository facade is needed remains open; do not simulate one
by calling ordinary repository methods from `prepare`.

## 3. Source layout and future dependencies

The foundation, five repositories, shared validators, and repository test
suites listed below are implemented. The storage-initialization module, ID
utility, and application services remain future work.

```text
src/
  database/
    entityValidators.js
    userRepository.js
    categoryRepository.js
    projectRepository.js
    taskRepository.js
    reminderRepository.js
    storageInitialization.js
    __tests__/
      support/createMemoryStorage.js
      userRepository.test.js
      categoryRepository.test.js
      projectRepository.test.js
      taskRepository.test.js
      reminderRepository.test.js
  utils/
    identifiers.js                 # only after the ID mechanism is approved
  services/
    ...                            # service operations are a later implementation
```

Each repository module should export a factory accepting the storage foundation
(the default adapter in production, `createStorageFoundation(memoryStorage)` in
tests). It must not construct another storage mechanism or coordinator.
`entityValidators.js` should contain pure per-record and collection checks; it
must not perform storage access, authorization, normalization policy, or
cross-collection reads.

`storageInitialization.js` is a prerequisite, not repository CRUD. The current
`initializeStorage()` initializes schema metadata and validates existing key
shapes, but does not create all five domain collections or seed system
categories. Startup must explicitly initialize users, projects, tasks, and
reminders as `[]`, and seed categories from an approved catalog, before normal
repository reads. A missing key must not be silently treated as an empty
collection by a normal repository.

### Storage-key mapping

| Repository | Key |
|---|---|
| `UserRepository` | `STORAGE_KEYS.users` (`taskmanagerrn:users:v1`) |
| `CategoryRepository` | `STORAGE_KEYS.categories` (`taskmanagerrn:categories:v1`) |
| `ProjectRepository` | `STORAGE_KEYS.projects` (`taskmanagerrn:projects:v1`) |
| `TaskRepository` | `STORAGE_KEYS.tasks` (`taskmanagerrn:tasks:v1`) |
| `ReminderRepository` | `STORAGE_KEYS.reminders` (`taskmanagerrn:reminders:v1`) |

No repository owns metadata, session, bootstrap, or journal keys.

## 4. Shared API and persistence contract

Use the existing result envelope:

```text
{ ok: true, data: value, error: null }
{ ok: false, data: null, error: { code, message, operation, key? } }
```

The design also allows optional `fieldErrors`. An explicit lookup whose record
is absent returns `{ ok: false, data: null, error: { code: "NOT_FOUND" } }`.
`getAll` and other collection reads must return an error for an absent
collection, malformed JSON, invalid array, or malformed record; they must never
turn a read failure into `[]`.

Proposed common signatures (all return `Promise<Result<...>>`):

```text
getAll(): Result<Entity[]>
getById(id: string): Result<Entity>
getByOwner(ownerId: string): Result<Entity[]>
create(record: Entity): Result<Entity>
update(id: string, patch: Partial<Entity> & { updatedAt: string }): Result<Entity>
```

Each repository exposes only the applicable methods listed in its section.
`updatedAt` is required on every update patch, and create records contain
service-supplied `createdAt` and `updatedAt` values. Lifecycle methods below
require their lifecycle timestamps/status values as explicit arguments.
Services choose those values as canonical ISO-8601 UTC values; repositories
validate and persist them without reading the clock or choosing lifecycle
timestamps or states.

`create(record)` requires a complete record, including a non-empty ID. A caller
obtains that ID through the approved ID utility/interface; the repository checks
the ID atomically against the collection and returns `CONFLICT` on collision.
The utility's implementation is not approved yet. Tests should inject a
deterministic ID provider; no ID algorithm or dependency is selected here.

For ordinary mutations, use `mutateCollection(key, callback)` for the full
read/validate/mutate/serialize/write sequence. Check the callback's `{ found }`
flag and fail with `INTEGRITY_VIOLATION` if the collection was not initialized.
The callback must return an array. To abort without writing for a duplicate,
missing update/delete target, or invalid entity, throw a `StorageFailure` built
from the structured failure helper; returning a non-array error object would
instead fail collection validation. Never use a separate read followed by a
save for CRUD. A lifecycle operation spanning keys must use the journaled
service path instead of separate single-key repository mutations.

Before mutation, validate every existing record and collection invariant.
Create a new array rather than mutating the supplied working array. Apply an
update as a patch over the existing record so unspecified and unknown fields
survive. Reject attempts to change immutable fields rather than silently
ignoring those patch fields. Validate the complete resulting array before it is
returned to the adapter.

`getById`, `update`, and `delete` return `NOT_FOUND` if their target does not
exist. Each successful soft-delete or cancellation returns the updated record;
it does not physically remove it. Any adapter read/write error is propagated
unchanged; do not return success if a write may have failed. Storage errors
retain the adapter's operation/key context, and messages must not include
record contents, passwords, credentials, or raw exceptions.

`storageErrors.js` provides shared codes and messages for storage, JSON,
collection, schema, integrity, and incomplete-operation failures, as well as
the repository codes `INVALID_RECORD`, `NOT_FOUND`, and `CONFLICT`.
`FORBIDDEN` remains a service/authorization error, not a repository
authorization mechanism. Entity validation must not invent an independent
result/error envelope.

## 5. Repository contracts

### UserRepository

```text
getAll()
getById(id)
findByEmail(email: string)
create(record)
update(id: string, patch: Partial<User> & { updatedAt: string })
delete(id: string): Promise<Result<User>>
```

- `getAll` and `getById` return public user records that exclude
  `passwordCredential`; they are not authentication credential lookups.
  `create` and `update` also return public user records. Preserve this
  credential-filtering boundary; ordinary profile/monitoring responses must
  not expose credential material.
- `findByEmail` normalizes the supplied string in the repository using NFC,
  trimming, and lowercasing, then compares it exactly with the persisted
  canonical `emailNormalized` value. It returns one complete record, including
  `passwordCredential`, for trusted internal authentication-service use only.
  This lookup does not perform authentication or credential work. The
  repository validates persisted email fields and rejects duplicate canonical
  values in the collection.
- Validate required user fields, supported role/status values, integer
  `authVersion`, UTC timestamps, and the structural `passwordCredential`
  envelope. Never store or log plaintext passwords. This is structural
  validation only: no password derivation, verification, or authentication.
- `id` and `createdAt` are immutable. Updating `emailNormalized` must check
  collection-wide uniqueness atomically. Preserve unknown fields.
- **Delete is blocked in the initial scope.** `STORAGE_DESIGN.md` places user
  deletion outside the initial scope, and the data model has no deletion or
  cascade contract. Its signature is `delete(id): Promise<Result<User>>`; until
  deletion is separately approved, it must fail with a structured `CONFLICT`
  and make no change.

### CategoryRepository

```text
getAll()
getById(id)
getByOwner(ownerId)
create(record)
update(id: string, patch: Partial<Category> & { updatedAt: string })
delete(
  id: string,
  lifecycle: { deletedAt: string, updatedAt: string }
): Promise<Result<Category>>
```

- Validate `type` (`system` or `personal`), required fields, normalized name
  shape, description, timestamps, and lifecycle fields. A system record has
  `ownerId: null` and `deletedAt: null`; a personal record has an owner ID.
- `getByOwner(ownerId)` returns global system records plus records whose
  `ownerId` exactly matches, including archived personal records for management
  and recovery. Services decide which records are visible in a particular UI.
- `create` accepts personal records through ordinary flows; system records come
  only from the guarded initialization/catalog path. System records are
  immutable. `update` preserves ID, creation time, type, and owner association.
- `delete(id, { deletedAt, updatedAt })` means recoverable soft deletion of a
  personal category. Both non-null UTC timestamps are supplied by the calling
  service; the repository validates and persists those exact values using
  `mutateCollection` and does not choose the time or lifecycle decision.
  System-category deletion fails with `CONFLICT`. Existing task references are
  retained; deletion does not cascade. A restore is an update with
  `{ deletedAt: null, updatedAt }`, with both the decision and timestamp
  supplied by the service.
- Permanent deletion is not part of this method contract. A service may only
  perform it after checking every active and trashed task reference and using
  the journal for the category/task keys. The existing storage design names
  `permanentlyDeleteIfUnused`; whether that becomes a distinct repository
  primitive or a service-coordinated transaction remains open.
- Name normalization and active-name scope must use the shared approved
  normalization policy. The repository may compare canonical stored names for
  collection integrity but must not implement a separate normalization rule.

### ProjectRepository

```text
getAll()
getById(id)
getByOwner(ownerId)
create(record)
update(id: string, patch: Partial<Project> & { updatedAt: string })
delete(
  id: string,
  lifecycle: { deletedAt: string, updatedAt: string }
): Promise<Result<Project>>
```

- Validate required fields, owner ID, normalized name/description, timestamps,
  and `deletedAt`. ID, owner ID, and creation time are immutable.
- `getByOwner(ownerId)` returns records for that exact owner, including
  soft-deleted projects; services select active versus deleted views.
- `delete(id, { deletedAt, updatedAt })` is the project-collection soft-delete
  mutation. The service supplies both non-null UTC timestamps and decides when
  deletion is allowed; the repository persists those values without generating
  timestamps or changing task records.
- This single-key method is not the complete application deletion workflow.
  The data model requires clearing `projectId` from every referencing task,
  including trashed tasks, in the same journaled operation. A service performing
  that workflow must supply the same lifecycle values in its transaction
  preparation and replace the projects and tasks collections together. Project
  restoration likewise uses service-supplied `{ deletedAt: null, updatedAt }`
  values in the documented cross-collection operation.
  The service must not call this method by itself as a completed project-delete
  action; it would leave task references uncleared.
- Project name uniqueness is owner-scoped and applies only to active records;
  compare canonical values using the shared normalization policy.
- Permanent project deletion is not specified by the data model. The storage
  design lists `permanentlyDeleteIfUnreferenced`; decide whether that operation
  is in scope before implementing it.

### TaskRepository

```text
getAll()
getById(id)
getByOwner(ownerId)
create(record)
update(id: string, patch: Partial<Task> & { updatedAt: string })
delete(
  id: string,
  lifecycle: { deletedAt: string, updatedAt: string }
): Promise<Result<Task>>
```

- Validate required fields and types, supported priority, completion object and
  append-only event shape, UTC date fields, `deletedAt`, and string/null
  references. Do not store an `overdue` field; overdue is derived at read/render
  time.
- `getByOwner(ownerId)` returns that owner's active, completed, and trashed
  records. Services apply view-specific filtering.
- ID, owner ID, and creation time are immutable for normal updates. Preserve
  category/project references as strings/null structurally, but do not query
  CategoryRepository or ProjectRepository to validate them. Services enforce
  existence, ownership, and deleted-reference assignment rules.
- `delete(id, { deletedAt, updatedAt })` is soft deletion only: the service
  supplies both non-null UTC timestamps and decides to enter trash; the
  repository persists them and retains the task and completion history. This
  single-key method alone does not satisfy the model's requirement to cancel
  active reminder records. The task service must journal task and reminder
  replacements together for trash/restore/completion lifecycle work, using the
  same service-supplied task timestamps. Restore uses service-supplied
  `{ deletedAt: null, updatedAt }` values and remains subject to service checks.
  The service must not call this method alone as a completed task-trash action;
  it would leave active reminders uncancelled.
- Permanent deletion is not this method. A service must first coordinate OS
  notification cancellation and then journal removal of the task and all
  reminders; it must return an incomplete-operation result if cancellation or
  journal recovery is unresolved.

### ReminderRepository

```text
getAll()
getById(id)
getByTaskId(taskId)
create(record)
update(id: string, patch: Partial<Reminder> & { updatedAt: string })
delete(
  id: string,
  cancellation: {
    status: "cancelled",
    deliveryState: Reminder["deliveryState"],
    notificationRef: string | null,
    updatedAt: string
  }
): Promise<Result<Reminder>>
```

- Validate required fields and types, supported `channel`, `status`, and
  `deliveryState`, timestamps, `notificationRef`, and string task/owner IDs.
- `getByTaskId` returns all reminder states for the exact task ID; the service
  validates task ownership and filters active reminders as needed.
- The repository does not look up the task or reject a structurally valid
  reminder because a referenced task is absent. Referential integrity and
  reminder/task owner equality belong to the service.
- Persist records and state only. Never invoke device notification APIs. A
  service coordinates OS permission/scheduling/cancellation and records
  outcomes.
- `delete(id, { status, deliveryState, notificationRef, updatedAt })` is a
  logical cancellation and retains the reminder record. The service must supply
  `status: "cancelled"`, the resulting valid `deliveryState` and
  `notificationRef`, and a canonical UTC `updatedAt`; the repository validates
  and persists those exact values without choosing a cancellation policy,
  timestamp, or OS outcome. The service coordinates notification side effects
  and determines the persisted outcome before calling this method. If an OS
  cancellation fails, the service supplies the failure state and any reference
  that must remain for reconciliation. `delete` does not mean hard removal.
- Permanent removal is only specified as part of confirmed permanent task
  deletion, coordinated with task and notification state.

## 6. Validation and error boundaries

Record validators validate all known fields, required fields, types, enums, and
documented invariants. Updates preserve unknown properties already present on
stored records; they do not silently discard unknown properties. Unknown
properties are not assigned invented validation rules.

UserRepository normalizes email input for `findByEmail` as described in its
contract. Services own other input canonicalization, ownership/role decisions,
cross-collection reference checks, task/category/project lifecycle conditions,
and OS notification integrations. Repositories do not silently repair malformed
records, drop invalid rows, assign default business values to old records, or
claim a referenced entity exists based only on a string ID.

Malformed JSON and wrong collection shape are already rejected by the
foundation. A valid array containing an invalid entity record must return
`INVALID_RECORD` and remain unchanged. Missing collections are initialization
errors, not empty results. Duplicate IDs or normalized emails return `CONFLICT`
and do not overwrite. Missing IDs in explicit lookups and mutation targets
return `NOT_FOUND`. Adapter storage failures and `INCOMPLETE_OPERATION` propagate
without success-shaped fallbacks.

The data model's ID generation, system-category catalog, and credential
parameters remain unresolved dependencies. Repository validation of
`passwordCredential` must not imply that the deferred cross-platform crypto
decision or production authentication has been completed.

## 7. Concurrency and persistence

- Every single-collection create/update/delete uses `mutateCollection`; this
  keeps the same-key lock held from read through save and prevents lost updates
  within one JavaScript runtime.
- Duplicate ID/email checks occur inside that callback so concurrent creates
  cannot both pass a stale pre-read.
- Reads use `readCollection`, validate `found` and every entity, and preserve
  the distinction between absent and empty collections.
- Cross-key operations use the existing `runJournaledOperation` API only for
  documented consistency workflows. The caller declares the complete affected
  key set before acquisition. While the adapter holds the exclusive lifecycle
  gate and sorted key locks, it reads and storage-shape-validates each current
  value, then calls `prepare(currentValues)` with a `{ found, value }` snapshot
  for every key.
- The service preparation callback checks initialization, applies service-owned
  ownership/reference/lifecycle rules to those locked snapshots, constructs
  complete replacement arrays, and calls the same pure record and collection
  validators used by ordinary repositories before returning. It returns one
  complete replacement for every affected key, with no extra or missing keys.
  The adapter then applies its storage-key shape validation and journal/replay
  protocol; that generic storage validation is not a substitute for entity
  validation.
- `entityValidators.js` is the single source for pure entity/collection
  validation (for example, `validateUserCollection`,
  `validateCategoryCollection`, `validateProjectCollection`,
  `validateTaskCollection`, and `validateReminderCollection`). Repositories
  call the corresponding validator before and after ordinary mutations; service
  preparation calls the same validators on each complete replacement. This
  reuses the repository integrity checks without duplicating their rules or
  having the adapter implement business validation.
- Do not call ordinary repository methods from `prepare`: they would attempt to
  reacquire keys and the lifecycle gate already held by the journal operation,
  risking deadlock, and they would not operate on the supplied current
  snapshots. Do not add a second transaction wrapper or coordinator here. The
  storage design describes a coordinator passing lock context to repository
  primitives, while the current foundation exposes the prepared-snapshot API;
  whether application services may call that adapter API directly or require
  the documented lock-context coordinator is an open architecture decision.
  Resolve it before implementing cross-key services.
- Do not implement locks, journal protocols, direct AsyncStorage calls, or
  compensating writes in repositories. The foundation is in-process only and
  does not provide cross-process locking or database transactions.

## 8. Test plan

Use Node's built-in `node:test` runner, the real adapter/coordinator, and the
shared in-memory AsyncStorage-compatible backend at
`src/database/__tests__/support/createMemoryStorage.js`. Its per-instance
failure controls and synchronization hooks support both foundation and
repository tests. Inject `createStorageFoundation(memoryStorage)` and
deterministic IDs. No Jest/Expo/native mock or dependency installation is
needed for these repository-unit tests. Cross-key service tests also use the
in-memory backend; device notification behavior needs a separate service mock
when notification integration is implemented.

| Test area | Required cases |
|---|---|
| Shared CRUD, each repository | Create and read all; lookup by ID present/missing; update; delete semantics; preserve unrelated records; preserve unknown fields; duplicate ID; malformed JSON/array/entity; read and write failure propagation. |
| Concurrency, each collection | Concurrent creates with distinct IDs both survive; concurrent updates to different records preserve both; same-ID or unique-field collision produces one conflict without a lost update. |
| User | Exact normalized-email lookup; duplicate normalized email on create/update; invalid credential envelope; no plaintext credential field; `delete` fails without changing storage while policy remains out of scope. |
| Category | System record representation (`ownerId: null`, never deleted) versus personal record; `getByOwner` combines system and exact-owner personal records; system mutation rejection; soft delete preserves existing task references; service test for permanent-delete rejection when any active/trashed task references it. |
| Project | Exact owner filtering; soft-delete state; service integration test proving deletion clears `projectId` on active and trashed tasks in one journaled operation and retry/recovery preserves consistency. |
| Task | Completion/history and trash field structure; soft delete retains completion history; category/project references are not queried by the repository; service tests reject invalid/missing or wrong-owner references without writes; permanent-delete service test includes reminders and notification-cancellation failure. |
| Reminder | `getByTaskId` includes persisted statuses; valid-shaped missing-task input is not rejected by the repository; service test rejects missing/wrong-owner task references; cancellation retains the record; repository makes no notification API calls. |

Malformed storage errors and storage failures can be exercised directly with
the shared in-memory adapter's read/write fault controls. Repository tests do
not prove native AsyncStorage behavior or cross-platform guarantees.

## 9. Implementation order

1. Resolve initialization ownership and add explicit collection seeding plus the
   authoritative system-category catalog/revision.
2. Approve an ID-generation mechanism and expose a small
   `generateId(entityType): string` interface; keep repositories collision
   checking even with generated IDs.
3. Add repository-level structured error codes and pure entity/collection
   validators; settle canonicalization helper usage and the journal-caller
   boundary before implementing cross-key services. Services are the approved
   source of timestamps under this plan.
4. Extract the in-memory adapter fixture and implement/test
   `UserRepository`, including the explicitly blocked delete contract.
5. Implement/test `CategoryRepository`, then `ProjectRepository`.
6. Implement/test `TaskRepository` and `ReminderRepository`.
7. Implement application services for owner authorization and multi-key
   lifecycle operations using `runJournaledOperation`; add service integration
   tests for references, recovery, and notification outcomes.
8. Wire startup initialization before any repository access. Do not expose
   screens or authentication flows as part of repository implementation.

## 10. Acceptance criteria and open questions

Acceptance requires all five repositories to use the current foundation and
stable keys; all CRUD and query results to use the shared result envelope;
malformed data and storage failures to remain explicit; same-key concurrent
mutations to retain all updates; unknown fields to survive patches; and no
repository to implement authentication, authorization, cross-entity business
rules, or notification scheduling. Service-level cross-key changes must be
journaled and tested against current snapshots.

Resolve these questions before implementing the dependent operations:

1. **Initialization:** Who seeds the four empty collections and category
   collection before normal reads? What is the approved system-category catalog
   and seed revision?
2. **IDs:** Which Expo-compatible ID mechanism is approved? The service supplies
   IDs and timestamps in complete records and lifecycle arguments; repositories
   validate them and check ID uniqueness.
3. **Ownership boundary:** `STORAGE_DESIGN.md` assigns repository owner-scope
   checks as defense in depth, while this task places authorization in services.
   Keep identity/role authorization in services; confirm whether repositories
   should additionally reject owner mismatches as an integrity safeguard.
4. **Cross-key repository access:** The storage design describes a lock context
   passed to repository primitives; the implemented adapter instead exposes a
   prepared-snapshot callback. Confirm that services may call
   `runJournaledOperation` directly and use shared pure validators for
   project/task/category lifecycle replacement arrays.
5. **Deletion scope:** User deletion is explicitly outside the initial scope;
   category permanent deletion and project permanent deletion have design-level
   contracts not present in the requested API list. Decide whether to add
   separate service-coordinated operations later.
6. **Reminder cancellation state:** The service supplies cancellation status,
   `updatedAt`, and the OS outcome fields. The data model does not specify the
   `deliveryState` value for a cancelled in-app reminder; agree that value
   before implementing this case.
7. **Normalization and credentials:** Confirm the shared Unicode
   normalization implementation and the credential-envelope version/parameter
   policy after the separate crypto compatibility decision.
8. **Documentation status:** `README.md` and `ARCHITECTURE.md` have been
   reconciled to distinguish the implemented persistence foundation and
   repositories from future services, startup integration, and workflows.
   Keep these status descriptions current as implementation proceeds.

No implementation, dependency, data-model, or existing design-document change
is authorized by this plan.
