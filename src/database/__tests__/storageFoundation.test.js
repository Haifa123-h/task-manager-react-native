const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  STORAGE_SCHEMA_VERSION,
  createStorageFoundation,
} = require('../asyncStorageAdapter');
const { StorageCoordinator } = require('../storageCoordinator');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { createMemoryStorage } = require('./support/createMemoryStorage');

async function initializedFoundation(storage = createMemoryStorage()) {
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  return { foundation, storage };
}

test('missing collections are distinguishable from empty collections', async () => {
  const { foundation } = await initializedFoundation();
  const result = await foundation.readCollection(STORAGE_KEYS.users);

  assert.deepEqual(result, {
    ok: true,
    data: { found: false, value: null },
    error: null,
  });
});

test('reads a valid JSON collection', async () => {
  const { foundation, storage } = await initializedFoundation();
  storage.values.set(STORAGE_KEYS.users, '[{"id":"u-1"}]');

  const result = await foundation.readCollection(STORAGE_KEYS.users);

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, {
    found: true,
    value: [{ id: 'u-1' }],
  });
});

test('saves and reads a collection', async () => {
  const { foundation } = await initializedFoundation();
  const saved = await foundation.saveCollection(STORAGE_KEYS.tasks, []);
  const read = await foundation.readCollection(STORAGE_KEYS.tasks);

  assert.equal(saved.ok, true);
  assert.deepEqual(read.data, { found: true, value: [] });
});

test('returns INVALID_JSON for malformed stored JSON', async () => {
  const { foundation, storage } = await initializedFoundation();
  storage.values.set(STORAGE_KEYS.users, '{');

  const result = await foundation.readCollection(STORAGE_KEYS.users);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_JSON');
  assert.equal(result.error.key, STORAGE_KEYS.users);
});

test('rejects an object when a collection array is expected', async () => {
  const { foundation, storage } = await initializedFoundation();
  storage.values.set(STORAGE_KEYS.users, '{"id":"u-1"}');

  const result = await foundation.readCollection(STORAGE_KEYS.users);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_COLLECTION');
});

test('surfaces storage read failures', async () => {
  const { foundation, storage } = await initializedFoundation();
  storage.failGet.add(STORAGE_KEYS.users);

  const result = await foundation.readCollection(STORAGE_KEYS.users);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_READ_FAILED');
});

test('surfaces storage write failures', async () => {
  const { foundation, storage } = await initializedFoundation();
  storage.failSetOnce.add(STORAGE_KEYS.users);

  const result = await foundation.saveCollection(STORAGE_KEYS.users, []);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED');
  const retry = await foundation.saveCollection(STORAGE_KEYS.users, []);
  assert.equal(retry.ok, true);
});

test('rejects values that JSON serialization would silently omit', async () => {
  const { foundation } = await initializedFoundation();

  const result = await foundation.saveCollection(STORAGE_KEYS.users, [undefined]);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'SERIALIZATION_FAILED');
});

test('validates documented session and bootstrap singleton shapes', async () => {
  const { foundation, storage } = await initializedFoundation();

  const invalidSession = await foundation.writeValue(STORAGE_KEYS.session, {
    userId: 'u-1',
    authVersion: 0,
    issuedAt: '2026-01-01T00:00:00.000Z',
  });
  const invalidBootstrap = await foundation.writeValue(
    STORAGE_KEYS.bootstrap,
    { state: 'finished' },
  );
  const validSignedOutSession = await foundation.writeValue(
    STORAGE_KEYS.session,
    null,
  );
  const validSession = await foundation.writeValue(STORAGE_KEYS.session, {
    userId: 'u-1',
    authVersion: 1,
    issuedAt: '2026-01-01T00:00:00.000Z',
  });
  const validBootstrap = await foundation.writeValue(
    STORAGE_KEYS.bootstrap,
    {
      state: 'complete',
      operationId: 'bootstrap-1',
      initialAdministratorId: 'u-1',
      completedAt: '2026-01-01T00:00:00.000Z',
    },
  );

  assert.equal(invalidSession.ok, false);
  assert.equal(invalidSession.error.code, 'INVALID_VALUE');
  assert.equal(invalidBootstrap.ok, false);
  assert.equal(invalidBootstrap.error.code, 'INVALID_VALUE');
  assert.equal(validSignedOutSession.ok, true);
  assert.equal(validSession.ok, true);
  assert.equal(validBootstrap.ok, true);
  assert.deepEqual(
    JSON.parse(storage.values.get(STORAGE_KEYS.session)),
    {
      userId: 'u-1',
      authVersion: 1,
      issuedAt: '2026-01-01T00:00:00.000Z',
    },
  );
  assert.equal(
    JSON.parse(storage.values.get(STORAGE_KEYS.bootstrap)).state,
    'complete',
  );
});

