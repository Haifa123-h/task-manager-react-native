const assert = require('node:assert/strict');
const { test } = require('node:test');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { createStorageFoundation } = require('../asyncStorageAdapter');
const { createProjectRepository } = require('../projectRepository');
const { createMemoryStorage } = require('./support/createMemoryStorage');

const TIMESTAMP = '2026-03-01T12:00:00.000Z';

function project(id, ownerId, name, overrides = {}) {
  return {
    id,
    ownerId,
    name,
    description: null,
    deletedAt: null,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  };
}

async function initializedRepository(projects = []) {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const saved = await foundation.saveCollection(
    STORAGE_KEYS.projects,
    projects,
  );
  assert.equal(saved.ok, true);
  return {
    foundation,
    repository: createProjectRepository(foundation),
    storage,
  };
}

function storedProjects(storage) {
  return JSON.parse(storage.values.get(STORAGE_KEYS.projects));
}

test('getAll returns an empty initialized project collection', async () => {
  const { repository } = await initializedRepository();

  assert.deepEqual(await repository.getAll(), {
    ok: true,
    data: [],
    error: null,
  });
});

test('a missing project collection is an integrity error, not an empty collection', async () => {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const repository = createProjectRepository(foundation);

  const readResult = await repository.getAll();
  const createResult = await repository.create(
    project('project-1', 'user-1', 'Home'),
  );

  assert.equal(readResult.ok, false);
  assert.equal(readResult.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(createResult.ok, false);
  assert.equal(createResult.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(storage.values.has(STORAGE_KEYS.projects), false);
});

test('getAll returns the complete validated project collection', async () => {
  const projects = [
    project('project-1', 'user-1', 'Home'),
    project('project-2', 'user-2', 'Work'),
  ];
  const { repository } = await initializedRepository(projects);

  const result = await repository.getAll();

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, projects);
});

test('getById returns a project and NOT_FOUND for a missing ID', async () => {
  const record = project('project-1', 'user-1', 'Home');
  const { repository } = await initializedRepository([record]);

  const found = await repository.getById('project-1');
  const missing = await repository.getById('missing');

  assert.deepEqual(found, { ok: true, data: record, error: null });
  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, 'NOT_FOUND');
});

test('getById rejects an invalid ID', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.getById(' ');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
});

test('getByOwner returns only exact-owner projects including soft-deleted ones', async () => {
  const projects = [
    project('owned-active', 'user-1', 'Home'),
    project('owned-deleted', 'user-1', 'Archive', {
      deletedAt: TIMESTAMP,
    }),
    project('other-owner', 'user-2', 'Other'),
  ];
  const { repository } = await initializedRepository(projects);

  const result = await repository.getByOwner('user-1');

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.data.map((record) => record.id),
    ['owned-active', 'owned-deleted'],
  );
});

test('getByOwner rejects an invalid owner ID', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.getByOwner(' ');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
});

test('create stores a caller-ID project and does not mutate its input', async () => {
  const { repository, storage } = await initializedRepository();
  const record = project('project-1', 'user-1', 'Home', {
    legacyProperty: { retain: true },
  });
  Object.freeze(record.legacyProperty);
  Object.freeze(record);

  const result = await repository.create(record);

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, record);
  assert.deepEqual(storedProjects(storage), [record]);
});

test('create rejects a duplicate ID and preserves the original collection', async () => {
  const original = project('project-1', 'user-1', 'Home');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.create(
    project('project-1', 'user-2', 'Other'),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedProjects(storage), [original]);
  assert.equal(storedProjects(storage).length, 1);
});

test('create rejects active duplicate names for one owner but allows another owner', async () => {
  const original = project('project-1', 'user-1', 'Home');
  const { repository } = await initializedRepository([original]);

  const conflict = await repository.create(
    project('project-2', 'user-1', 'home'),
  );
  const otherOwner = await repository.create(
    project('project-3', 'user-2', 'HOME'),
  );

  assert.equal(conflict.ok, false);
  assert.equal(conflict.error.code, 'CONFLICT');
  assert.equal(otherOwner.ok, true);
});

test('create rejects an invalid project record', async () => {
  const { repository, storage } = await initializedRepository();
  const invalid = project('project-1', '', 'Home');

  const result = await repository.create(invalid);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.deepEqual(storedProjects(storage), []);
});

