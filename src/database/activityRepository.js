const { STORAGE_KEYS } = require('../constants/storageKeys');
const {
  StorageFailure,
  failure,
  success,
} = require('./storageErrors');
const { serializeJson } = require('./storageSerialization');
const defaultStorage = require('./asyncStorageAdapter');

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isValidId(id) {
  return typeof id === 'string' && id.trim().length > 0;
}

function abort(result) {
  throw new StorageFailure(result);
}

function snapshotInput(value, operation) {
  const serialized = serializeJson(value, operation, STORAGE_KEYS.activities);
  if (!serialized.ok) return serialized;
  return success(JSON.parse(serialized.data));
}

function createActivityRepository(storage = defaultStorage) {
  if (
    !storage ||
    typeof storage.readCollection !== 'function' ||
    typeof storage.mutateCollection !== 'function'
  ) {
    throw new TypeError('A storage foundation is required.');
  }

  async function getAll() {
    const result = await storage.readCollection(STORAGE_KEYS.activities);
    if (!result.ok) return result;
    if (!result.data.found) {
      return success([]);
    }
    const activities = result.data.value;
    if (!Array.isArray(activities)) {
      return failure('INVALID_COLLECTION', 'get-all-activities', STORAGE_KEYS.activities);
    }
    return success(activities);
  }

  async function create(activity) {
    if (!isPlainObject(activity)) {
      return failure('INVALID_RECORD', 'create-activity', STORAGE_KEYS.activities, {
        record: 'Must be a plain object.',
      });
    }

    const snapshot = snapshotInput(activity, 'create-activity');
    if (!snapshot.ok) return snapshot;
    const candidate = snapshot.data;

    if (!isValidId(candidate.id) || !isValidId(candidate.type) || !isValidId(candidate.description)) {
      return failure('INVALID_RECORD', 'create-activity', STORAGE_KEYS.activities, {
        fields: 'id, type, and description are required non-empty strings.',
      });
    }

    const result = await storage.mutateCollection(
      STORAGE_KEYS.activities,
      (currentActivities, { found }) => {
        const activities = found && Array.isArray(currentActivities) ? currentActivities : [];
        if (activities.some((record) => record.id === candidate.id)) {
          abort(failure('CONFLICT', 'create-activity', STORAGE_KEYS.activities, {
            id: 'Activity ID must be unique.',
          }));
        }
        return [...activities, candidate];
      },
    );

    if (!result.ok) return result;
    const created = result.data.value.find((record) => record.id === candidate.id);
    return success(created || candidate);
  }

  return {
    create,
    getAll,
  };
}

module.exports = { createActivityRepository };
