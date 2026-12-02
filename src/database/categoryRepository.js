const { STORAGE_KEYS } = require('../constants/storageKeys');
const {
  StorageFailure,
  failure,
  success,
} = require('./storageErrors');
const {
  validateCategoryCollection,
  validateCategoryRecord,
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
    STORAGE_KEYS.categories,
    fieldErrors,
  );
}

function abort(result) {
  throw new StorageFailure(result);
}

function snapshotInput(value, operation) {
  const serialized = serializeJson(
    value,
    operation,
    STORAGE_KEYS.categories,
  );
  if (!serialized.ok) return serialized;
  return success(JSON.parse(serialized.data));
}

function validateStoredCategories(categories, operation) {
  const validation = validateCategoryCollection(categories);
  if (!validation.ok) abort(validation);
  if (!Array.isArray(validation.data)) {
    abort(
      failure('INVALID_COLLECTION', operation, STORAGE_KEYS.categories),
    );
  }
  return validation.data;
}

function createCategoryRepository(storage = defaultStorage) {
  if (
    !storage ||
    typeof storage.readCollection !== 'function' ||
    typeof storage.mutateCollection !== 'function'
  ) {
    throw new TypeError('A storage foundation is required.');
  }

  async function readCategories(operation) {
    const result = await storage.readCollection(STORAGE_KEYS.categories);
    if (!result.ok) return result;
    if (!result.data.found) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.categories,
      );
    }

    return validateCategoryCollection(result.data.value);
  }

  async function mutateCategories(operation, mutation) {
    return storage.mutateCollection(
      STORAGE_KEYS.categories,
      (currentCategories, { found }) => {
        if (!found) {
          abort(
            failure(
              'INTEGRITY_VIOLATION',
              operation,
              STORAGE_KEYS.categories,
            ),
          );
        }

        const categories = validateStoredCategories(
          currentCategories,
          operation,
        );
        const nextCategories = mutation(categories);
        const validation = validateCategoryCollection(nextCategories);
        if (!validation.ok) abort(validation);
        return validation.data;
      },
    );
  }

  function getMutatedCategory(result, id, operation) {
    if (!result.ok) return result;
    const category = result.data.value.find((record) => record.id === id);
    if (!category) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.categories,
      );
    }
    return success(category);
  }

  async function getAll() {
    const result = await readCategories('get-all-categories');
    if (!result.ok) return result;
    return success(result.data);
  }

  async function getById(id) {
    if (!isValidId(id)) {
      return invalidInput('get-category-by-id', {
        id: 'Must be a non-empty string.',
      });
    }

    const result = await readCategories('get-category-by-id');
    if (!result.ok) return result;
    const category = result.data.find((record) => record.id === id);
    if (!category) {
      return failure(
        'NOT_FOUND',
        'get-category-by-id',
        STORAGE_KEYS.categories,
      );
    }
    return success(category);
  }

  async function getByOwner(ownerId) {
    if (!isValidId(ownerId)) {
      return invalidInput('get-categories-by-owner', {
        ownerId: 'Must be a non-empty string.',
      });
    }

    const result = await readCategories('get-categories-by-owner');
    if (!result.ok) return result;
    return success(
      result.data.filter(
        (category) =>
          category.type === 'system' || category.ownerId === ownerId,
      ),
    );
  }

  async function create(category) {
    if (!isPlainObject(category)) {
      return validateCategoryRecord(category);
    }

    const snapshot = snapshotInput(category, 'create-category');
    if (!snapshot.ok) return snapshot;
    const candidate = snapshot.data;
    const validation = validateCategoryRecord(candidate);
    if (!validation.ok) return validation;
    if (candidate.type === 'system') {
      return failure(
        'CONFLICT',
        'create-category',
        STORAGE_KEYS.categories,
        { type: 'System categories are created only by initialization.' },
      );
    }

    const result = await mutateCategories('create-category', (categories) => [
      ...categories,
      candidate,
    ]);

    return getMutatedCategory(result, candidate.id, 'create-category');
  }

  async function update(id, patch) {
    if (!isValidId(id)) {
      return invalidInput('update-category', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(patch)) {
      return invalidInput('update-category', {
        patch: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(patch, 'update-category');
    if (!snapshot.ok) return snapshot;
    const candidatePatch = snapshot.data;

    const immutableErrors = {};
    for (const field of ['id', 'createdAt', 'type', 'ownerId']) {
      if (hasOwn(candidatePatch, field)) {
        immutableErrors[field] = 'Cannot be changed.';
      }
    }
    if (!hasOwn(candidatePatch, 'updatedAt')) {
      immutableErrors.updatedAt = 'Must be supplied by the caller.';
    }
    if (Object.keys(immutableErrors).length > 0) {
      return invalidInput('update-category', immutableErrors);
    }

    const result = await mutateCategories('update-category', (categories) => {
      const index = categories.findIndex((category) => category.id === id);
      if (index < 0) {
        abort(
          failure(
            'NOT_FOUND',
            'update-category',
            STORAGE_KEYS.categories,
          ),
        );
      }

      const current = categories[index];
      if (current.type === 'system') {
        abort(
          failure(
            'CONFLICT',
            'update-category',
            STORAGE_KEYS.categories,
            { id: 'System categories are immutable.' },
          ),
        );
      }

      const updated = { ...current, ...candidatePatch };
      const validation = validateCategoryRecord(updated);
      if (!validation.ok) abort(validation);

      const nextCategories = [...categories];
      nextCategories[index] = updated;
      return nextCategories;
    });

    return getMutatedCategory(result, id, 'update-category');
  }

  async function deleteCategory(id, lifecycle) {
    if (!isValidId(id)) {
      return invalidInput('delete-category', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(lifecycle)) {
      return invalidInput('delete-category', {
        lifecycle: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(lifecycle, 'delete-category');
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
      return invalidInput('delete-category', lifecycleErrors);
    }

    const result = await mutateCategories('delete-category', (categories) => {
      const index = categories.findIndex((category) => category.id === id);
      if (index < 0) {
        abort(
          failure(
            'NOT_FOUND',
            'delete-category',
            STORAGE_KEYS.categories,
          ),
        );
      }

      const current = categories[index];
      if (current.type === 'system') {
        abort(
          failure(
            'CONFLICT',
            'delete-category',
            STORAGE_KEYS.categories,
            { id: 'System categories cannot be deleted.' },
          ),
        );
      }

      const updated = {
        ...current,
        deletedAt: candidateLifecycle.deletedAt,
        updatedAt: candidateLifecycle.updatedAt,
      };
      const validation = validateCategoryRecord(updated);
      if (!validation.ok) abort(validation);

      const nextCategories = [...categories];
      nextCategories[index] = updated;
      return nextCategories;
    });

    return getMutatedCategory(result, id, 'delete-category');
  }

  return {
    create,
    delete: deleteCategory,
    getAll,
    getById,
    getByOwner,
    update,
  };
}

module.exports = { createCategoryRepository };