test('update applies a patch and preserves immutable fields and unknown properties', async () => {
  const original = project('project-1', 'user-1', 'Home', {
    legacyProperty: { retained: true },
  });
  const { repository, storage } = await initializedRepository([original]);
  const patch = Object.freeze({
    name: 'Updated Home',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  const result = await repository.update('project-1', patch);

  assert.equal(result.ok, true);
  assert.equal(result.data.name, 'Updated Home');
  assert.equal(result.data.id, original.id);
  assert.equal(result.data.ownerId, original.ownerId);
  assert.equal(result.data.createdAt, original.createdAt);
  assert.deepEqual(storedProjects(storage)[0].legacyProperty, {
    retained: true,
  });
  assert.deepEqual(patch, {
    name: 'Updated Home',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });
});

test('update returns NOT_FOUND for an absent project', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.update('missing', {
    name: 'Home',
    updatedAt: TIMESTAMP,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
});

test('update rejects changes to ID, owner, and creation time', async () => {
  const original = project('project-1', 'user-1', 'Home');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.update('project-1', {
    id: 'project-2',
    ownerId: 'user-2',
    createdAt: '2026-03-02T12:00:00.000Z',
    updatedAt: '2026-03-02T12:00:01.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.deepEqual(storedProjects(storage), [original]);
});

test('update rejects an active project-name conflict without overwriting projects', async () => {
  const first = project('project-1', 'user-1', 'Home');
  const second = project('project-2', 'user-1', 'Work');
  const { repository, storage } = await initializedRepository([first, second]);

  const result = await repository.update('project-2', {
    name: 'home',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedProjects(storage), [first, second]);
});

test('delete soft-deletes with supplied timestamps and does not modify Tasks', async () => {
  const original = project('project-1', 'user-1', 'Home');
  const unrelated = project('project-2', 'user-2', 'Work');
  const { repository, storage } = await initializedRepository([
    original,
    unrelated,
  ]);
  const taskValue = [{ id: 'task-1', projectId: 'project-1' }];
  storage.values.set(STORAGE_KEYS.tasks, JSON.stringify(taskValue));
  const lifecycle = Object.freeze({
    deletedAt: '2026-03-02T12:00:00.000Z',
    updatedAt: '2026-03-02T12:00:01.000Z',
  });

  const result = await repository.delete('project-1', lifecycle);

  assert.equal(result.ok, true);
  assert.equal(result.data.deletedAt, lifecycle.deletedAt);
  assert.equal(result.data.updatedAt, lifecycle.updatedAt);
  assert.deepEqual(storedProjects(storage)[1], unrelated);
  assert.deepEqual(
    JSON.parse(storage.values.get(STORAGE_KEYS.tasks)),
    taskValue,
  );
});

test('update restores a project with a service-supplied timestamp', async () => {
  const deleted = project('project-1', 'user-1', 'Home', {
    deletedAt: TIMESTAMP,
  });
  const { repository } = await initializedRepository([deleted]);

  const result = await repository.update('project-1', {
    deletedAt: null,
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, true);
  assert.equal(result.data.deletedAt, null);
  assert.equal(result.data.updatedAt, '2026-03-02T12:00:00.000Z');
});

test('delete requires service-supplied canonical lifecycle timestamps', async () => {
  const original = project('project-1', 'user-1', 'Home');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.delete('project-1', {
    deletedAt: TIMESTAMP,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.deepEqual(storedProjects(storage), [original]);
});

test('delete returns NOT_FOUND for an absent project', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.delete('missing', {
    deletedAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
});

test('reads reject malformed project collection shapes and records', async () => {
  const { repository, storage } = await initializedRepository();

  storage.values.set(STORAGE_KEYS.projects, '{"not":"an array"}');
  const invalidCollection = await repository.getAll();
  storage.values.set(STORAGE_KEYS.projects, '[{}]');
  const invalidRecord = await repository.getAll();

  assert.equal(invalidCollection.ok, false);
  assert.equal(invalidCollection.error.code, 'INVALID_COLLECTION');
  assert.equal(invalidRecord.ok, false);
  assert.equal(invalidRecord.error.code, 'INVALID_RECORD');
});

test('read failures preserve the storage error code', async () => {
  const { repository, storage } = await initializedRepository();
  storage.failGet.add(STORAGE_KEYS.projects);

  const result = await repository.getAll();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_READ_FAILED');
});

test('write failures preserve the storage error code', async () => {
  const { repository, storage } = await initializedRepository();
  storage.failSetOnce.add(STORAGE_KEYS.projects);

  const result = await repository.create(
    project('project-1', 'user-1', 'Home'),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED');
  assert.deepEqual(storedProjects(storage), []);
});

test('concurrent creates preserve distinct projects and reject name collisions', async () => {
  const { repository } = await initializedRepository();

  const distinct = await Promise.all([
    repository.create(project('project-1', 'user-1', 'Home')),
    repository.create(project('project-2', 'user-2', 'Home')),
  ]);
  const duplicates = await Promise.all([
    repository.create(project('project-3', 'user-3', 'Shared')),
    repository.create(project('project-4', 'user-3', 'shared')),
  ]);
  const allProjects = await repository.getAll();

  assert.equal(distinct.every((result) => result.ok), true);
  assert.equal(duplicates.filter((result) => result.ok).length, 1);
  assert.equal(
    duplicates.filter(
      (result) => !result.ok && result.error.code === 'CONFLICT',
    ).length,
    1,
  );
  assert.equal(allProjects.data.length, 3);
});

test('concurrent updates preserve changes to different projects', async () => {
  const projects = [
    project('project-1', 'user-1', 'Home'),
    project('project-2', 'user-2', 'Work'),
  ];
  const { repository } = await initializedRepository(projects);

  const results = await Promise.all([
    repository.update('project-1', {
      description: 'First update',
      updatedAt: '2026-03-02T12:00:00.000Z',
    }),
    repository.update('project-2', {
      description: 'Second update',
      updatedAt: '2026-03-02T12:00:00.000Z',
    }),
  ]);
  const allProjects = await repository.getAll();

  assert.equal(results.every((result) => result.ok), true);
  assert.deepEqual(
    allProjects.data.map((record) => record.description),
    ['First update', 'Second update'],
  );
});
