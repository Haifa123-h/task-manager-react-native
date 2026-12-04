const { STORAGE_KEYS } = require('../constants/storageKeys');
const {
  StorageFailure,
  failure,
  success,
} = require('./storageErrors');
const {
  validateProjectCollection,
  validateProjectRecord,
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
    STORAGE_KEYS.projects,
    fieldErrors,
  );
}

function abort(result) {
  throw new StorageFailure(result);
}

function snapshotInput(value, operation) {
  const serialized = serializeJson(value, operation, STORAGE_KEYS.projects);
  if (!serialized.ok) return serialized;
  return success(JSON.parse(serialized.data));
}

function validateStoredProjects(projects, operation) {
  const validation = validateProjectCollection(projects);
  if (!validation.ok) abort(validation);
  if (!Array.isArray(validation.data)) {
    abort(failure('INVALID_COLLECTION', operation, STORAGE_KEYS.projects));
  }
  return validation.data;
}

function createProjectRepository(storage = defaultStorage) {
  if (
    !storage ||
    typeof storage.readCollection !== 'function' ||
    typeof storage.mutateCollection !== 'function'
  ) {
    throw new TypeError('A storage foundation is required.');
  }

  async function readProjects(operation) {
    const result = await storage.readCollection(STORAGE_KEYS.projects);
    if (!result.ok) return result;
    if (!result.data.found) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.projects,
      );
    }

    return validateProjectCollection(result.data.value);
  }

  async function mutateProjects(operation, mutation) {
    return storage.mutateCollection(
      STORAGE_KEYS.projects,
      (currentProjects, { found }) => {
        if (!found) {
          abort(
            failure(
              'INTEGRITY_VIOLATION',
              operation,
              STORAGE_KEYS.projects,
            ),
          );
        }

        const projects = validateStoredProjects(currentProjects, operation);
        const nextProjects = mutation(projects);
        const validation = validateProjectCollection(nextProjects);
        if (!validation.ok) abort(validation);
        return validation.data;
      },
    );
  }

  function getMutatedProject(result, id, operation) {
    if (!result.ok) return result;
    const project = result.data.value.find((record) => record.id === id);
    if (!project) {
      return failure(
        'INTEGRITY_VIOLATION',
        operation,
        STORAGE_KEYS.projects,
      );
    }
    return success(project);
  }

  async function getAll() {
    const result = await readProjects('get-all-projects');
    if (!result.ok) return result;
    return success(result.data);
  }

  async function getById(id) {
    if (!isValidId(id)) {
      return invalidInput('get-project-by-id', {
        id: 'Must be a non-empty string.',
      });
    }

    const result = await readProjects('get-project-by-id');
    if (!result.ok) return result;
    const project = result.data.find((record) => record.id === id);
    if (!project) {
      return failure(
        'NOT_FOUND',
        'get-project-by-id',
        STORAGE_KEYS.projects,
      );
    }
    return success(project);
  }

  async function getByOwner(ownerId) {
    if (!isValidId(ownerId)) {
      return invalidInput('get-projects-by-owner', {
        ownerId: 'Must be a non-empty string.',
      });
    }

    const result = await readProjects('get-projects-by-owner');
    if (!result.ok) return result;
    return success(
      result.data.filter((project) => project.ownerId === ownerId),
    );
  }

  async function create(project) {
    if (!isPlainObject(project)) return validateProjectRecord(project);

    const snapshot = snapshotInput(project, 'create-project');
    if (!snapshot.ok) return snapshot;
    const candidate = snapshot.data;
    const validation = validateProjectRecord(candidate);
    if (!validation.ok) return validation;

    const result = await mutateProjects('create-project', (projects) => [
      ...projects,
      candidate,
    ]);

    return getMutatedProject(result, candidate.id, 'create-project');
  }

  async function update(id, patch) {
    if (!isValidId(id)) {
      return invalidInput('update-project', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(patch)) {
      return invalidInput('update-project', {
        patch: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(patch, 'update-project');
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
      return invalidInput('update-project', immutableErrors);
    }

    const result = await mutateProjects('update-project', (projects) => {
      const index = projects.findIndex((project) => project.id === id);
      if (index < 0) {
        abort(
          failure('NOT_FOUND', 'update-project', STORAGE_KEYS.projects),
        );
      }

      const current = projects[index];
      const updated = { ...current, ...candidatePatch };
      const validation = validateProjectRecord(updated);
      if (!validation.ok) abort(validation);

      const nextProjects = [...projects];
      nextProjects[index] = updated;
      return nextProjects;
    });

    return getMutatedProject(result, id, 'update-project');
  }

  async function deleteProject(id, lifecycle) {
    if (!isValidId(id)) {
      return invalidInput('delete-project', {
        id: 'Must be a non-empty string.',
      });
    }
    if (!isPlainObject(lifecycle)) {
      return invalidInput('delete-project', {
        lifecycle: 'Must be an object.',
      });
    }

    const snapshot = snapshotInput(lifecycle, 'delete-project');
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
      return invalidInput('delete-project', lifecycleErrors);
    }

    const result = await mutateProjects('delete-project', (projects) => {
      const index = projects.findIndex((project) => project.id === id);
      if (index < 0) {
        abort(
          failure('NOT_FOUND', 'delete-project', STORAGE_KEYS.projects),
        );
      }

      const current = projects[index];
      const updated = {
        ...current,
        deletedAt: candidateLifecycle.deletedAt,
        updatedAt: candidateLifecycle.updatedAt,
      };
      const validation = validateProjectRecord(updated);
      if (!validation.ok) abort(validation);

      const nextProjects = [...projects];
      nextProjects[index] = updated;
      return nextProjects;
    });

    return getMutatedProject(result, id, 'delete-project');
  }

  return {
    create,
    delete: deleteProject,
    getAll,
    getById,
    getByOwner,
    update,
  };
}

module.exports = { createProjectRepository };
