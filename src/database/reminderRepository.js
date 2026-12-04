const { STORAGE_KEYS } = require('../constants/storageKeys');
const {
  StorageFailure,
  failure,
  success,
} = require('./storageErrors');
const {
  validateReminderCollection,
  validateReminderRecord,
} = require('./entityValidators');
const {
  isCanonicalUtcTimestamp,
  serializeJson,
} = require('./storageSerialization');
const defaultStorage = require('./asyncStorageAdapter');

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isValidId(id) {
  return typeof id === 'string' && id.trim().length > 0;
}

function invalidInput(operation, fieldErrors) {
  return failure(
    'INVALID_RECORD',
    operation,
    STORAGE_KEYS.reminders,
    fieldErrors,
  );
}

function abort(result) {
  throw new StorageFailure(result);
}

function snapshotInput(value, operation) {
  const serialized = serializeJson(value, operation, STORAGE_KEYS.reminders);
  if (!serialized.ok) return serialized;
  return success(JSON.parse(serialized.data));
}

function validateStoredReminders(reminders, operation) {
  const validation = validateReminderCollection(reminders);
  if (!validation.ok) abort(validation);
  if (!Array.isArray(validation.data)) {
    abort(failure('INVALID_COLLECTION', operation, STORAGE_KEYS.reminders));
  }
  return validation.data;
}

function createReminderRepository(storage = defaultStorage) {
  if (
    !storage ||
    typeof storage.readCollection !== 'function' ||
    typeof storage.mutateCollection !== 'function'
  ) {
    throw new TypeError('A storage foundation is required.');
  }

  async function readReminders(operation) {
    const result = await storage.readCollection(STORAGE_KEYS.reminders);
    if (!result.ok) return result;
    if (!result.data.found) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.reminders,
      );
    }
    return validateReminderCollection(result.data.value);
  }

  async function mutateReminders(operation, mutation) {
    return storage.mutateCollection(
      STORAGE_KEYS.reminders,
      (currentReminders, { found }) => {
        if (!found) {
          abort(
            failure(
              'INTEGRITY_VIOLATION',
              operation,
              STORAGE_KEYS.reminders,
            ),
          );
        }

        const reminders = validateStoredReminders(
          currentReminders,
          operation,
        );
        const nextReminders = mutation(reminders);
        const validation = validateReminderCollection(nextReminders);
        if (!validation.ok) abort(validation);
        return validation.data;
      },
    );
  }

  function getMutatedReminder(result, id, operation) {
    if (!result.ok) return result;
    const reminder = result.data.value.find((record) => record.id === id);
    if (!reminder) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.reminders,
      );
    }
    return success(reminder);
  }

  async function getAll() {
    const result = await readReminders('get-all-reminders');
    if (!result.ok) return result;
    return success(result.data);
  }

  async function getById(id) {
    if (!isValidId(id)) {
      return invalidInput('get-reminder-by-id', {
        id: 'Must be a non-empty string.',
      });
    }

    const result = await readReminders('get-reminder-by-id');
    if (!result.ok) return result;
    const reminder = result.data.find((record) => record.id === id);
    if (!reminder) {
      return failure(
        'NOT_FOUND',
        'get-reminder-by-id',
        STORAGE_KEYS.reminders,
      );
    }
    return success(reminder);
  }

  async function getByTaskId(taskId) {
    if (!isValidId(taskId)) {
      return invalidInput('get-reminders-by-task-id', {
        taskId: 'Must be a non-empty string.',
      });
    }

    const result = await readReminders('get-reminders-by-task-id');
    if (!result.ok) return result;
    return success(
      result.data.filter((reminder) => reminder.taskId === taskId),
    );
  }

  async function create(reminder) {
    if (!isPlainObject(reminder)) return validateReminderRecord(reminder);

    const snapshot = snapshotInput(reminder, 'create-reminder');
    if (!snapshot.ok) return snapshot;
    const candidate = snapshot.data;
    const validation = validateReminderRecord(candidate);
    if (!validation.ok) return validation;

    const result = await mutateReminders('create-reminder', (reminders) => [
      ...reminders,
      candidate,
    ]);
    return getMutatedReminder(result, candidate.id, 'create-reminder');
  }

  async function update(id, patch) {
    if (!isValidId(id)) {
      return invalidInput('update-reminder', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(patch)) {
      return invalidInput('update-reminder', {
        patch: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(patch, 'update-reminder');
    if (!snapshot.ok) return snapshot;
    const candidatePatch = snapshot.data;

    const immutableErrors = {};
    for (const field of ['id', 'taskId', 'ownerId', 'createdAt']) {
      if (hasOwn(candidatePatch, field)) {
        immutableErrors[field] = 'Cannot be changed.';
      }
    }
    if (!hasOwn(candidatePatch, 'updatedAt')) {
      immutableErrors.updatedAt = 'Must be supplied by the caller.';
    }
    if (Object.keys(immutableErrors).length > 0) {
      return invalidInput('update-reminder', immutableErrors);
    }

    const result = await mutateReminders('update-reminder', (reminders) => {
      const index = reminders.findIndex((reminder) => reminder.id === id);
      if (index < 0) {
        abort(
          failure('NOT_FOUND', 'update-reminder', STORAGE_KEYS.reminders),
        );
      }

      const updated = { ...reminders[index], ...candidatePatch };
      const validation = validateReminderRecord(updated);
      if (!validation.ok) abort(validation);

      const nextReminders = [...reminders];
      nextReminders[index] = updated;
      return nextReminders;
    });

    return getMutatedReminder(result, id, 'update-reminder');
  }

  async function deleteReminder(id, cancellation) {
    if (!isValidId(id)) {
      return invalidInput('delete-reminder', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(cancellation)) {
      return invalidInput('delete-reminder', {
        cancellation: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(cancellation, 'delete-reminder');
    if (!snapshot.ok) return snapshot;
    const candidateCancellation = snapshot.data;
    const cancellationErrors = {};
    if (candidateCancellation.status !== 'cancelled') {
      cancellationErrors.status = 'Must be cancelled.';
    }
    if (
      !isCanonicalUtcTimestamp(candidateCancellation.updatedAt)
    ) {
      cancellationErrors.updatedAt =
        'Must be a service-supplied canonical UTC timestamp.';
    }
    if (Object.keys(cancellationErrors).length > 0) {
      return invalidInput('delete-reminder', cancellationErrors);
    }

    const result = await mutateReminders('delete-reminder', (reminders) => {
      const index = reminders.findIndex((reminder) => reminder.id === id);
      if (index < 0) {
        abort(
          failure('NOT_FOUND', 'delete-reminder', STORAGE_KEYS.reminders),
        );
      }

      const updated = {
        ...reminders[index],
        status: candidateCancellation.status,
        deliveryState: candidateCancellation.deliveryState,
        notificationRef: candidateCancellation.notificationRef,
        updatedAt: candidateCancellation.updatedAt,
      };
      const validation = validateReminderRecord(updated);
      if (!validation.ok) abort(validation);

      const nextReminders = [...reminders];
      nextReminders[index] = updated;
      return nextReminders;
    });

    return getMutatedReminder(result, id, 'delete-reminder');
  }

  return {
    create,
    delete: deleteReminder,
    getAll,
    getById,
    getByTaskId,
    update,
  };
}

module.exports = { createReminderRepository };
