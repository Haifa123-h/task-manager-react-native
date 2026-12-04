const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  STORAGE_SCHEMA_VERSION,
  createStorageFoundation,
} = require('../asyncStorageAdapter');
const { StorageCoordinator } = require('../storageCoordinator');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { CREDENTIAL_KEY_PREFIX } = require('../secureCredentialStore');
const { createMemoryStorage } = require('./support/createMemoryStorage');

async function initializedFoundation(storage = createMemoryStorage(), options = {}) {
  const foundation = createStorageFoundation(storage, options);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  return { foundation, storage };
}

function createMemoryCredentialStore() {
  const values = new Map();
  return {
    values,
    async read(userId) {
      if (!values.has(userId)) {
        return { ok: true, found: false, credential: null };
      }
      return {
        ok: true,
        found: true,
        credential: JSON.parse(values.get(userId)),
      };
    },
    async create(userId, credential) {
      if (values.has(userId)) return { ok: false, code: 'CREDENTIAL_CONFLICT' };
      values.set(userId, JSON.stringify(credential));
      return { ok: true, credential };
    },
  };
}

function credentialFor(userId, operationId) {
  return {
    userId,
    algorithm: 'PBKDF2-HMAC-SHA-256',
    parametersVersion: 1,
    parameters: { iterations: 600000, outputLength: 32 },
    salt: 'AAAAAAAAAAAAAAAAAAAAAA',
    derivedKey: 'A'.repeat(43),
    updatedAt: '2026-03-01T12:00:00.000Z',
    operationId,
  };
}

function credentialJournalFor(userId, operationId, state) {
  const affectedKeys = [STORAGE_KEYS.session, STORAGE_KEYS.users].sort();
  const user = userForTransaction(userId, 'recovery@example.test');
  const session = {
    userId,
    authVersion: 1,
    issuedAt: '2026-03-01T12:00:00.000Z',
  };
  return {
    type: 'credential-v1',
    schemaVersion: STORAGE_SCHEMA_VERSION,
    operationId,
    kind: 'registerUser',
    state,
    affectedKeys,
    priorValues: {
      [STORAGE_KEYS.session]: null,
      [STORAGE_KEYS.users]: null,
    },
    desiredValues: {
      [STORAGE_KEYS.session]: JSON.stringify(session),
      [STORAGE_KEYS.users]: JSON.stringify([user]),
    },
    secureAction: 'create',
    userId,
    secureKey: `${CREDENTIAL_KEY_PREFIX}${userId}`,
    createdAt: '2026-03-01T12:00:00.000Z',
  };
}

