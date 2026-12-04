# M2-A Data Model

This document defines the approved domain model for M2-A. User, Category,
Project, Task, and Reminder persistence validation/repositories are implemented.
The authentication foundation is partially implemented; task-domain workflows
and legacy-data migration remain incomplete.

Related architecture, persistence, and authentication contracts are in
[ARCHITECTURE.md](ARCHITECTURE.md), [STORAGE_DESIGN.md](STORAGE_DESIGN.md), and
[AUTHENTICATION_DESIGN.md](AUTHENTICATION_DESIGN.md).

## Scope and conventions

- All identifiers are stable strings generated on the client and unique within
  their entity collection; a duplicate ID in that collection is rejected.
- `createdAt`, `updatedAt`, completion events, `deadlineAt`, and `scheduledAt`
  are ISO-8601 UTC instants. A date/time selected in device-local time is
  converted to UTC on save and displayed in the current device time zone.
- Reject nonexistent daylight-saving local times. For ambiguous local times,
  require the user to select/confirm the applicable offset before conversion.
- Boolean values use JSON booleans. Enum values use the exact stable spelling
  documented for each field (including title-case task priorities).
- Optional descriptions that are blank after trimming are stored as `null`.
- `deletedAt` implements soft deletion. It is not a substitute for a hard-delete
  record, and it must not be used as the overdue status.
- Timestamps are strings and are not client-only presentation fields.
- Every mutation must pass through application services. Persistence modules
  validate record shape, while services enforce ownership and cross-record rules.

## User

Fields:

| Field | Type | Rules |
|---|---|---|
| `id` | string | Required; immutable; unique within the User collection. |
| `fullName` | string | Required; NFC-normalized, trimmed, 1–120 Unicode code points. |
| `emailNormalized` | string | Required; unique; canonical value used for lookup and duplicate detection; 3–254 Unicode code points. |
| `role` | enum | Exactly `USER` or `ADMINISTRATOR`. Public registration creates only `USER`. |
| `accountStatus` | enum | `active` or `disabled`. Disabled accounts cannot create sessions. |
| `authVersion` | integer | Required; starts at 1; incremented when credential, account status, or role changes to invalidate sessions. It does not identify or select a SecureStore credential. |
| `createdAt` | string | Required; immutable after creation. |
| `updatedAt` | string | Required; updated for user-record mutations. |

User records contain only identity/profile and account metadata. They must not
contain a password, salt, verifier, derived key, or credential parameters.
Ordinary User records, sessions, and application data are persisted through
AsyncStorage. Credentials are persisted separately through SecureStore.

## Credential record

A Credential record is associated with one stable User ID.
Its logical SecureStore key is
`taskmanagerrn:credential:v1:<userId>`; the user ID is a reference, not a
secret. Platform adapters map this logical key to native storage and never
provide an AsyncStorage fallback. `authVersion` remains on User/session for
invalidation; it is not the secure key version because status/role changes also
advance it. Credential replacement is outside the initial supported operations.

Fields:

| Field | Type | Rules |
|---|---|---|
| `userId` | string | Required stable reference to the User; must match the key and account being authenticated. |
| `algorithm` | string | Versioned identifier, initially `PBKDF2-HMAC-SHA-256`. |
| `parametersVersion` | integer | Supported version of the parameters and encoding contract. |
| `parameters` | object | Approved iteration count and exactly 32-byte output length; reject unsupported or out-of-policy bounds before derivation. |
| `salt` | string | At least 16 cryptographically random bytes, unique per credential, encoded as unpadded base64url. |
| `derivedKey` | string | 32-byte PBKDF2 verifier encoded as unpadded base64url. It remains sensitive because it enables offline guessing if obtained. |
| `updatedAt` | string | Canonical UTC timestamp of credential creation/replacement. |
| `operationId` | string | Non-secret SecureStore envelope metadata matching the journal correlation ID; only this correlation value is duplicated, never credential material. |

