const { STORAGE_KEYS } = require('../constants/storageKeys');
const {
  StorageFailure,
  failure,
  success,
} = require('./storageErrors');
const {
  validateUserCollection,
  validateUserRecord,
} = require('./entityValidators');
const { serializeJson } = require('./storageSerialization');
const defaultStorage = require('./asyncStorageAdapter');

const PUBLIC_USER_FIELDS = [
  'id',
  'fullName',
  'emailNormalized',
  'role',
  'accountStatus',
  'authVersion',
  'createdAt',
  'updatedAt',
];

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
  return failure('INVALID_RECORD', operation, STORAGE_KEYS.users, fieldErrors);
}

function toPublicUser(user) {
  const result = {};
  for (const field of PUBLIC_USER_FIELDS) result[field] = user[field];
  return result;
}

function normalizeEmail(email) {
  if (typeof email !== 'string') return null;
  const normalized = email.normalize('NFC').trim().toLowerCase();
  const length = Array.from(normalized).length;
  if (
    length < 3 ||
    length > 254 ||
    /\s/.test(normalized) ||
    /[<>]/.test(normalized)
  ) {
    return null;
  }
  return normalized;
}

function abort(result) {
  throw new StorageFailure(result);
}

function snapshotInput(value, operation) {
  const serialized = serializeJson(value, operation, STORAGE_KEYS.users);
  if (!serialized.ok) return serialized;
  return success(JSON.parse(serialized.data));
}

function validateStoredUsers(users, operation) {
  const validation = validateUserCollection(users);
  if (!validation.ok) abort(validation);
  if (!Array.isArray(validation.data)) {
    abort(failure('INVALID_COLLECTION', operation, STORAGE_KEYS.users));
  }
  return validation.data;
}

function createUserRepository(storage = defaultStorage) {
  if (
    !storage ||
    typeof storage.readCollection !== 'function' ||
    typeof storage.mutateCollection !== 'function'
  ) {
    throw new TypeError('A storage foundation is required.');
  }

  async function readUsers(operation) {
    const result = await storage.readCollection(STORAGE_KEYS.users);
    if (!result.ok) return result;
    if (!result.data.found) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.users,
      );
    }

    return validateUserCollection(result.data.value);
  }

  async function mutateUsers(operation, mutation) {
    return storage.mutateCollection(
      STORAGE_KEYS.users,
      (currentUsers, { found }) => {
        if (!found) {
          abort(
            failure('INTEGRITY_VIOLATION', operation, STORAGE_KEYS.users),
          );
        }

        const users = validateStoredUsers(currentUsers, operation);
        const nextUsers = mutation(users);
        const validation = validateUserCollection(nextUsers);
        if (!validation.ok) abort(validation);
        return validation.data;
      },
    );
  }

  function getMutatedUser(result, id, operation) {
    if (!result.ok) return result;
    const user = result.data.value.find((record) => record.id === id);
    if (!user) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.users,
      );
    }
    return success(toPublicUser(user));
  }

  async function getAll() {
    const result = await readUsers('get-all-users');
    if (!result.ok) return result;
    return success(result.data.map(toPublicUser));
  }

  async function getById(id) {
    if (!isValidId(id)) {
      return invalidInput('get-user-by-id', {
        id: 'Must be a non-empty string.',
      });
    }

    const result = await readUsers('get-user-by-id');
    if (!result.ok) return result;
    const user = result.data.find((record) => record.id === id);
    if (!user) {
      return failure(
        'NOT_FOUND',
        'get-user-by-id',
        STORAGE_KEYS.users,
      );
    }
    return success(toPublicUser(user));
  }

  async function findByEmail(email) {
    const emailNormalized = normalizeEmail(email);
    if (emailNormalized === null) {
      return invalidInput('find-user-by-email', {
        email: 'Must be a valid normalized email input.',
      });
    }

    const result = await readUsers('find-user-by-email');
    if (!result.ok) return result;
    const user = result.data.find(
      (record) => record.emailNormalized === emailNormalized,
    );
    if (!user) {
      return failure(
        'NOT_FOUND',
        'find-user-by-email',
        STORAGE_KEYS.users,
      );
    }

    return success(toPublicUser(user));
  }

  async function create(user) {
    if (!isPlainObject(user)) return validateUserRecord(user);
    const snapshot = snapshotInput(user, 'create-user');
    if (!snapshot.ok) return snapshot;
    const candidate = snapshot.data;
    const validation = validateUserRecord(candidate);
    if (!validation.ok) return validation;

    const result = await mutateUsers('create-user', (users) => {
      const fieldErrors = {};
      if (users.some((record) => record.id === candidate.id)) {
        fieldErrors.id = 'ID must be unique within the user collection.';
      }
      if (
        users.some(
          (record) =>
            record.emailNormalized === candidate.emailNormalized,
        )
      ) {
        fieldErrors.emailNormalized =
          'Normalized email must be unique.';
      }
      if (Object.keys(fieldErrors).length > 0) {
        abort(
          failure(
            'CONFLICT',
            'create-user',
            STORAGE_KEYS.users,
            fieldErrors,
          ),
        );
      }
      return [...users, candidate];
    });

    return getMutatedUser(result, candidate.id, 'create-user');
  }

  async function update(id, patch) {
    if (!isValidId(id)) {
      return invalidInput('update-user', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(patch)) {
      return invalidInput('update-user', {
        patch: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(patch, 'update-user');
    if (!snapshot.ok) return snapshot;
    const candidatePatch = snapshot.data;

    const immutableErrors = {};
    if (hasOwn(candidatePatch, 'id')) {
      immutableErrors.id = 'ID cannot be changed.';
    }
    if (hasOwn(candidatePatch, 'createdAt')) {
      immutableErrors.createdAt = 'Creation time cannot be changed.';
    }
    if (!hasOwn(candidatePatch, 'updatedAt')) {
      immutableErrors.updatedAt = 'Must be supplied by the caller.';
    }
    if (Object.keys(immutableErrors).length > 0) {
      return invalidInput('update-user', immutableErrors);
    }

    const result = await mutateUsers('update-user', (users) => {
      const index = users.findIndex((record) => record.id === id);
      if (index < 0) {
        abort(
          failure('NOT_FOUND', 'update-user', STORAGE_KEYS.users),
        );
      }

      const current = users[index];
      const updated = { ...current, ...candidatePatch };
      const validation = validateUserRecord(updated);
      if (!validation.ok) abort(validation);

      if (
        users.some(
          (record) =>
            record.id !== id &&
            record.emailNormalized === updated.emailNormalized,
        )
      ) {
        abort(
          failure('CONFLICT', 'update-user', STORAGE_KEYS.users, {
            emailNormalized: 'Normalized email must be unique.',
          }),
        );
      }

      const nextUsers = [...users];
      nextUsers[index] = updated;
      return nextUsers;
    });

    return getMutatedUser(result, id, 'update-user');
  }

  async function deleteUser(id) {
    if (!isValidId(id)) {
      return invalidInput('delete-user', {
        id: 'Must be a non-empty string.',
      });
    }

    return failure(
      'CONFLICT',
      'delete-user',
      STORAGE_KEYS.users,
      { id: 'User deletion is outside the approved initial scope.' },
    );
  }

  return {
    create,
    delete: deleteUser,
    findByEmail,
    getAll,
    getById,
    update,
  };
}

module.exports = { createUserRepository };