function userForTransaction(userId, email) {
  return {
    id: userId,
    fullName: 'Ada Lovelace',
    emailNormalized: email,
    role: 'USER',
    accountStatus: 'active',
    authVersion: 1,
    createdAt: '2026-03-01T12:00:00.000Z',
    updatedAt: '2026-03-01T12:00:00.000Z',
  };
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

  test('coordinates a SecureStore credential and ordinary registration data', async () => {
    const storage = createMemoryStorage();
    const credentialStore = createMemoryCredentialStore();
    const { foundation } = await initializedFoundation(storage, {
      credentialStore,
    });
    const operationId = 'operation-register-1';
    const userId = 'user-register-1';
    const credential = credentialFor(userId, operationId);

    const result = await foundation.runCredentialOperation({
      operationId,
      kind: 'registerUser',
      userId,
      credential,
      keys: [STORAGE_KEYS.users, STORAGE_KEYS.session],
      prepare: () => ({
        [STORAGE_KEYS.users]: [
          userForTransaction(userId, 'ada@example.test'),
        ],
        [STORAGE_KEYS.session]: {
          userId,
          authVersion: 1,
          issuedAt: '2026-03-01T12:00:00.000Z',
        },
      }),
    });

    assert.equal(result.ok, true);
    assert.equal(result.data.committed, true);
    assert.equal(credentialStore.values.has(userId), true);
    assert.deepEqual(
      JSON.parse(storage.values.get(STORAGE_KEYS.users)),
      [userForTransaction(userId, 'ada@example.test')],
    );
    assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
  });

  test('retains a cross-store journal after a partial AsyncStorage write and replays it', async () => {
    const storage = createMemoryStorage();
    const credentialStore = createMemoryCredentialStore();
    const { foundation } = await initializedFoundation(storage, {
      credentialStore,
    });
    const operationId = 'operation-register-2';
    const userId = 'user-register-2';
    const credential = credentialFor(userId, operationId);
    storage.failSetOnce.add(STORAGE_KEYS.users);

    const interrupted = await foundation.runCredentialOperation({
      operationId,
      kind: 'registerUser',
      userId,
      credential,
      keys: [STORAGE_KEYS.users, STORAGE_KEYS.session],
      prepare: () => ({
        [STORAGE_KEYS.users]: [
          userForTransaction(userId, 'grace@example.test'),
        ],
        [STORAGE_KEYS.session]: {
          userId,
          authVersion: 1,
          issuedAt: '2026-03-01T12:00:00.000Z',
        },
      }),
    });

    assert.equal(interrupted.ok, false);
    assert.equal(interrupted.error.code, 'INCOMPLETE_OPERATION');
    const journal = JSON.parse(storage.values.get(STORAGE_KEYS.journal));
    assert.equal(journal.type, 'credential-v1');
    assert.equal(journal.state, 'async_write_pending');
    assert.equal(JSON.stringify(journal).includes(credential.derivedKey), false);
    assert.equal(JSON.stringify(journal).includes(credential.salt), false);

    const recovered = await foundation.reconcileJournal();

    assert.equal(recovered.ok, true);
    assert.deepEqual(
      JSON.parse(storage.values.get(STORAGE_KEYS.users)),
      [userForTransaction(userId, 'grace@example.test')],
    );
    assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
  });

  test('recovers each cross-store journal state safely', async (t) => {
    const cases = [
      { state: 'prepared', credential: false, complete: false },
      { state: 'credential_write_pending', credential: false, complete: false },
      { state: 'credential_write_pending', credential: true, complete: true },
      { state: 'credential_verified', credential: true, complete: true },
      { state: 'async_write_pending', credential: true, partial: true, complete: true },
      { state: 'async_verified', credential: true, complete: true },
      { state: 'committed', credential: true, complete: true },
      { state: 'failed_compensated', credential: false, complete: false },
      { state: 'manual_recovery', credential: true, manual: true },
    ];

    for (const [index, scenario] of cases.entries()) {
      await t.test(
        `${scenario.state} (${index + 1})`,
        async () => {
          const storage = createMemoryStorage();
          const credentialStore = createMemoryCredentialStore();
          const { foundation } = await initializedFoundation(storage, {
            credentialStore,
          });
          const userId = `user-recovery-${index}`;
          const operationId = `operation-recovery-${index}`;
          const intent = credentialJournalFor(
            userId,
            operationId,
            scenario.state,
          );
          storage.values.set(STORAGE_KEYS.journal, JSON.stringify(intent));
          if (scenario.credential) {
            credentialStore.values.set(
              userId,
              JSON.stringify(credentialFor(userId, operationId)),
            );
          }
          if (scenario.partial) {
            storage.values.set(
              STORAGE_KEYS.users,
              intent.desiredValues[STORAGE_KEYS.users],
            );
          }
          if (
            scenario.state === 'async_verified' ||
            scenario.state === 'committed'
          ) {
            for (const key of intent.affectedKeys) {
              storage.values.set(key, intent.desiredValues[key]);
            }
          }

          const recovered = await foundation.reconcileJournal();

          if (scenario.manual) {
            assert.equal(recovered.ok, false);
            assert.equal(
              recovered.error.code,
              'MANUAL_RECOVERY_REQUIRED',
            );
            assert.equal(storage.values.has(STORAGE_KEYS.journal), true);
            return;
          }

          assert.equal(recovered.ok, true);
          assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
          if (scenario.complete) {
            assert.deepEqual(
              JSON.parse(storage.values.get(STORAGE_KEYS.users)),
              [userForTransaction(userId, 'recovery@example.test')],
            );
            assert.deepEqual(
              JSON.parse(storage.values.get(STORAGE_KEYS.session)),
              {
                userId,
                authVersion: 1,
                issuedAt: '2026-03-01T12:00:00.000Z',
              },
            );
          } else {
            assert.equal(storage.values.has(STORAGE_KEYS.users), false);
            assert.equal(storage.values.has(STORAGE_KEYS.session), false);
          }
        },
      );
    }
  });

  test('recovers an ambiguous SecureStore create that persisted before failing', async () => {
    const storage = createMemoryStorage();
    const credentialStore = createMemoryCredentialStore();
    const createCredential = credentialStore.create.bind(credentialStore);
    credentialStore.create = async (userId, credential) => {
      await createCredential(userId, credential);
      return { ok: false, code: 'CREDENTIAL_WRITE_UNCERTAIN' };
    };
    const { foundation } = await initializedFoundation(storage, {
      credentialStore,
    });
    const userId = 'user-uncertain-write';
    const operationId = 'operation-uncertain-write';
    const result = await foundation.runCredentialOperation({
      operationId,
      kind: 'registerUser',
      userId,
      credential: credentialFor(userId, operationId),
      keys: [STORAGE_KEYS.users, STORAGE_KEYS.session],
      prepare: () => ({
        [STORAGE_KEYS.users]: [
          userForTransaction(userId, 'uncertain@example.test'),
        ],
        [STORAGE_KEYS.session]: {
          userId,
          authVersion: 1,
          issuedAt: '2026-03-01T12:00:00.000Z',
        },
      }),
    });

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INCOMPLETE_OPERATION');
    const recovered = await foundation.reconcileJournal();

    assert.equal(recovered.ok, true);
    assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
    assert.deepEqual(
      JSON.parse(storage.values.get(STORAGE_KEYS.users)),
      [userForTransaction(userId, 'uncertain@example.test')],
    );
  });

  test('retains the journal after an ambiguous SecureStore read and retries safely', async () => {
    const storage = createMemoryStorage();
    const credentialStore = createMemoryCredentialStore();
    const { foundation } = await initializedFoundation(storage, {
      credentialStore,
    });
    const userId = 'user-uncertain-read';
    const operationId = 'operation-uncertain-read';
    storage.failSetOnce.add(STORAGE_KEYS.users);

    const interrupted = await foundation.runCredentialOperation({
      operationId,
      kind: 'registerUser',
      userId,
      credential: credentialFor(userId, operationId),
      keys: [STORAGE_KEYS.users, STORAGE_KEYS.session],
      prepare: () => ({
        [STORAGE_KEYS.users]: [
          userForTransaction(userId, 'retry@example.test'),
        ],
        [STORAGE_KEYS.session]: {
          userId,
          authVersion: 1,
          issuedAt: '2026-03-01T12:00:00.000Z',
        },
      }),
    });
    assert.equal(interrupted.ok, false);
    credentialStore.read = async () => ({
      ok: false,
      code: 'CREDENTIAL_STORE_UNAVAILABLE',
    });

    const blocked = await foundation.reconcileJournal();

    assert.equal(blocked.ok, false);
    assert.equal(blocked.error.code, 'MANUAL_RECOVERY_REQUIRED');
    assert.equal(storage.values.has(STORAGE_KEYS.journal), true);
    assert.equal(storage.values.has(STORAGE_KEYS.users), false);

    credentialStore.read = async (currentUserId) => {
      if (!credentialStore.values.has(currentUserId)) {
        return { ok: true, found: false, credential: null };
      }
      return {
        ok: true,
        found: true,
        credential: JSON.parse(credentialStore.values.get(currentUserId)),
      };
    };
    const recovered = await foundation.reconcileJournal();

    assert.equal(recovered.ok, true);
    assert.equal(storage.values.has(STORAGE_KEYS.journal), false);
  });

  test('blocks malformed secure credentials and conflicting ordinary state', async (t) => {
    for (const conflict of ['malformed-secure', 'unexpected-user-state']) {
      await t.test(conflict, async () => {
        const storage = createMemoryStorage();
        const credentialStore = createMemoryCredentialStore();
        const { foundation } = await initializedFoundation(storage, {
          credentialStore,
        });
        const userId = `user-conflict-${conflict}`;
        const operationId = `operation-conflict-${conflict}`;
        const intent = credentialJournalFor(
          userId,
          operationId,
          'async_write_pending',
        );
        storage.values.set(STORAGE_KEYS.journal, JSON.stringify(intent));
        if (conflict === 'malformed-secure') {
          credentialStore.values.set(userId, '{not-json');
        } else {
          credentialStore.values.set(
            userId,
            JSON.stringify(credentialFor(userId, operationId)),
          );
          storage.values.set(
            STORAGE_KEYS.users,
            JSON.stringify([
              userForTransaction(userId, 'unexpected@example.test'),
            ]),
          );
        }

        const blocked = await foundation.reconcileJournal();

        assert.equal(blocked.ok, false);
        assert.equal(blocked.error.code, 'MANUAL_RECOVERY_REQUIRED');
        assert.equal(storage.values.has(STORAGE_KEYS.journal), true);
        if (conflict === 'unexpected-user-state') {
          assert.deepEqual(
            JSON.parse(storage.values.get(STORAGE_KEYS.users)),
            [userForTransaction(userId, 'unexpected@example.test')],
          );
        }
      });
    }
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