Email normalization is Unicode NFC, trim surrounding whitespace, and lowercase
the entire address. Whitespace inside an address and display-name formatting are
rejected. Duplicate prevention compares the canonical `emailNormalized` string
exactly, so addresses differing only by case map to the same account.

Password plaintext exists only in transient input/service memory. It must never be
persisted, logged, included in errors, analytics, crash reports, or session data.
The submitted string is derived from its exact UTF-8 bytes without Unicode
normalization. Verification derives a candidate using the stored algorithm,
salt, and parameters, then compares fixed-length verifier bytes in constant
time. The algorithm and parameters are stored per credential so a later
deliberate migration can verify older records and re-derive on successful
login. The fresh-install MVP profile is recorded in D19: 600,000
PBKDF2-HMAC-SHA-256 iterations, a 32-byte verifier, and a fresh 16-byte salt.
The selected native APIs and SecureStore still require Android and iOS
build/runtime verification; do not change the work factor without an explicitly
reviewed version/migration decision.

## Category

Fields:

| Field | Type | Rules |
|---|---|---|
| `id` | string | Required; immutable; unique within the Category collection; system IDs are stable catalog IDs. |
| `type` | enum | `system` or `personal`. |
| `ownerId` | string or null | Null for system categories; required user ID for personal categories. |
| `name` | string | Required; NFC-normalized and trimmed; 1–60 Unicode code points; unique case-insensitively within its allowed scope. |
| `description` | string or null | Optional; trimmed; up to 1,000 Unicode code points. |
| `deletedAt` | string or null | Null for active; UTC timestamp for soft-deleted personal category; always null for system categories. |
| `createdAt` | string | Required; immutable after creation. |
| `updatedAt` | string | Required; updated when category data changes. |

System categories are seeded as global predefined records and cannot be modified
or deleted by regular users. Administrators may monitor users and aggregate
statistics only; they cannot manage system categories under the current
monitor-only role boundary.

Personal categories belong to `ownerId`. A user may list, create, update, and
archive/delete only categories they own. A user must not receive another user's
personal categories through reads or repository results.

Name uniqueness applies within the global system-category set and within each
personal owner's active category set, using NFC plus case-insensitive comparison.

Personal category deletion is recoverable. A soft-deleted category remains
referenced by existing active and trashed tasks; existing tasks can still show
the category name as a historical label. Services reject assigning it to a new
task or changing a task to it while deleted. Restoring the category makes those
existing references usable again without changing any task. If its name now
conflicts with an active personal category, restore is rejected until the name
conflict is resolved. A trashed task whose category remains deleted cannot be
restored until that category is restored or the task is reassigned to an active
category. Permanent deletion is allowed only after every task reference, including trashed tasks, has been
reassigned or permanently removed. Category deletion never cascades to tasks.

## Project

Fields:

| Field | Type | Rules |
|---|---|---|
| `id` | string | Required; immutable; unique within the Project collection. |
| `ownerId` | string | Required; immutable owner. |
| `name` | string | Required; NFC-normalized and trimmed; 1–80 Unicode code points. |
| `description` | string or null | Optional; trimmed; up to 2,000 Unicode code points. |
| `deletedAt` | string or null | Soft-deletion timestamp. |
| `createdAt` | string | Required; immutable after creation. |
| `updatedAt` | string | Required; updated for project mutations. |

Projects are personal containers. Only the owner may list or mutate a project.
Project names need not be globally unique. Duplicate active project names for
one owner are rejected case-insensitively after NFC normalization.

Deleting a project soft-deletes it and clears `projectId` on every referencing
task, including trashed tasks, preserving all task records. Restoration revives
the project but does not automatically reattach tasks; users may explicitly
assign active tasks to it again. If its name conflicts with an active project
owned by the same user, restoration is rejected until the conflict is resolved.
A deleted project cannot be assigned to a task. Project deletion/restoration is
a journaled cross-collection operation.

## Task

Fields:

