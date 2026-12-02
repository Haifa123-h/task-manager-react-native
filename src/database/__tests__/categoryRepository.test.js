const assert = require('node:assert/strict');
const { test } = require('node:test');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { createStorageFoundation } = require('../asyncStorageAdapter');
const { createCategoryRepository } = require('../categoryRepository');
const { createMemoryStorage } = require('./support/createMemoryStorage');

const TIMESTAMP = '2026-03-01T12:00:00.000Z';

function personalCategory(id, ownerId, name, overrides = {}) {
  return {
    id,
    type: 'personal',
    ownerId,
    name,
    description: null,
    deletedAt: null,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  };
}

function systemCategory(id, name, overrides = {}) {
  return personalCategory(id, null, name, {
    ...overrides,
    type: 'system',
    ownerId: null,
  });
}

async function initializedRepository(categories = []) {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const saved = await foundation.saveCollection(
    STORAGE_KEYS.categories,
    categories,
  );
  assert.equal(saved.ok, true);
  return {
    foundation,
    repository: createCategoryRepository(foundation),
    storage,
  };
}

function storedCategories(storage) {
  return JSON.parse(storage.values.get(STORAGE_KEYS.categories));
}

test('getAll returns an empty initialized category collection', async () => {
  const { repository } = await initializedRepository();

  assert.deepEqual(await repository.getAll(), {
    ok: true,
    data: [],
    error: null,
  });
});

test('a missing category collection is an integrity error, not an empty collection', async () => {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const repository = createCategoryRepository(foundation);

  const readResult = await repository.getAll();
  const createResult = await repository.create(
    personalCategory('category-1', 'user-1', 'Work'),
  );

  assert.equal(readResult.ok, false);
  assert.equal(readResult.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(createResult.ok, false);
  assert.equal(createResult.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(storage.values.has(STORAGE_KEYS.categories), false);
});

test('getAll returns every validated system and personal category', async () => {
  const categories = [
    systemCategory('system-work', 'Work'),
    personalCategory('personal-work', 'user-1', 'Work'),
  ];
  const { repository } = await initializedRepository(categories);

  const result = await repository.getAll();

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, categories);
});

test('getById returns a category and NOT_FOUND for a missing ID', async () => {
  const category = personalCategory('category-1', 'user-1', 'Work');
  const { repository } = await initializedRepository([category]);

  const found = await repository.getById('category-1');
  const missing = await repository.getById('missing');

  assert.deepEqual(found, { ok: true, data: category, error: null });
  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, 'NOT_FOUND');
});

test('getById rejects an invalid ID', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.getById(' ');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
});

test('getByOwner includes system and exact-owner personal categories', async () => {
  const categories = [
    systemCategory('system-work', 'Work'),
    personalCategory('owned', 'user-1', 'Personal'),
    personalCategory('archived', 'user-1', 'Archived', {
      deletedAt: TIMESTAMP,
    }),
    personalCategory('other-owner', 'user-2', 'Other'),
  ];
  const { repository } = await initializedRepository(categories);

  const result = await repository.getByOwner('user-1');

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.data.map((category) => category.id),
    ['system-work', 'owned', 'archived'],
  );
});

test('getByOwner validates the owner ID', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.getByOwner(' ');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
});

test('create stores a caller-ID personal category without mutating input', async () => {
  const { repository, storage } = await initializedRepository();
  const category = personalCategory('category-1', 'user-1', 'Work', {
    legacyProperty: { retain: true },
  });
  Object.freeze(category.legacyProperty);
  Object.freeze(category);

  const result = await repository.create(category);

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, category);
  assert.deepEqual(storedCategories(storage), [category]);
});

test('create rejects duplicate IDs and active names in the same owner scope', async () => {
  const existing = personalCategory('category-1', 'user-1', 'Work');
  const { repository } = await initializedRepository([existing]);

  const duplicateId = await repository.create(
    personalCategory('category-1', 'user-2', 'Other'),
  );
  const duplicateName = await repository.create(
    personalCategory('category-2', 'user-1', 'work'),
  );

  assert.equal(duplicateId.ok, false);
  assert.equal(duplicateId.error.code, 'CONFLICT');
  assert.equal(duplicateName.ok, false);
  assert.equal(duplicateName.error.code, 'CONFLICT');
});

