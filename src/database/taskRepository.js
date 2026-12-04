const { STORAGE_KEYS } = require('../constants/storageKeys');
const {
  StorageFailure,
  failure,
  success,
} = require('./storageErrors');
const {
  validateTaskCollection,
  validateTaskRecord,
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
  return failure('INVALID_RECORD', operation, STORAGE_KEYS.tasks, fieldErrors);
}

function abort(result) {
  throw new StorageFailure(result);
}

function snapshotInput(value, operation) {
  const serialized = serializeJson(value, operation, STORAGE_KEYS.tasks);
  if (!serialized.ok) return serialized;
  return success(JSON.parse(serialized.data));
}

function validateStoredTasks(tasks, operation) {
  const validation = validateTaskCollection(tasks);
  if (!validation.ok) abort(validation);
  if (!Array.isArray(validation.data)) {
    abort(failure('INVALID_COLLECTION', operation, STORAGE_KEYS.tasks));
  }
  return validation.data;
}

function historyIsAppendOnly(previous, next) {
  if (next.length < previous.length) return false;
  for (let index = 0; index < previous.length; index += 1) {
    if (JSON.stringify(previous[index]) !== JSON.stringify(next[index])) {
      return false;
    }
  }
  return true;
}

function createTaskRepository(storage = defaultStorage) {
  if (
    !storage ||
    typeof storage.readCollection !== 'function' ||
    typeof storage.mutateCollection !== 'function'
  ) {
    throw new TypeError('A storage foundation is required.');
  }

  async function readTasks(operation) {
    const result = await storage.readCollection(STORAGE_KEYS.tasks);
    if (!result.ok) return result;
    if (!result.data.found) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.tasks,
      );
    }
    return validateTaskCollection(result.data.value);
  }

  async function mutateTasks(operation, mutation) {
    return storage.mutateCollection(
      STORAGE_KEYS.tasks,
      (currentTasks, { found }) => {
        if (!found) {
          abort(
            failure('INTEGRITY_VIOLATION', operation, STORAGE_KEYS.tasks),
          );
        }

        const tasks = validateStoredTasks(currentTasks, operation);
        const nextTasks = mutation(tasks);
        const validation = validateTaskCollection(nextTasks);
        if (!validation.ok) abort(validation);
        return validation.data;
      },
    );
  }

  function getMutatedTask(result, id, operation) {
    if (!result.ok) return result;
    const task = result.data.value.find((record) => record.id === id);
    if (!task) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.tasks,
      );
    }
    return success(task);
  }

  async function getAll() {
    const result = await readTasks('get-all-tasks');
    if (!result.ok) return result;
    return success(result.data);
  }

  async function getById(id) {
    if (!isValidId(id)) {
      return invalidInput('get-task-by-id', {
        id: 'Must be a non-empty string.',
      });
    }

    const result = await readTasks('get-task-by-id');
    if (!result.ok) return result;
    const task = result.data.find((record) => record.id === id);
    if (!task) {
      return failure('NOT_FOUND', 'get-task-by-id', STORAGE_KEYS.tasks);
    }
    return success(task);
  }

  async function getByOwner(ownerId) {
    if (!isValidId(ownerId)) {
      return invalidInput('get-tasks-by-owner', {
        ownerId: 'Must be a non-empty string.',
      });
    }

    const result = await readTasks('get-tasks-by-owner');
    if (!result.ok) return result;
    return success(result.data.filter((task) => task.ownerId === ownerId));
  }

  async function create(task) {
    if (!isPlainObject(task)) return validateTaskRecord(task);

    const snapshot = snapshotInput(task, 'create-task');
    if (!snapshot.ok) return snapshot;
    const candidate = snapshot.data;
    const validation = validateTaskRecord(candidate);
    if (!validation.ok) return validation;

    const result = await mutateTasks('create-task', (tasks) => [
      ...tasks,
      candidate,
    ]);
    return getMutatedTask(result, candidate.id, 'create-task');
  }

  async function update(id, patch) {
    if (!isValidId(id)) {
      return invalidInput('update-task', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(patch)) {
      return invalidInput('update-task', {
        patch: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(patch, 'update-task');
    if (!snapshot.ok) return snapshot;
    const candidatePatch = snapshot.data;

    const immutableErrors = {};
    for (const field of ['id', 'ownerId', 'createdAt']) {
      if (hasOwn(candidatePatch, field)) {
        immutableErrors[field] = 'Cannot be changed.';
      }
    }
    if (!hasOwn(candidatePatch, 'updatedAt')) {
      immutableErrors.updatedAt = 'Must be supplied by the caller.';
    }
    if (Object.keys(immutableErrors).length > 0) {
      return invalidInput('update-task', immutableErrors);
    }

    const result = await mutateTasks('update-task', (tasks) => {
      const index = tasks.findIndex((task) => task.id === id);
      if (index < 0) {
        abort(failure('NOT_FOUND', 'update-task', STORAGE_KEYS.tasks));
      }

      const current = tasks[index];
      const updated = { ...current, ...candidatePatch };
      const validation = validateTaskRecord(updated);
      if (!validation.ok) abort(validation);
      if (
        !historyIsAppendOnly(
          current.completion.history,
          updated.completion.history,
        )
      ) {
        abort(
          failure('INVALID_RECORD', 'update-task', STORAGE_KEYS.tasks, {
            'completion.history':
              'Existing completion history cannot be changed or removed.',
          }),
        );
      }

      const nextTasks = [...tasks];
      nextTasks[index] = updated;
      return nextTasks;
    });

    return getMutatedTask(result, id, 'update-task');
  }

  async function deleteTask(id, lifecycle) {
    if (!isValidId(id)) {
      return invalidInput('delete-task', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(lifecycle)) {
      return invalidInput('delete-task', {
        lifecycle: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(lifecycle, 'delete-task');
    if (!snapshot.ok) return snapshot;
    const candidateLifecycle = snapshot.data;
    const lifecycleErrors = {};
    if (!isCanonicalUtcTimestamp(candidateLifecycle.deletedAt)) {
      lifecycleErrors.deletedAt =
        'Must be a service-supplied canonical UTC timestamp.';
    }
    if (!isCanonicalUtcTimestamp(candidateLifecycle.updatedAt)) {
      lifecycleErrors.updatedAt =
        'Must be a service-supplied canonical UTC timestamp.';
    }
    if (Object.keys(lifecycleErrors).length > 0) {
      return invalidInput('delete-task', lifecycleErrors);
    }

    const result = await mutateTasks('delete-task', (tasks) => {
      const index = tasks.findIndex((task) => task.id === id);
      if (index < 0) {
        abort(failure('NOT_FOUND', 'delete-task', STORAGE_KEYS.tasks));
      }

      const updated = {
        ...tasks[index],
        deletedAt: candidateLifecycle.deletedAt,
        updatedAt: candidateLifecycle.updatedAt,
      };
      const validation = validateTaskRecord(updated);
      if (!validation.ok) abort(validation);

      const nextTasks = [...tasks];
      nextTasks[index] = updated;
      return nextTasks;
    });

    return getMutatedTask(result, id, 'delete-task');
  }

  return {
    create,
    delete: deleteTask,
    getAll,
    getById,
    getByOwner,
    update,
  };
}

module.exports = { createTaskRepository };