test('initializes schema metadata on a new installation', async () => {
  const { foundation, storage } = await initializedFoundation();
  const metadata = JSON.parse(storage.values.get(STORAGE_KEYS.metadata));

  assert.equal(metadata.schemaVersion, STORAGE_SCHEMA_VERSION);
  assert.equal(metadata.migrationStatus, 'complete');
  assert.equal(typeof metadata.createdAt, 'string');
  assert.equal(metadata.createdAt, metadata.updatedAt);
});

test('accepts existing supported metadata without replacing it', async () => {
  const metadata = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    migrationStatus: 'complete',
  };
  const storage = createMemoryStorage({
    [STORAGE_KEYS.metadata]: JSON.stringify(metadata),
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, metadata);
  assert.equal(storage.values.get(STORAGE_KEYS.metadata), JSON.stringify(metadata));
});

test('rejects a schema-version mismatch without overwriting metadata', async () => {
  const metadata = {
    schemaVersion: STORAGE_SCHEMA_VERSION + 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    migrationStatus: 'complete',
  };
  const rawMetadata = JSON.stringify(metadata);
  const storage = createMemoryStorage({
    [STORAGE_KEYS.metadata]: rawMetadata,
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'UNSUPPORTED_VERSION');
  assert.equal(storage.values.get(STORAGE_KEYS.metadata), rawMetadata);
});

test('rejects corrupt collection envelopes during initialization', async () => {
  const metadata = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    migrationStatus: 'complete',
  };
  const storage = createMemoryStorage({
    [STORAGE_KEYS.metadata]: JSON.stringify(metadata),
    [STORAGE_KEYS.users]: '{"id":"u-1"}',
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_COLLECTION');
  assert.equal(storage.values.get(STORAGE_KEYS.users), '{"id":"u-1"}');
});

test('serializes same-key writes and excludes readers during journaled writes', async () => {
  const { foundation, storage } = await initializedFoundation();
  let activeUserWrites = 0;
  let maximumUserWrites = 0;
  let enterBlockedWrite;
  let releaseBlockedWrite;
  const blockedWriteStarted = new Promise((resolve) => {
    enterBlockedWrite = resolve;
  });
  const blockedWrite = new Promise((resolve) => {
    releaseBlockedWrite = resolve;
  });

  storage.setBeforeSetItem(async (key) => {
    if (key !== STORAGE_KEYS.users) return;
    activeUserWrites += 1;
    maximumUserWrites = Math.max(maximumUserWrites, activeUserWrites);
    await new Promise((resolve) => setTimeout(resolve, 5));
    activeUserWrites -= 1;
  });
  await Promise.all([
    foundation.saveCollection(STORAGE_KEYS.users, [{ id: 'first' }]),
    foundation.saveCollection(STORAGE_KEYS.users, [{ id: 'second' }]),
  ]);
  assert.equal(maximumUserWrites, 1);

  storage.setBeforeSetItem(async (key) => {
    if (key === STORAGE_KEYS.users) {
      enterBlockedWrite();
      await blockedWrite;
    }
  });
  const transaction = foundation.runJournaledOperation({
    operationId: 'test-operation',
    kind: 'test',
    keys: [STORAGE_KEYS.tasks, STORAGE_KEYS.users],
    prepare: () => ({
      [STORAGE_KEYS.tasks]: [],
      [STORAGE_KEYS.users]: [],
    }),
  });
  await blockedWriteStarted;

  let readerRan = false;
  const reader = foundation.readCollection(STORAGE_KEYS.categories).then((result) => {
    readerRan = true;
    return result;
  });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(readerRan, false);

  releaseBlockedWrite();
  assert.equal((await transaction).ok, true);
  assert.equal((await reader).ok, true);
});

test('replays an incomplete journal before allowing a collection read', async () => {
  const { foundation, storage } = await initializedFoundation();
  storage.failSetOnce.add(STORAGE_KEYS.users);

  const operation = await foundation.runJournaledOperation({
    operationId: 'recoverable-operation',
    kind: 'test',
    keys: [STORAGE_KEYS.tasks, STORAGE_KEYS.users],
    prepare: () => ({
      [STORAGE_KEYS.tasks]: [{ id: 't-1' }],
      [STORAGE_KEYS.users]: [{ id: 'u-1' }],
    }),
  });
  assert.equal(operation.ok, false);
  assert.equal(operation.error.code, 'INCOMPLETE_OPERATION');
  assert.ok(storage.values.has(STORAGE_KEYS.journal));

  const result = await foundation.readCollection(STORAGE_KEYS.tasks);

  assert.deepEqual(result.data, {
    found: true,
    value: [{ id: 't-1' }],
  });
  assert.deepEqual(
    JSON.parse(storage.values.get(STORAGE_KEYS.users)),
    [{ id: 'u-1' }],
  );
  assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
});

test('rejects object and scalar collection values before journaling', async () => {
  const { foundation, storage } = await initializedFoundation();

  for (const invalidValue of [{ id: 'u-1' }, 'not-an-array']) {
    const result = await foundation.runJournaledOperation({
      operationId: `invalid-${typeof invalidValue}`,
      kind: 'test',
      keys: [STORAGE_KEYS.tasks, STORAGE_KEYS.users],
      prepare: () => ({
        [STORAGE_KEYS.tasks]: [],
        [STORAGE_KEYS.users]: invalidValue,
      }),
    });

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_COLLECTION');
    assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
    assert.equal(storage.values.has(STORAGE_KEYS.users), false);
  }
});

test('malformed journal JSON is preserved and blocks initialization', async () => {
  const rawJournal = '{';
  const storage = createMemoryStorage({
    [STORAGE_KEYS.journal]: rawJournal,
    [STORAGE_KEYS.users]: '[]',
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(storage.values.get(STORAGE_KEYS.journal), rawJournal);
  assert.equal(storage.values.get(STORAGE_KEYS.users), '[]');
});

test('structurally invalid journal payloads are not replayed or cleared', async () => {
  const affectedKeys = [STORAGE_KEYS.tasks, STORAGE_KEYS.users].sort();
  const rawJournal = JSON.stringify({
    schemaVersion: STORAGE_SCHEMA_VERSION,
    operationId: 'invalid-payload',
    kind: 'test',
    state: 'prepared',
    affectedKeys,
    desiredValues: {
      [STORAGE_KEYS.tasks]: '[]',
      [STORAGE_KEYS.users]: '{"id":"not-an-array"}',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  const storage = createMemoryStorage({
    [STORAGE_KEYS.journal]: rawJournal,
    [STORAGE_KEYS.users]: '[{"id":"preserve"}]',
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(storage.values.get(STORAGE_KEYS.journal), rawJournal);
  assert.equal(storage.values.get(STORAGE_KEYS.users), '[{"id":"preserve"}]');
  assert.equal(storage.values.has(STORAGE_KEYS.tasks), false);
});

test('one-key journal is rejected and retained without replay', async () => {
  const rawJournal = JSON.stringify({
    schemaVersion: STORAGE_SCHEMA_VERSION,
    operationId: 'one-key-journal',
    kind: 'test',
    state: 'prepared',
    affectedKeys: [STORAGE_KEYS.tasks],
    desiredValues: {
      [STORAGE_KEYS.tasks]: '[{"id":"must-not-replay"}]',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  const originalTasks = '[{"id":"preserve"}]';
  const storage = createMemoryStorage({
    [STORAGE_KEYS.journal]: rawJournal,
    [STORAGE_KEYS.tasks]: originalTasks,
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(storage.values.get(STORAGE_KEYS.journal), rawJournal);
  assert.equal(storage.values.get(STORAGE_KEYS.tasks), originalTasks);
});

test('interrupted replay retains the journal and succeeds on retry', async () => {
  const { foundation, storage } = await initializedFoundation();
  storage.failSetOnce.add(STORAGE_KEYS.users);

  const operation = await foundation.runJournaledOperation({
    operationId: 'retryable-operation',
    kind: 'test',
    keys: [STORAGE_KEYS.tasks, STORAGE_KEYS.users],
    prepare: () => ({
      [STORAGE_KEYS.tasks]: [{ id: 't-1' }],
      [STORAGE_KEYS.users]: [{ id: 'u-1' }],
    }),
  });
  assert.equal(operation.error.code, 'INCOMPLETE_OPERATION');

  storage.failSetOnce.add(STORAGE_KEYS.tasks);
  const failedReplay = await foundation.readCollection(STORAGE_KEYS.tasks);
  assert.equal(failedReplay.ok, false);
  assert.equal(failedReplay.error.code, 'INCOMPLETE_OPERATION');
  assert.equal(storage.values.has(STORAGE_KEYS.journal), true);

  const retriedRead = await foundation.readCollection(STORAGE_KEYS.tasks);
  assert.deepEqual(retriedRead.data, {
    found: true,
    value: [{ id: 't-1' }],
  });
  assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
});

test('valid journal recovery succeeds after structural validation', async () => {
  const { foundation, storage } = await initializedFoundation();
  const affectedKeys = [STORAGE_KEYS.tasks, STORAGE_KEYS.users].sort();
  storage.values.set(
    STORAGE_KEYS.journal,
    JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      operationId: 'valid-recovery',
      kind: 'test',
      state: 'prepared',
      affectedKeys,
      desiredValues: {
        [STORAGE_KEYS.tasks]: '[{"id":"t-1"}]',
        [STORAGE_KEYS.users]: '[{"id":"u-1"}]',
      },
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
  );

  const result = await foundation.reconcileJournal();

  assert.equal(result.ok, true);
  assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
  assert.deepEqual(JSON.parse(storage.values.get(STORAGE_KEYS.tasks)), [
    { id: 't-1' },
  ]);
  assert.deepEqual(JSON.parse(storage.values.get(STORAGE_KEYS.users)), [
    { id: 'u-1' },
  ]);
});

test('journal cleanup failure remains recoverable on reconciliation retry', async () => {
  const { foundation, storage } = await initializedFoundation();
  storage.failRemoveOnce.add(STORAGE_KEYS.journal);

  const operation = await foundation.runJournaledOperation({
    operationId: 'cleanup-retry',
    kind: 'test',
    keys: [STORAGE_KEYS.tasks, STORAGE_KEYS.users],
    prepare: () => ({
      [STORAGE_KEYS.tasks]: [{ id: 't-cleanup' }],
      [STORAGE_KEYS.users]: [{ id: 'u-cleanup' }],
    }),
  });

  assert.equal(operation.ok, false);
  assert.equal(operation.error.code, 'INCOMPLETE_OPERATION');
  assert.equal(storage.values.has(STORAGE_KEYS.journal), true);

  const recovery = await foundation.reconcileJournal();

  assert.equal(recovery.ok, true);
  assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
  assert.deepEqual(JSON.parse(storage.values.get(STORAGE_KEYS.tasks)), [
    { id: 't-cleanup' },
  ]);
  assert.deepEqual(JSON.parse(storage.values.get(STORAGE_KEYS.users)), [
    { id: 'u-cleanup' },
  ]);
});

test('same-key mutations serialize their read-modify-save sequences', async () => {
  const { foundation } = await initializedFoundation();
  await foundation.saveCollection(STORAGE_KEYS.tasks, []);

  await Promise.all([
    foundation.mutateCollection(STORAGE_KEYS.tasks, async (tasks) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      tasks.push({ id: 'first' });
      return tasks;
    }),
    foundation.mutateCollection(STORAGE_KEYS.tasks, (tasks) => {
      tasks.push({ id: 'second' });
      return tasks;
    }),
  ]);

  const result = await foundation.readCollection(STORAGE_KEYS.tasks);
  assert.deepEqual(
    result.data.value.map((task) => task.id).sort(),
    ['first', 'second'],
  );
});

test('mutation callback errors do not persist or retain the key lock', async () => {
  const { foundation } = await initializedFoundation();
  await foundation.saveCollection(STORAGE_KEYS.tasks, [{ id: 'original' }]);

  const failed = await foundation.mutateCollection(
    STORAGE_KEYS.tasks,
    (tasks) => {
      tasks.push({ id: 'partial' });
      throw new Error('mutation failed');
    },
  );
  assert.equal(failed.ok, false);
  assert.equal(failed.error.code, 'INVALID_VALUE');

  const succeeding = await foundation.mutateCollection(
    STORAGE_KEYS.tasks,
    (tasks) => [...tasks, { id: 'later' }],
  );
  assert.equal(succeeding.ok, true);
  assert.deepEqual(succeeding.data.value, [
    { id: 'original' },
    { id: 'later' },
  ]);

  const invalidResult = await foundation.mutateCollection(
    STORAGE_KEYS.tasks,
    () => ({ id: 'not-an-array' }),
  );
  assert.equal(invalidResult.ok, false);
  assert.equal(invalidResult.error.code, 'INVALID_COLLECTION');
  const unchanged = await foundation.readCollection(STORAGE_KEYS.tasks);
  assert.deepEqual(unchanged.data.value, [
    { id: 'original' },
    { id: 'later' },
  ]);
});

test('concurrent cross-key preparation reads the latest locked state', async () => {
  const { foundation } = await initializedFoundation();
  await foundation.saveCollection(STORAGE_KEYS.tasks, []);
  await foundation.saveCollection(STORAGE_KEYS.users, []);

  const createOperation = (id) =>
    foundation.runJournaledOperation({
      operationId: `concurrent-${id}`,
      kind: 'test',
      keys: [STORAGE_KEYS.tasks, STORAGE_KEYS.users],
      prepare: async (current) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return {
          [STORAGE_KEYS.tasks]: [
            ...current[STORAGE_KEYS.tasks].value,
            { id: `task-${id}` },
          ],
          [STORAGE_KEYS.users]: [
            ...current[STORAGE_KEYS.users].value,
            { id: `user-${id}` },
          ],
        };
      },
    });

  const results = await Promise.all([
    createOperation('first'),
    createOperation('second'),
  ]);
  assert.equal(results.every((result) => result.ok), true);

  const tasks = await foundation.readCollection(STORAGE_KEYS.tasks);
  const users = await foundation.readCollection(STORAGE_KEYS.users);
  assert.deepEqual(
    tasks.data.value.map((task) => task.id).sort(),
    ['task-first', 'task-second'],
  );
  assert.deepEqual(
    users.data.value.map((user) => user.id).sort(),
    ['user-first', 'user-second'],
  );
});

test('initialization rechecks and reconciles a journal under its key locks', async () => {
  const metadata = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    migrationStatus: 'complete',
  };
  const storage = createMemoryStorage({
    [STORAGE_KEYS.metadata]: JSON.stringify(metadata),
    [STORAGE_KEYS.tasks]: '[]',
    [STORAGE_KEYS.users]: '[]',
  });
  let journalReads = 0;
  storage.setBeforeGetItem(async (key) => {
    if (key !== STORAGE_KEYS.journal) return;
    journalReads += 1;
    if (journalReads === 2) {
      const affectedKeys = [STORAGE_KEYS.tasks, STORAGE_KEYS.users].sort();
      storage.values.set(
        STORAGE_KEYS.journal,
        JSON.stringify({
          schemaVersion: STORAGE_SCHEMA_VERSION,
          operationId: 'startup-recheck',
          kind: 'test',
          state: 'prepared',
          affectedKeys,
          desiredValues: {
            [STORAGE_KEYS.tasks]: '[{"id":"recovered-task"}]',
            [STORAGE_KEYS.users]: '[]',
          },
          createdAt: '2026-01-01T00:00:00.000Z',
        }),
      );
    }
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, true);
  assert.equal(journalReads >= 4, true);
  assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
  assert.deepEqual(JSON.parse(storage.values.get(STORAGE_KEYS.tasks)), [
    { id: 'recovered-task' },
  ]);
});

test('concurrent initialization reconciles once and preserves existing data', async () => {
  const metadata = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    migrationStatus: 'complete',
  };
  const originalUsers = [{ id: 'existing-user' }];
  const originalTasks = [{ id: 'existing-task' }];
  const originalCategories = [{ id: 'keep-category' }];
  const storage = createMemoryStorage({
    [STORAGE_KEYS.metadata]: JSON.stringify(metadata),
    [STORAGE_KEYS.users]: JSON.stringify(originalUsers),
    [STORAGE_KEYS.tasks]: JSON.stringify(originalTasks),
    [STORAGE_KEYS.categories]: JSON.stringify(originalCategories),
  });
  const affectedKeys = [STORAGE_KEYS.tasks, STORAGE_KEYS.users].sort();
  storage.values.set(
    STORAGE_KEYS.journal,
    JSON.stringify({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      operationId: 'concurrent-startup',
      kind: 'test',
      state: 'prepared',
      affectedKeys,
      desiredValues: {
        [STORAGE_KEYS.tasks]: JSON.stringify([
          ...originalTasks,
          { id: 'recovered-task' },
        ]),
        [STORAGE_KEYS.users]: JSON.stringify([
          ...originalUsers,
          { id: 'recovered-user' },
        ]),
      },
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
  );
  const foundation = createStorageFoundation(storage);

  const results = await Promise.all([
    foundation.initializeStorage(),
    foundation.initializeStorage(),
    foundation.initializeStorage(),
  ]);

  assert.equal(results.every((result) => result.ok), true);
  assert.deepEqual(results.map((result) => result.data), [
    metadata,
    metadata,
    metadata,
  ]);
  assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
  assert.deepEqual(
    JSON.parse(storage.values.get(STORAGE_KEYS.tasks)),
    [...originalTasks, { id: 'recovered-task' }],
  );
  assert.deepEqual(
    JSON.parse(storage.values.get(STORAGE_KEYS.users)),
    [...originalUsers, { id: 'recovered-user' }],
  );
  assert.deepEqual(
    JSON.parse(storage.values.get(STORAGE_KEYS.categories)),
    originalCategories,
  );

  const afterInitialization = await foundation.mutateCollection(
    STORAGE_KEYS.categories,
    (categories) => [...categories, { id: 'after-init' }],
  );
  assert.equal(afterInitialization.ok, true);
});

test('coordinator grants queued writers before later readers', async () => {
  const coordinator = new StorageCoordinator();
  const releaseFirstReader = await coordinator.acquireShared();
  const order = [];

  const writer = coordinator.acquireExclusive().then((release) => {
    order.push('writer');
    release();
  });
  const laterReader = coordinator.acquireShared().then((release) => {
    order.push('reader');
    release();
  });

  releaseFirstReader();
  await Promise.all([writer, laterReader]);
  assert.deepEqual(order, ['writer', 'reader']);
});

test('opposite multi-key request order completes without deadlock', async () => {
  const coordinator = new StorageCoordinator();
  let releaseFirst;
  const firstInside = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  let continueFirst;
  const firstBarrier = new Promise((resolve) => {
    continueFirst = resolve;
  });

  const first = coordinator.withKeys(['b', 'a'], async () => {
    releaseFirst();
    await firstBarrier;
  });
  await firstInside;
  const second = coordinator.withKeys(['a', 'b'], async () => {});

  continueFirst();
  await Promise.all([first, second]);
});

test('coordinator releases key locks after callback errors', async () => {
  const coordinator = new StorageCoordinator();

  await assert.rejects(
    coordinator.withKeys(['tasks:v1'], async () => {
      throw new Error('callback failure');
    }),
  );
  await coordinator.withKeys(['tasks:v1'], async () => {});
});

test('does not initialize over namespaced data with missing metadata', async () => {
  const storage = createMemoryStorage({
    [STORAGE_KEYS.users]: '[]',
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INTEGRITY_VIOLATION');
  assert.equal(storage.values.has(STORAGE_KEYS.metadata), false);
});

test('reports malformed metadata rather than treating it as a new installation', async () => {
  const storage = createMemoryStorage({
    [STORAGE_KEYS.metadata]: '{',
  });
  const foundation = createStorageFoundation(storage);

  const result = await foundation.initializeStorage();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_JSON');
  assert.equal(storage.values.get(STORAGE_KEYS.metadata), '{');
});