| Field | Type | Rules |
|---|---|---|
| `id` | string | Required; immutable; unique within the Task collection. |
| `ownerId` | string | Required; immutable for normal task mutations. |
| `categoryId` | string | Required; references system or owned personal category. |
| `projectId` | string or null | Optional; if set, references an owned project. |
| `title` | string | Required; trimmed; 1–200 Unicode code points. |
| `description` | string or null | Optional; trimmed; up to 5,000 Unicode code points. |
| `priority` | enum | `Low`, `Medium`, or `High`; default `Medium`. |
| `deadlineAt` | string or null | Optional ISO-8601 UTC instant, converted from device-local input. |
| `completion` | object | Required completion lifecycle data. |
| `deletedAt` | string or null | Soft-deletion timestamp. |
| `createdAt` | string | Required; immutable after creation. |
| `updatedAt` | string | Required; updated for task mutations. |

The `completion` object contains:

| Field | Type | Rules |
|---|---|---|
| `isCompleted` | boolean | Required. |
| `completedAt` | string or null | Set when completed; cleared on reopening. |
| `history` | array | Append-only events `{type: completed|reopened, at}` with UTC timestamps. |

Every task belongs to exactly one user and exactly one category. The category
must be global/system or owned by the task owner. A project, if present, must
belong to the task owner.

Completion is an explicit lifecycle event:

- Active task: `isCompleted=false`, `completedAt=null`.
- Completing a task sets `isCompleted=true` and records `completedAt`.
- Completing or reopening a task is allowed only in active, non-trash state.
- Reopening a completed task sets `isCompleted=false` and clears `completedAt`.
- Reopening appends a `reopened` event; each completion appends a `completed`
  event. `completedAt` reflects only the current completed state. Prior events
  remain in task history.
- Completion data remains in history; completed tasks are not deleted.
- Completing a task cancels unsatisfied reminder schedules. Reopening a task
  does not automatically reschedule reminders unless the user or service
  explicitly restores eligible schedules.

Soft deletion sets `deletedAt`, keeps the task and completion history, and
cancels active reminders. Trash is the set of tasks with `deletedAt != null`.
Soft-deleted tasks remain excluded from normal views. Restore clears `deletedAt`
and leaves completion/category state unchanged, but is rejected if its category
is deleted; restore that category first or reassign the task to an active one.
For an incomplete task, stored
reminder records remain cancelled; an explicit restore/remind action may reschedule
future reminders. Completed-task reminders stay cancelled. A category reference
may remain on a task when the personal category is soft-deleted, preserving its
historical label. Project deletion clears `projectId`, so affected tasks become
unassigned. Neither a deleted category nor project may be newly assigned until
restored and any name conflict resolved.
Permanent deletion is an explicit, confirmed action from trash. It permanently
removes the task and all its reminder records and notification references. It does
not delete categories or projects. Cross-collection cleanup uses the recovery
journal described in `STORAGE_DESIGN.md`; the UI receives an incomplete-operation
error if the full removal is not confirmed.

Overdue is derived at read/render time:

`deletedAt == null && isCompleted == false && deadlineAt != null &&
deadlineAt < currentTime`

It must not be stored as a field or enum status.

## Reminder

Fields:

| Field | Type | Rules |
|---|---|---|
| `id` | string | Required; immutable; unique within the Reminder collection. |
| `taskId` | string | Required; references the task. |
| `ownerId` | string | Required; must equal the task owner. |
| `scheduledAt` | string | Required ISO-8601 UTC instant; must be strictly later than current time when created or rescheduled. |
| `channel` | enum | `inApp` or `localNotification`. |
| `status` | enum | `active`, `delivered`, or `cancelled`; describes the persisted reminder lifecycle. |
| `deliveryState` | enum | `notApplicable`, `pending`, `scheduled`, `delivered`, `permissionDenied`, `failed`, or `cancelled`; describes OS notification scheduling/delivery only. |
| `notificationRef` | string or null | Opaque OS notification identifier when one is scheduled; never the source of truth. |
| `createdAt` | string | Required; immutable after creation. |
| `updatedAt` | string | Required; updated for reminder mutations. |

