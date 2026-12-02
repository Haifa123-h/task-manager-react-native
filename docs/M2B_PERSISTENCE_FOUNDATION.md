# M2-B.2-A Persistence Foundation

## Status and scope

The storage foundation is implemented in JavaScript under `src/database/` and
`src/constants/`. It provides key definitions, JSON serialization/parsing,
AsyncStorage access, schema initialization, in-process locking, and generic
redo-journal support. This foundation component does not itself implement
entity repositories or domain validation; the five repository modules and
shared entity validators have since been implemented alongside it.
Authentication, sessions, services, UI workflows, and startup/navigation
wiring remain outside the implemented foundation and repository layers.

The implementation follows the approved collection-based JSON design in
[STORAGE_DESIGN.md](STORAGE_DESIGN.md). AsyncStorage remains local, unencrypted
key-value storage; it is not a relational database, server authorization layer,
or multi-key transaction system.

## Modules and responsibilities

| Module | Responsibility |
|---|---|
| `src/constants/storageKeys.js` | Central versioned key names and the set of domain collection keys. |
| `src/database/storageSerialization.js` | Strict JSON-safe serialization, missing-versus-present parsing, collection-array checks, and storage-metadata shape/timestamp validation. |
| `src/database/storageErrors.js` | Stable `{ ok, data, error }` result helpers and persistence error codes. |
| `src/database/storageCoordinator.js` | Writer-preferring shared/exclusive lifecycle gate and sorted per-key queues. |
| `src/database/asyncStorageAdapter.js` | AsyncStorage reads/writes/removes, atomic collection mutation, schema initialization, coherent multi-key reads, and prepared journaled operations/recovery. |
| `src/database/__tests__/storageFoundation.test.js` | Node built-in tests using an injected in-memory AsyncStorage-compatible adapter. |

The default adapter lazily loads `@react-native-async-storage/async-storage`.
`createStorageFoundation(storage)` allows deterministic tests without replacing
or mocking native modules. Coordinators are shared per storage adapter instance
so separate foundation instances over the same adapter still serialize access.

## Stable key definitions

All keys are centralized in `storageKeys.js` and match the approved design:

| Name | Key | Stored value |
|---|---|---|
| Metadata | `taskmanagerrn:storage:metadata:v1` | Schema version and migration metadata. |
| Users | `taskmanagerrn:users:v1` | JSON array. |
| Categories | `taskmanagerrn:categories:v1` | JSON array. |
| Projects | `taskmanagerrn:projects:v1` | JSON array. |
| Tasks | `taskmanagerrn:tasks:v1` | JSON array. |
| Reminders | `taskmanagerrn:reminders:v1` | JSON array. |
| Session | `taskmanagerrn:session:v1` | Null or a Session object with user ID, auth version, issue time, and optional last-validation time. |
| Bootstrap | `taskmanagerrn:bootstrap:v1` | Object with `required`/`complete` state; completed state requires operation ID, initial administrator ID, and UTC completion time. |
| Journal | `taskmanagerrn:operation:v1` | Prepared/committed redo intent for generic multi-key replacements. |

## JSON and collection behavior

Serialization accepts JSON-compatible primitives, arrays, and plain objects.
It rejects cycles, sparse arrays, accessors, non-finite numbers, unsupported
objects, and values JSON would silently omit or coerce. Serialization errors
return `SERIALIZATION_FAILED`; raw values and exceptions are not included in
error results.

Parsing distinguishes an absent AsyncStorage key (`{ found: false, value: null }`)
from a present JSON `null` (`{ found: true, value: null }`). Malformed JSON
returns `INVALID_JSON`. A storage-key shape policy is applied to reads, writes,
initialization, journal intents, and replay payloads: collection keys require
arrays; metadata must satisfy its schema and supported version; session accepts
`null` or its documented object fields; bootstrap requires its documented state
and completion fields. A journal must contain at least two unique, sorted,
supported affected keys, matching the cross-key transaction API. Invalid
journal JSON or shape returns an integrity error and is retained without replay,
overwrite, or cleanup. Reading an absent collection remains distinct from an
empty collection.

`mutateCollection(key, callback)` holds the shared lifecycle gate and that
collection's key queue across read, parse, validation, callback execution,
result validation, serialization, and write. The callback receives a fresh
working array plus `{ found }`; for a missing collection it may deliberately
return an initialized array. Its returned value must be an array. A callback
exception or invalid result is returned as an error without persisting the
working copy. Callbacks must use the supplied snapshot and must not re-enter the
adapter while its locks are held. Storage errors release the locks. Use this
operation for read-modify-save behavior; separate `readCollection` and
`saveCollection` calls are individually serialized but do not form one atomic
mutation.

Storage operations return `{ ok, data, error }`. Errors include a stable code and
operation name, and include the storage key when appropriate. AsyncStorage
failures map to `STORAGE_READ_FAILED` or `STORAGE_WRITE_FAILED`; exception text
and data contents are not surfaced.

## Schema metadata and new-install detection

The current storage schema version is `1`. Initialization is explicit and must
complete before ordinary adapter reads or writes are accepted.

- If metadata is absent and no other key in the application namespace exists,
  initialization writes version-1 metadata with canonical UTC `createdAt` and
  `updatedAt` timestamps and `migrationStatus: "complete"`.
- If metadata is absent but another application key exists, initialization
  returns `INTEGRITY_VIOLATION` and does not overwrite or initialize over that
  data.
- Existing metadata must be valid JSON with positive integer `schemaVersion`,
  canonical UTC timestamps, and a non-empty `migrationStatus`.
