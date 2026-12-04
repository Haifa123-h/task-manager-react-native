const assert = require('node:assert/strict');
const { test } = require('node:test');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { createStorageFoundation } = require('../asyncStorageAdapter');
const { createReminderRepository } = require('../reminderRepository');
const { createMemoryStorage } = require('./support/createMemoryStorage');

const TIMESTAMP = '2026-03-01T12:00:00.000Z';
const FUTURE_TIMESTAMP = '2027-03-01T12:00:00.000Z';
const UPDATED_AT = '2026-03-02T12:00:00.000Z';

function reminder(id, taskId, ownerId, overrides = {}) {
  return {
    id,
    taskId,
    ownerId,
    scheduledAt: FUTURE_TIMESTAMP,
    channel: 'inApp',
    status: 'active',
    deliveryState: 'notApplicable',
    notificationRef: null,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  };
}

async function initializedRepository(reminders = []) {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const saved = await foundation.saveCollection(
    STORAGE_KEYS.reminders,
    reminders,
  );
  assert.equal(saved.ok, true);
  return {
    foundation,
    repository: createReminderRepository(foundation),
    storage,
  };
}

function storedReminders(storage) {
  return JSON.parse(storage.values.get(STORAGE_KEYS.reminders));
}

test('getAll returns an empty initialized Reminder collection', async () => {
  const { repository } = await initializedRepository();

  assert.deepEqual(await repository.getAll(), {
    ok: true,
    data: [],
    error: null,
  });
});

test('getAll returns the complete validated Reminder collection', async () => {
  const reminders = [
    reminder('reminder-1', 'task-1', 'user-1'),
    reminder('reminder-2', 'task-2', 'user-2', {
      status: 'delivered',
      deliveryState: 'delivered',
      notificationRef: 'notification-2',
    }),
  ];
  const { repository } = await initializedRepository(reminders);

  const result = await repository.getAll();

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, reminders);
});

