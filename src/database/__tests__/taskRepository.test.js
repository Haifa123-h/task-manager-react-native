const assert = require('node:assert/strict');
const { test } = require('node:test');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { createStorageFoundation } = require('../asyncStorageAdapter');
const { createTaskRepository } = require('../taskRepository');
const { createMemoryStorage } = require('./support/createMemoryStorage');

const TIMESTAMP = '2026-03-01T12:00:00.000Z';
const UPDATED_AT = '2026-03-02T12:00:00.000Z';

function task(id, ownerId, overrides = {}) {
  return {
    id,
    ownerId,
    categoryId: 'category-1',
    projectId: null,
    title: `Task ${id}`,
    description: null,
    priority: 'Medium',
    deadlineAt: null,
    completion: {
      isCompleted: false,
      completedAt: null,
      history: [],
    },
    deletedAt: null,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  };
}

async function initializedRepository(tasks = []) {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const saved = await foundation.saveCollection(STORAGE_KEYS.tasks, tasks);
  assert.equal(saved.ok, true);
  return {
    foundation,
    repository: createTaskRepository(foundation),
    storage,
  };
}

function storedTasks(storage) {
  return JSON.parse(storage.values.get(STORAGE_KEYS.tasks));
}

test('getAll returns an empty initialized Task collection', async () => {
  const { repository } = await initializedRepository();

  assert.deepEqual(await repository.getAll(), {
    ok: true,
    data: [],
    error: null,
  });
});

test('getAll returns every validated Task', async () => {
  const tasks = [
    task('task-1', 'user-1'),
    task('task-2', 'user-2', { deletedAt: TIMESTAMP }),
  ];
  const { repository } = await initializedRepository(tasks);

  const result = await repository.getAll();

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, tasks);
});