- Malformed metadata returns `INVALID_JSON`; structurally invalid metadata
  returns `INVALID_METADATA`; a valid but unsupported version returns
  `UNSUPPORTED_VERSION`. Existing metadata is not rewritten on a supported
  version.
- Before marking storage initialized, existing collection keys and singleton
  values are parsed and checked against their documented storage-key shapes.
- No migration transformations are implemented. Unsupported versions fail
  closed for an explicit future migration path.

Initialization, schema checks, and storage reads are not yet wired into app
startup; that integration belongs to a later milestone.

## Concurrency and redo recovery

The coordinator follows the approved lock order:

1. Acquire the lifecycle gate: shared for ordinary storage operations and
   exclusive for initialization, journaled writes, and reconciliation. The
   gate admits queued writers before later readers to avoid writer starvation.
2. Acquire per-key queues in sorted lexical order. Per-key queue tails always
   release after success or failure so one rejected storage call does not
   poison later work.

Ordinary operations hold the shared gate while probing the journal under the
journal-key queue, release that queue, then acquire data-key queues. If a valid
pending intent is present, the operation releases the shared gate, reconciles
under the exclusive gate, and retries. `mutateCollection` keeps its collection
queue for the entire read-modify-save sequence.

`runJournaledOperation({ operationId, kind, keys, prepare })` requires the full
affected key set before locking. It takes the exclusive gate, then sorted
journal/data-key queues, reads and structurally validates current values while
locked, and passes a fresh `{ found, value }` snapshot per key to `prepare`.
The callback returns complete replacements for exactly those keys. The adapter
checks each replacement's key-specific shape before writing the intent; it
does not perform entity or ownership validation. Precomputed replacement maps
are not accepted as the transaction interface, avoiding stale snapshots.
Preparation callbacks must use the supplied snapshot and must not re-enter the
adapter while the exclusive gate and key queues are held.
Successful preparation writes a prepared intent, replaces and reads back
affected values, marks the intent committed, then removes it.

Reconciliation replays prepared intents idempotently and verifies the desired
values. A committed intent is verified; if a value differs, the valid redo
payload is replayed before cleanup. Both initial journal validation and replay
validate each serialized payload against its destination key shape. Corrupt or
incompatible journal data returns `INTEGRITY_VIOLATION` and is not cleared.
Failures after an intent may exist return `INCOMPLETE_OPERATION` and retain the
journal where possible; ordinary operations reconcile it before proceeding.
Entity-specific validation and ownership rules remain out of scope.

Startup reconciles first, acquires the required initialization key queues, and
rereads the journal while those locks are held. If an intent is found at this
check, startup releases the key queues, reconciles it under the exclusive gate,
and retries integrity validation. This preserves lock ordering while ensuring
startup does not expose a store with a pending journal.

These locks coordinate operations within this JavaScript runtime and storage
adapter instance only. They are not cross-process locks. AsyncStorage provides
no atomic multi-key transaction or rollback guarantee. Device termination,
manual edits, backup behavior, storage capacity, and cross-runtime access remain
outside the guarantees of this foundation.

## Tests and verification

The project has no Jest/test script or Jest installation in `package.json`.
No dependency was added. Focused tests use Node 24's built-in `node:test` runner
and an injected in-memory AsyncStorage-compatible adapter:

```powershell
node --test src/database/__tests__/storageFoundation.test.js
```

The 32 tests cover missing and valid collections, save/read, malformed JSON,
wrong collection shape, storage read/write failures, serialization rejection,
singleton shapes, missing metadata initialization, valid existing metadata,
schema mismatch without overwrite, corrupt collection detection during
initialization, same-key serialization and mutation, callback/storage-error lock
release, exclusive journaled-write behavior, prepared cross-key current-state
preparation, malformed, structurally invalid, and one-key journal preservation,
interrupted replay and retry, cleanup failure and reconciliation retry, valid
recovery, startup journal recheck, concurrent initialization with existing-data
preservation, writer preference, multi-key acquisition ordering, missing
metadata with existing application data, and malformed metadata.

For later tests that need React Native or Expo modules, the minimum recommended
project setup is an SDK-58-compatible `jest-expo` configuration with the
AsyncStorage mock; add it only after dependency approval. The built-in runner is
sufficient for these storage-unit tests and does not require that setup.

These are deterministic unit tests of the storage foundation, not Android,
iOS, web, AsyncStorage-native-runtime, or crash/device-loss tests. The
repository's `PROJECT_ANALYSIS.md`, `Lab03_MobileDev.pdf`, and a separate
reference-project checkout were not present in the repository. The approved
`STORAGE_DESIGN.md` therefore remained the source of the required invariants;
no external reference behavior was assumed. Existing compatibility and crypto
spike files were inspected and left unchanged.

## Known limitations

- Entity repositories and record validators were outside the scope of this
  foundation-stage work; the five repositories and shared validators have
  since been implemented in companion modules. Services, session/bootstrap
  logic, and UI integration remain unimplemented.
- Application startup must call initialization and handle its error result
  before exposing repository operations.
- JSON shape validation follows the storage key contract; domain records and
  cross-record ownership are deliberately not validated here. Transaction
  preparation callbacks are responsible for entity-specific checks using the
  current locked snapshot.
- No migration implementation exists; this version only detects and rejects
  unsupported schemas.
- Journal recovery is generic replacement infrastructure, not an entity
  transaction. Future services must use the shared validators to prevalidate
  records and apply reference, ownership, and business rules in the locked
  preparation callback, and handle incomplete operations according to
  `STORAGE_DESIGN.md`.
- The in-memory tests do not establish native storage reliability or
  cross-platform runtime behavior.
- AsyncStorage is unencrypted and local-only; this foundation does not provide
  server authorization, cloud synchronization, or production-grade
  authentication security.