test('a missing Reminder collection is an integrity error, not an empty collection', async () => {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const repository = createReminderRepository(foundation);

  const readResult = await repository.getAll();
  const createResult = await repository.create(
    reminder('reminder-1', 'task-1', 'user-1'),
  );

  assert.equal(readResult.ok, false);
  assert.equal(readResult.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(createResult.ok, false);
  assert.equal(createResult.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(storage.values.has(STORAGE_KEYS.reminders), false);
});

test('getById returns a Reminder and NOT_FOUND for an absent ID', async () => {
  const record = reminder('reminder-1', 'task-1', 'user-1');
  const { repository } = await initializedRepository([record]);

  const found = await repository.getById('reminder-1');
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

test('getByTaskId returns every state for the exact task without reading Tasks', async () => {
  const reminders = [
    reminder('active', 'task-1', 'user-1'),
    reminder('cancelled', 'task-1', 'user-2', {
      status: 'cancelled',
      deliveryState: 'failed',
      notificationRef: 'notification-2',
    }),
    reminder('other-task', 'task-2', 'user-1'),
  ];
  const { repository, storage } = await initializedRepository(reminders);
  const taskData = '{"not":"a Task collection"}';
  storage.values.set(STORAGE_KEYS.tasks, taskData);

  const result = await repository.getByTaskId('task-1');

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.data.map((record) => record.id),
    ['active', 'cancelled'],
  );
  assert.equal(storage.values.get(STORAGE_KEYS.tasks), taskData);
});

test('getByTaskId rejects an invalid task ID', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.getByTaskId(' ');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
});

test('create stores a caller-ID Reminder without mutating input or checking references', async () => {
  const { repository, storage } = await initializedRepository();
  const record = reminder('reminder-1', 'missing-task', 'user-1', {
    futureField: { retain: true },
  });
  Object.freeze(record.futureField);
  Object.freeze(record);
  const taskData = '{"not":"a Task collection"}';
  storage.values.set(STORAGE_KEYS.tasks, taskData);

  const result = await repository.create(record);

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, record);
  assert.deepEqual(storedReminders(storage), [record]);
  assert.equal(storage.values.get(STORAGE_KEYS.tasks), taskData);
});

test('create rejects duplicate IDs without changing the existing Reminder', async () => {
  const original = reminder('reminder-1', 'task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.create(
    reminder('reminder-1', 'task-2', 'user-2'),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedReminders(storage), [original]);
});

test('create rejects invalid scheduling, channel, status, and reference fields', async () => {
  const { repository, storage } = await initializedRepository();
  const invalidRecords = [
    reminder('invalid-time', 'task-1', 'user-1', {
      scheduledAt: 'tomorrow',
    }),
    reminder('invalid-channel', 'task-1', 'user-1', { channel: 'push' }),
    reminder('invalid-status', 'task-1', 'user-1', { status: 'pending' }),
    reminder('invalid-delivery', 'task-1', 'user-1', {
      deliveryState: 'unknown',
    }),
    reminder('invalid-notification-ref', 'task-1', 'user-1', {
      notificationRef: '',
    }),
    reminder('invalid-task-id', '', 'user-1'),
    reminder('invalid-owner-id', 'task-1', ''),
  ];

  for (const record of invalidRecords) {
    const result = await repository.create(record);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
  }
  assert.deepEqual(storedReminders(storage), []);
});

test('update persists service-supplied scheduling state and preserves unknown fields', async () => {
  const original = reminder('reminder-1', 'task-1', 'user-1', {
    legacyProperty: { retained: true },
  });
  const { repository, storage } = await initializedRepository([original]);
  const patch = Object.freeze({
    scheduledAt: '2027-04-01T12:00:00.000Z',
    channel: 'localNotification',
    deliveryState: 'scheduled',
    notificationRef: 'notification-1',
    updatedAt: UPDATED_AT,
  });

  const result = await repository.update('reminder-1', patch);

  assert.equal(result.ok, true);
  assert.equal(result.data.scheduledAt, patch.scheduledAt);
  assert.equal(result.data.channel, 'localNotification');
  assert.equal(result.data.deliveryState, 'scheduled');
  assert.equal(result.data.notificationRef, 'notification-1');
  assert.equal(result.data.taskId, original.taskId);
  assert.equal(result.data.ownerId, original.ownerId);
  assert.deepEqual(result.data.legacyProperty, { retained: true });
  assert.deepEqual(storedReminders(storage)[0].legacyProperty, {
    retained: true,
  });
  assert.deepEqual(patch, {
    scheduledAt: '2027-04-01T12:00:00.000Z',
    channel: 'localNotification',
    deliveryState: 'scheduled',
    notificationRef: 'notification-1',
    updatedAt: UPDATED_AT,
  });
});

test('update rejects changes to identity, task, owner, creation time, or missing updatedAt', async () => {
  const original = reminder('reminder-1', 'task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);
  const patches = [
    { id: 'reminder-2', updatedAt: UPDATED_AT },
    { taskId: 'task-2', updatedAt: UPDATED_AT },
    { ownerId: 'user-2', updatedAt: UPDATED_AT },
    { createdAt: UPDATED_AT, updatedAt: UPDATED_AT },
    { channel: 'localNotification' },
  ];

  for (const patch of patches) {
    const result = await repository.update('reminder-1', patch);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
    assert.deepEqual(storedReminders(storage), [original]);
  }
});

test('update rejects an absent Reminder and leaves the collection unchanged', async () => {
  const { repository, storage } = await initializedRepository();

  const result = await repository.update('missing', {
    channel: 'localNotification',
    updatedAt: UPDATED_AT,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
  assert.deepEqual(storedReminders(storage), []);
});

test('update rejects invalid fields and preserves the original Reminder', async () => {
  const original = reminder('reminder-1', 'task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);

  const result = await repository.update('reminder-1', {
    scheduledAt: 'not-a-timestamp',
    updatedAt: UPDATED_AT,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.deepEqual(storedReminders(storage), [original]);
});

test('delete logically cancels a Reminder using the supplied outcome', async () => {
  const original = reminder('reminder-1', 'task-1', 'user-1', {
    channel: 'localNotification',
    deliveryState: 'scheduled',
    notificationRef: 'notification-1',
  });
  const unrelated = reminder('reminder-2', 'task-2', 'user-2');
  const { repository, storage } = await initializedRepository([
    original,
    unrelated,
  ]);
  const taskData = '[{"id":"task-1"}]';
  storage.values.set(STORAGE_KEYS.tasks, taskData);
  const cancellation = Object.freeze({
    status: 'cancelled',
    deliveryState: 'failed',
    notificationRef: 'notification-1',
    updatedAt: UPDATED_AT,
  });

  const result = await repository.delete('reminder-1', cancellation);

  assert.equal(result.ok, true);
  assert.equal(result.data.status, cancellation.status);
  assert.equal(result.data.deliveryState, cancellation.deliveryState);
  assert.equal(result.data.notificationRef, cancellation.notificationRef);
  assert.equal(result.data.updatedAt, cancellation.updatedAt);
  assert.deepEqual(storedReminders(storage)[1], unrelated);
  assert.equal(storedReminders(storage).length, 2);
  assert.equal(storage.values.get(STORAGE_KEYS.tasks), taskData);
  assert.deepEqual(cancellation, {
    status: 'cancelled',
    deliveryState: 'failed',
    notificationRef: 'notification-1',
    updatedAt: UPDATED_AT,
  });
});

test('delete rejects a non-cancelled or invalid cancellation result without writing', async () => {
  const original = reminder('reminder-1', 'task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);
  const cancellations = [
    {
      status: 'active',
      deliveryState: 'cancelled',
      notificationRef: null,
      updatedAt: UPDATED_AT,
    },
    {
      status: 'cancelled',
      deliveryState: 'unknown',
      notificationRef: null,
      updatedAt: UPDATED_AT,
    },
    {
      status: 'cancelled',
      deliveryState: 'failed',
      notificationRef: '',
      updatedAt: UPDATED_AT,
    },
    {
      status: 'cancelled',
      deliveryState: 'cancelled',
      notificationRef: null,
      updatedAt: 'not-a-timestamp',
    },
  ];

  for (const cancellation of cancellations) {
    const result = await repository.delete('reminder-1', cancellation);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
    assert.deepEqual(storedReminders(storage), [original]);
  }
});

test('delete returns NOT_FOUND for an absent Reminder', async () => {
  const { repository, storage } = await initializedRepository();

  const result = await repository.delete('missing', {
    status: 'cancelled',
    deliveryState: 'cancelled',
    notificationRef: null,
    updatedAt: UPDATED_AT,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
  assert.deepEqual(storedReminders(storage), []);
});

test('reads reject malformed collections and invalid stored Reminders', async () => {
  const { repository, storage } = await initializedRepository();

  storage.values.set(STORAGE_KEYS.reminders, '{"not":"an array"}');
  const invalidCollection = await repository.getAll();
  storage.values.set(STORAGE_KEYS.reminders, '[{}]');
  const invalidRecord = await repository.getAll();

  assert.equal(invalidCollection.ok, false);
  assert.equal(invalidCollection.error.code, 'INVALID_COLLECTION');
  assert.equal(invalidRecord.ok, false);
  assert.equal(invalidRecord.error.code, 'INVALID_RECORD');
});

test('read failures preserve the storage error code', async () => {
  const { repository, storage } = await initializedRepository();
  storage.failGet.add(STORAGE_KEYS.reminders);

  const result = await repository.getAll();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_READ_FAILED');
});

test('write failures preserve the error and the stored Reminder collection', async () => {
  const original = reminder('reminder-1', 'task-1', 'user-1');
  const { repository, storage } = await initializedRepository([original]);
  storage.failSetOnce.add(STORAGE_KEYS.reminders);

  const result = await repository.create(
    reminder('reminder-2', 'task-2', 'user-2'),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED');
  assert.deepEqual(storedReminders(storage), [original]);
});

test('concurrent creates preserve distinct Reminders and reject duplicate IDs', async () => {
  const { repository } = await initializedRepository();

  const distinct = await Promise.all([
    repository.create(reminder('reminder-1', 'task-1', 'user-1')),
    repository.create(reminder('reminder-2', 'task-2', 'user-2')),
  ]);
  const duplicates = await Promise.all([
    repository.create(reminder('reminder-3', 'task-1', 'user-1')),
    repository.create(reminder('reminder-3', 'task-2', 'user-2')),
  ]);
  const allReminders = await repository.getAll();

  assert.equal(distinct.every((result) => result.ok), true);
  assert.equal(duplicates.filter((result) => result.ok).length, 1);
  assert.equal(
    duplicates.filter(
      (result) => !result.ok && result.error.code === 'CONFLICT',
    ).length,
    1,
  );
  assert.equal(allReminders.data.length, 3);
});

test('concurrent updates preserve changes to different Reminders', async () => {
  const reminders = [
    reminder('reminder-1', 'task-1', 'user-1'),
    reminder('reminder-2', 'task-2', 'user-2'),
  ];
  const { repository } = await initializedRepository(reminders);

  const results = await Promise.all([
    repository.update('reminder-1', {
      channel: 'localNotification',
      updatedAt: UPDATED_AT,
    }),
    repository.update('reminder-2', {
      deliveryState: 'pending',
      updatedAt: UPDATED_AT,
    }),
  ]);
  const allReminders = await repository.getAll();

  assert.equal(results.every((result) => result.ok), true);
  assert.deepEqual(
    allReminders.data.map((record) => [
      record.channel,
      record.deliveryState,
    ]),
    [
      ['localNotification', 'notApplicable'],
      ['inApp', 'pending'],
    ],
  );
});