A task may have zero or more persisted reminders. An in-app reminder is delivered
by application logic when its due instant passes while the task is active and
incomplete. A local notification is a separate OS schedule derived from the
persisted reminder record. The stored record remains the source of truth if the
OS schedule is absent or stale. No notification API is implemented in M2-A.

When local notification support is implemented later:

- The app must check the OS permission state before scheduling.
- Permission denied sets `deliveryState=permissionDenied`; it does not remove the
  reminder record or silently change its channel. The user may explicitly change
  its channel to `inApp`.
- Permission not determined leaves `deliveryState=pending`; it is not success.
- Scheduling failure sets `deliveryState=failed` and keeps the record recoverable.
- Canceling or rescheduling must report success or failure explicitly to the
  application service and screen.

Reminder presentation is recalculated when its own stored schedule or task
eligibility changes. M2-A defines the reminder state and rescheduling/cancellation
rules:

- Changing a reminder's `scheduledAt` updates the persisted due instant and
  requests OS rescheduling. Initial reminders are fixed instants: changing a task
  title, description, or deadline does not shift them.
- Completing a task persists cancellation of active reminder records and requests
  cancellation of corresponding OS notification schedules.
- Soft-deleting a task does the same. The record is retained with `status=cancelled`.
- Restoring an incomplete task leaves reminders cancelled until the user explicitly
  restores them; then only future reminders are made active and scheduled again.
- Restoring a completed task never reactivates reminders.
- Permanent task deletion first requests cancellation of every known OS schedule.
  Keep the task/reminder records in trash and return an incomplete-operation
  error if cancellation fails, so the cancellation can be retried. After each
  schedule is confirmed cancelled or already absent, journal removal of the
  task and reminder records. If the OS reports an unrecoverable cancellation
  failure, do not claim deletion completed; an OS notification may still fire.
- OS schedule cancellation/rescheduling can fail independently of JSON persistence;
  `deliveryState`, `notificationRef`, and startup reconciliation record and repair
  that divergence. They do not guarantee OS delivery.

## Relationship and cardinality summary

| Relationship | Cardinality | Integrity rule |
|---|---|---|
| User to tasks | 1 to zero or many | Task owner is immutable and must exist; disabled users retain records but cannot start a session. |
| User to personal categories | 1 to zero or many | Personal category owner must exist. |
| User to projects | 1 to zero or many | Project owner must exist. |
| User to reminders | 1 to zero or many | Reminder owner must equal task owner. |
| Category to tasks | 1 to zero or many | Each task has one system category or one personal category owned by that task's user; deleted categories remain historical references only. |
| Project to tasks | 1 to zero or many (each task optional) | Project and task owner must match; project deletion clears all references in the same journaled operation. |
| Task to category | Many tasks to exactly 1 category | Category exists and is system or owned by task owner. |
| Task to project | Many tasks to zero or 1 project | Project exists and is owned by task owner. |
| Task to reminders | 1 to zero or many | Reminder task must exist and belong to the same owner. |

## Cross-record validation

- Never accept owner IDs supplied by a screen as authority. Services read the
  authenticated user's ID and enforce it.
- A repository can reject malformed records, but ownership and cross-collection
  reference checks belong in services.
- A system category read is globally visible but no regular user can mutate it.
- Another user's personal category or project must not be returned in a list.
- A task update must revalidate category and project ownership before saving.
- Permanent deletion of a category is blocked while any active or trashed task
  references it. Project deletion clears references before it can be permanently
  removed.
- If a cross-record operation fails, it must return a structured error and not
  report success.

## M2-A open implementation and validation items

- Android and iOS native integration, API behavior, and representative-device
  performance verification for the selected crypto and SecureStore adapters;
  the MVP profile is recorded in D19.
- An explicit operator procedure for manual recovery of inconsistent bootstrap
  state; the setup interface and automated recovery invariants are implemented
  or specified in `AUTHENTICATION_DESIGN.md`.
- The authoritative set of predefined system-category IDs/names and seed revision.
