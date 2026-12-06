const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createActivityService } = require('../activityService');
const { createActivityRepository } = require('../../database/activityRepository');

function createMemoryStorage() {
  const store = new Map();
  return {
    async readCollection(key) {
      if (store.has(key)) {
        return { ok: true, data: { found: true, value: store.get(key) } };
      }
      return { ok: true, data: { found: false, value: null } };
    },
    async mutateCollection(key, mutation) {
      const found = store.has(key);
      const current = found ? store.get(key) : [];
      const next = mutation(current, { found });
      store.set(key, next);
      return { ok: true, data: { value: next } };
    },
  };
}

test('records and retrieves real activity records successfully', async () => {
  const storage = createMemoryStorage();
  const service = createActivityService({
    storage,
    generateId: async () => 'act-1',
    now: () => new Date('2026-03-01T12:00:00.000Z'),
  });

  await service.record('USER_LOGIN', 'User logged in', 'user-1', 'Alice');

  const result = await service.getAllActivities();
  assert.equal(result.ok, true);
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].id, 'act-1');
  assert.equal(result.data[0].type, 'USER_LOGIN');
  assert.equal(result.data[0].description, 'User logged in');
  assert.equal(result.data[0].actorName, 'Alice');
});

test('returns successful empty result when no activities exist', async () => {
  const storage = createMemoryStorage();
  const service = createActivityService({ storage });

  const result = await service.getAllActivities();
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, []);
});

test('distinguishes storage failure without silent conversion', async () => {
  const failingStorage = {
    async readCollection() {
      return { ok: false, error: { code: 'STORAGE_FAILURE', message: 'Read error' } };
    },
    async mutateCollection() {
      return { ok: false, error: { code: 'STORAGE_FAILURE', message: 'Write error' } };
    },
  };
  const repository = createActivityRepository(failingStorage);
  const result = await repository.getAll();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_FAILURE');
});