test('create duplicate ID leaves the original category and collection unchanged', async () => {
  const original = personalCategory('category-1', 'user-1', 'Work');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.create(
    personalCategory('category-1', 'user-2', 'Other'),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedCategories(storage), [original]);
  assert.equal(storedCategories(storage).length, 1);
});

test('category names may repeat for different owners or system/personal scopes', async () => {
  const { repository } = await initializedRepository([
    systemCategory('system-work', 'Work'),
    personalCategory('personal-user-1', 'user-1', 'Work'),
  ]);

  const otherOwner = await repository.create(
    personalCategory('personal-user-2', 'user-2', 'work'),
  );

  assert.equal(otherOwner.ok, true);
});

test('create rejects system categories and does not seed them', async () => {
  const { repository, storage } = await initializedRepository();

  const result = await repository.create(
    systemCategory('system-work', 'Work'),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedCategories(storage), []);
});

test('create rejects a category without a caller-supplied ID', async () => {
  const { repository } = await initializedRepository();
  const category = personalCategory('category-1', 'user-1', 'Work');
  delete category.id;

  const result = await repository.create(category);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
});

test('update persists personal changes and preserves unknown fields', async () => {
  const category = personalCategory('category-1', 'user-1', 'Work', {
    legacyProperty: { retained: true },
  });
  const { repository, storage } = await initializedRepository([category]);
  const patch = Object.freeze({
    name: 'Personal Work',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  const result = await repository.update('category-1', patch);

  assert.equal(result.ok, true);
  assert.equal(result.data.name, 'Personal Work');
  assert.equal(result.data.ownerId, 'user-1');
  assert.equal(result.data.createdAt, category.createdAt);
  assert.deepEqual(storedCategories(storage)[0].legacyProperty, {
    retained: true,
  });
  assert.deepEqual(patch, {
    name: 'Personal Work',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });
});

test('update returns NOT_FOUND for an absent category', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.update('missing', {
    name: 'Work',
    updatedAt: TIMESTAMP,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
});

test('system categories cannot be updated', async () => {
  const system = systemCategory('system-work', 'Work');
  const { repository, storage } = await initializedRepository([system]);

  const result = await repository.update('system-work', {
    name: 'Changed',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedCategories(storage), [system]);
});

test('update rejects changes to ID, creation time, type, and owner', async () => {
  const category = personalCategory('category-1', 'user-1', 'Work');
  const { repository, storage } = await initializedRepository([category]);

  const result = await repository.update('category-1', {
    id: 'category-2',
    createdAt: '2026-03-02T12:00:00.000Z',
    type: 'system',
    ownerId: null,
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.deepEqual(storedCategories(storage), [category]);
});

test('update rejects active name conflicts without overwriting records', async () => {
  const first = personalCategory('category-1', 'user-1', 'Work');
  const second = personalCategory('category-2', 'user-1', 'Home');
  const { repository, storage } = await initializedRepository([first, second]);

  const result = await repository.update('category-2', {
    name: 'work',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedCategories(storage), [first, second]);
});

test('delete soft-deletes a personal category using service-supplied timestamps', async () => {
  const category = personalCategory('category-1', 'user-1', 'Work', {
    legacyProperty: 'preserve',
  });
  const unrelated = personalCategory('category-2', 'user-2', 'Home');
  const { repository, storage } = await initializedRepository([
    category,
    unrelated,
  ]);
  const lifecycle = Object.freeze({
    deletedAt: '2026-03-02T12:00:00.000Z',
    updatedAt: '2026-03-02T12:00:01.000Z',
  });

  const result = await repository.delete('category-1', lifecycle);

  assert.equal(result.ok, true);
  assert.equal(result.data.deletedAt, lifecycle.deletedAt);
  assert.equal(result.data.updatedAt, lifecycle.updatedAt);
  assert.equal(result.data.legacyProperty, 'preserve');
  assert.deepEqual(storedCategories(storage)[1], unrelated);
  assert.deepEqual(lifecycle, {
    deletedAt: '2026-03-02T12:00:00.000Z',
    updatedAt: '2026-03-02T12:00:01.000Z',
  });
});

test('update restores a personal category with a service-supplied timestamp', async () => {
  const deleted = personalCategory('category-1', 'user-1', 'Work', {
    deletedAt: TIMESTAMP,
  });
  const { repository } = await initializedRepository([deleted]);

  const result = await repository.update('category-1', {
    deletedAt: null,
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, true);
  assert.equal(result.data.deletedAt, null);
  assert.equal(result.data.updatedAt, '2026-03-02T12:00:00.000Z');
});

test('restore is rejected when the active name is already in use', async () => {
  const deleted = personalCategory('category-1', 'user-1', 'Work', {
    deletedAt: TIMESTAMP,
  });
  const active = personalCategory('category-2', 'user-1', 'work');
  const { repository, storage } = await initializedRepository([
    deleted,
    active,
  ]);

  const result = await repository.update('category-1', {
    deletedAt: null,
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedCategories(storage), [deleted, active]);
});

test('system categories cannot be deleted', async () => {
  const system = systemCategory('system-work', 'Work');
  const { repository, storage } = await initializedRepository([system]);

  const result = await repository.delete('system-work', {
    deletedAt: '2026-03-02T12:00:00.000Z',
    updatedAt: '2026-03-02T12:00:01.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedCategories(storage), [system]);
});

test('delete requires both service-supplied canonical lifecycle timestamps', async () => {
  const { repository, storage } = await initializedRepository([
    personalCategory('category-1', 'user-1', 'Work'),
  ]);

  const result = await repository.delete('category-1', {
    deletedAt: TIMESTAMP,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.deepEqual(
    storedCategories(storage),
    [personalCategory('category-1', 'user-1', 'Work')],
  );
});

test('reads reject malformed category collections and records', async () => {
  const { repository, storage } = await initializedRepository();

  storage.values.set(STORAGE_KEYS.categories, '{"not":"an array"}');
  const invalidCollection = await repository.getAll();
  storage.values.set(STORAGE_KEYS.categories, '[{}]');
  const invalidRecord = await repository.getAll();

  assert.equal(invalidCollection.ok, false);
  assert.equal(invalidCollection.error.code, 'INVALID_COLLECTION');
  assert.equal(invalidRecord.ok, false);
  assert.equal(invalidRecord.error.code, 'INVALID_RECORD');
});

test('read failures preserve the storage error code', async () => {
  const { repository, storage } = await initializedRepository();
  storage.failGet.add(STORAGE_KEYS.categories);

  const result = await repository.getAll();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_READ_FAILED');
});

test('write failures preserve the storage error code', async () => {
  const { repository, storage } = await initializedRepository();
  storage.failSetOnce.add(STORAGE_KEYS.categories);

  const result = await repository.create(
    personalCategory('category-1', 'user-1', 'Work'),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED');
  assert.deepEqual(storedCategories(storage), []);
});

test('concurrent creates preserve distinct categories and reject name collisions', async () => {
  const { repository } = await initializedRepository();

  const distinct = await Promise.all([
    repository.create(personalCategory('category-1', 'user-1', 'Work')),
    repository.create(personalCategory('category-2', 'user-2', 'Work')),
  ]);
  const duplicates = await Promise.all([
    repository.create(personalCategory('category-3', 'user-3', 'Shared')),
    repository.create(personalCategory('category-4', 'user-3', 'shared')),
  ]);
  const allCategories = await repository.getAll();

  assert.equal(distinct.every((result) => result.ok), true);
  assert.equal(duplicates.filter((result) => result.ok).length, 1);
  assert.equal(
    duplicates.filter(
      (result) => !result.ok && result.error.code === 'CONFLICT',
    ).length,
    1,
  );
  assert.equal(allCategories.data.length, 3);
});

test('concurrent updates preserve changes to different categories', async () => {
  const categories = [
    personalCategory('category-1', 'user-1', 'Work'),
    personalCategory('category-2', 'user-2', 'Home'),
  ];
  const { repository } = await initializedRepository(categories);

  const results = await Promise.all([
    repository.update('category-1', {
      description: 'First update',
      updatedAt: '2026-03-02T12:00:00.000Z',
    }),
    repository.update('category-2', {
      description: 'Second update',
      updatedAt: '2026-03-02T12:00:00.000Z',
    }),
  ]);
  const allCategories = await repository.getAll();

  assert.equal(results.every((result) => result.ok), true);
  assert.deepEqual(
    allCategories.data.map((category) => category.description),
    ['First update', 'Second update'],
  );
});