test('a missing Task collection is an integrity error, not an empty collection', async () => {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const repository = createTaskRepository(foundation);

  const readResult = await repository.getAll();
  const createResult = await repository.create(task('task-1', 'user-1'));

  assert.equal(readResult.ok, false);
  assert.equal(readResult.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(createResult.ok, false);
  assert.equal(createResult.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(storage.values.has(STORAGE_KEYS.tasks), false);
});

test('getById returns a Task and NOT_FOUND for an absent ID', async () => {
  const record = task('task-1', 'user-1');
  const { repository } = await initializedRepository([record]);

  const found = await repository.getById('task-1');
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

test('getByOwner returns all lifecycle states for the exact owner', async () => {
  const tasks = [
    task('active', 'user-1'),
    task('completed', 'user-1', {
      completion: {
        isCompleted: true,
        completedAt: UPDATED_AT,
        history: [{ type: 'completed', at: UPDATED_AT }],
      },
    }),
    task('trashed', 'user-1', { deletedAt: UPDATED_AT }),
    task('other-owner', 'user-2'),
  ];
  const { repository } = await initializedRepository(tasks);

  const result = await repository.getByOwner('user-1');

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.data.map((record) => record.id),
    ['active', 'completed', 'trashed'],
  );
});

test('getByOwner rejects an invalid owner ID', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.getByOwner(' ');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
});

test('create stores a caller-ID Task without mutating input', async () => {
  const { repository, storage } = await initializedRepository();
  const record = task('task-1', 'user-1', {
    categoryId: 'unresolved-category',
    projectId: 'unresolved-project',
    futureField: { retain: true },
  });
  Object.freeze(record.futureField);
  Object.freeze(record.completion.history);
  Object.freeze(record.completion);
  Object.freeze(record);

  const result = await repository.create(record);

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, record);
  assert.deepEqual(storedTasks(storage), [record]);
});

test('create rejects duplicate IDs without changing the existing Task', async () => {
  const original = task('task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.create(
    task('task-1', 'user-2', { title: 'Different task' }),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedTasks(storage), [original]);
  assert.equal(storedTasks(storage).length, 1);
});

test('create rejects Tasks containing overdue without stripping the field', async () => {
  const { repository, storage } = await initializedRepository();

  for (const overdue of [true, false, null, 'derived']) {
    const candidate = task(`task-${String(overdue)}`, 'user-1', { overdue });
    const result = await repository.create(candidate);

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
    assert.ok(result.error.fieldErrors.overdue);
    assert.equal(Object.hasOwn(candidate, 'overdue'), true);
    assert.deepEqual(storedTasks(storage), []);
  }
});

test('create rejects invalid Task fields and does not apply repository defaults', async () => {
  const { repository, storage } = await initializedRepository();
  const missingPriority = task('task-1', 'user-1');
  delete missingPriority.priority;

  const result = await repository.create(missingPriority);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.ok(result.error.fieldErrors.priority);
  assert.deepEqual(storedTasks(storage), []);
});

test('create rejects invalid references, priority, and deadline types', async () => {
  const { repository, storage } = await initializedRepository();
  const invalidRecords = [
    task('task-1', 'user-1', { priority: 'urgent' }),
    task('task-2', 'user-1', { projectId: 7 }),
    task('task-3', 'user-1', { categoryId: '' }),
    task('task-4', 'user-1', { deadlineAt: 'tomorrow' }),
  ];

  for (const record of invalidRecords) {
    const result = await repository.create(record);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
  }
  assert.deepEqual(storedTasks(storage), []);
});

test('update applies a patch and preserves immutable and unknown fields', async () => {
  const original = task('task-1', 'user-1', {
    futureField: { retained: true },
  });
  const { repository, storage } = await initializedRepository([original]);
  const patch = Object.freeze({
    title: 'Updated title',
    categoryId: 'new-category-reference',
    projectId: 'new-project-reference',
    updatedAt: UPDATED_AT,
  });

  const result = await repository.update('task-1', patch);

  assert.equal(result.ok, true);
  assert.equal(result.data.title, 'Updated title');
  assert.equal(result.data.ownerId, original.ownerId);
  assert.equal(result.data.createdAt, original.createdAt);
  assert.equal(result.data.categoryId, 'new-category-reference');
  assert.equal(result.data.projectId, 'new-project-reference');
  assert.deepEqual(result.data.futureField, { retained: true });
  assert.deepEqual(storedTasks(storage)[0].futureField, { retained: true });
  assert.deepEqual(patch, {
    title: 'Updated title',
    categoryId: 'new-category-reference',
    projectId: 'new-project-reference',
    updatedAt: UPDATED_AT,
  });
});

test('update rejects immutable fields and missing updatedAt without writing', async () => {
  const original = task('task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);
  const patches = [
    { id: 'task-2', updatedAt: UPDATED_AT },
    { ownerId: 'user-2', updatedAt: UPDATED_AT },
    { createdAt: UPDATED_AT, updatedAt: UPDATED_AT },
    { title: 'No timestamp' },
  ];

  for (const patch of patches) {
    const result = await repository.update('task-1', patch);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
    assert.deepEqual(storedTasks(storage), [original]);
  }
});

test('update rejects a missing Task', async () => {
  const { repository, storage } = await initializedRepository();

  const result = await repository.update('missing', {
    title: 'Missing task',
    updatedAt: UPDATED_AT,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
  assert.deepEqual(storedTasks(storage), []);
});

test('update can append completion history but cannot alter or remove prior events', async () => {
  const existingEvent = { type: 'completed', at: TIMESTAMP };
  const original = task('task-1', 'user-1', {
    completion: {
      isCompleted: true,
      completedAt: TIMESTAMP,
      history: [existingEvent],
    },
  });
  const { repository, storage } = await initializedRepository([original]);
  const appended = await repository.update('task-1', {
    completion: {
      isCompleted: false,
      completedAt: null,
      history: [existingEvent, { type: 'reopened', at: UPDATED_AT }],
    },
    updatedAt: UPDATED_AT,
  });
  assert.equal(appended.ok, true);

  const changedHistory = await repository.update('task-1', {
    completion: {
      isCompleted: false,
      completedAt: null,
      history: [{ type: 'reopened', at: UPDATED_AT }],
    },
    updatedAt: '2026-03-03T12:00:00.000Z',
  });

  assert.equal(changedHistory.ok, false);
  assert.equal(changedHistory.error.code, 'INVALID_RECORD');
  assert.ok(changedHistory.error.fieldErrors['completion.history']);
  assert.equal(storedTasks(storage)[0].completion.history.length, 2);
});

test('update rejects an overdue patch and leaves the Task unchanged', async () => {
  const original = task('task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.update('task-1', {
    overdue: false,
    updatedAt: UPDATED_AT,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.ok(result.error.fieldErrors.overdue);
  assert.deepEqual(storedTasks(storage), [original]);
});

test('delete soft-deletes with service timestamps and preserves history and reminders', async () => {
  const original = task('task-1', 'user-1', {
    completion: {
      isCompleted: true,
      completedAt: TIMESTAMP,
      history: [{ type: 'completed', at: TIMESTAMP }],
    },
  });
  const unrelated = task('task-2', 'user-2');
  const { repository, storage } = await initializedRepository([
    original,
    unrelated,
  ]);
  const reminders = [{ id: 'reminder-1', taskId: 'task-1' }];
  storage.values.set(STORAGE_KEYS.reminders, JSON.stringify(reminders));
  const lifecycle = Object.freeze({
    deletedAt: UPDATED_AT,
    updatedAt: '2026-03-02T12:00:01.000Z',
  });

  const result = await repository.delete('task-1', lifecycle);

  assert.equal(result.ok, true);
  assert.equal(result.data.deletedAt, lifecycle.deletedAt);
  assert.equal(result.data.updatedAt, lifecycle.updatedAt);
  assert.deepEqual(result.data.completion, original.completion);
  assert.deepEqual(storedTasks(storage)[1], unrelated);
  assert.deepEqual(
    JSON.parse(storage.values.get(STORAGE_KEYS.reminders)),
    reminders,
  );
  assert.deepEqual(lifecycle, {
    deletedAt: UPDATED_AT,
    updatedAt: '2026-03-02T12:00:01.000Z',
  });
});

test('update restores a Task using service-supplied lifecycle values', async () => {
  const deleted = task('task-1', 'user-1', { deletedAt: TIMESTAMP });
  const { repository } = await initializedRepository([deleted]);

  const result = await repository.update('task-1', {
    deletedAt: null,
    updatedAt: UPDATED_AT,
  });

  assert.equal(result.ok, true);
  assert.equal(result.data.deletedAt, null);
  assert.equal(result.data.updatedAt, UPDATED_AT);
});

test('delete requires service-supplied canonical lifecycle timestamps', async () => {
  const original = task('task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.delete('task-1', {
    deletedAt: 'not-a-timestamp',
    updatedAt: UPDATED_AT,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.deepEqual(storedTasks(storage), [original]);
});

test('delete returns NOT_FOUND for an absent Task', async () => {
  const { repository, storage } = await initializedRepository();

  const result = await repository.delete('missing', {
    deletedAt: UPDATED_AT,
    updatedAt: UPDATED_AT,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
  assert.deepEqual(storedTasks(storage), []);
});

test('reads reject malformed collections, invalid records, and overdue data', async () => {
  const { repository, storage } = await initializedRepository();

  storage.values.set(STORAGE_KEYS.tasks, '{"not":"an array"}');
  const invalidCollection = await repository.getAll();
  storage.values.set(STORAGE_KEYS.tasks, '[{}]');
  const invalidRecord = await repository.getAll();
  storage.values.set(
    STORAGE_KEYS.tasks,
    JSON.stringify([task('task-1', 'user-1', { overdue: true })]),
  );
  const storedOverdue = await repository.getAll();

  assert.equal(invalidCollection.ok, false);
  assert.equal(invalidCollection.error.code, 'INVALID_COLLECTION');
  assert.equal(invalidRecord.ok, false);
  assert.equal(invalidRecord.error.code, 'INVALID_RECORD');
  assert.equal(storedOverdue.ok, false);
  assert.equal(storedOverdue.error.code, 'INVALID_RECORD');
  assert.ok(storedOverdue.error.fieldErrors['[0].overdue']);
});

test('read failures preserve the storage error code', async () => {
  const { repository, storage } = await initializedRepository();
  storage.failGet.add(STORAGE_KEYS.tasks);

  const result = await repository.getAll();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_READ_FAILED');
});

test('write failures preserve the error and the stored Task collection', async () => {
  const original = task('task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);
  storage.failSetOnce.add(STORAGE_KEYS.tasks);

  const result = await repository.create(task('task-2', 'user-2'));

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED');
  assert.deepEqual(storedTasks(storage), [original]);
});

test('concurrent creates preserve distinct Tasks and reject duplicate IDs', async () => {
  const { repository } = await initializedRepository();

  const distinct = await Promise.all([
    repository.create(task('task-1', 'user-1')),
    repository.create(task('task-2', 'user-2')),
  ]);
  const duplicates = await Promise.all([
    repository.create(task('task-3', 'user-1', { title: 'First' })),
    repository.create(task('task-3', 'user-2', { title: 'Second' })),
  ]);
  const allTasks = await repository.getAll();

  assert.equal(distinct.every((result) => result.ok), true);
  assert.equal(duplicates.filter((result) => result.ok).length, 1);
  assert.equal(
    duplicates.filter(
      (result) => !result.ok && result.error.code === 'CONFLICT',
    ).length,
    1,
  );
  assert.equal(allTasks.data.length, 3);
});

test('concurrent updates preserve changes to different Tasks', async () => {
  const tasks = [
    task('task-1', 'user-1'),
    task('task-2', 'user-2'),
  ];
  const { repository } = await initializedRepository(tasks);

  const results = await Promise.all([
    repository.update('task-1', {
      title: 'First update',
      updatedAt: UPDATED_AT,
    }),
    repository.update('task-2', {
      title: 'Second update',
      updatedAt: UPDATED_AT,
    }),
  ]);
  const allTasks = await repository.getAll();

  assert.equal(results.every((result) => result.ok), true);
  assert.deepEqual(
    allTasks.data.map((record) => record.title),
    ['First update', 'Second update'],
  );
});
