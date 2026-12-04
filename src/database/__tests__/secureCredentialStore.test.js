const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createSecureCredentialStore, credentialKey } = require('../secureCredentialStore');

const credential = {
  userId: 'user-1',
  algorithm: 'PBKDF2-HMAC-SHA-256',
  parametersVersion: 1,
  parameters: { iterations: 600000, outputLength: 32 },
  salt: 'AAAAAAAAAAAAAAAAAAAAAA',
  derivedKey: 'A'.repeat(43),
  updatedAt: '2026-03-01T12:00:00.000Z',
  operationId: 'operation-1',
};

function createMemorySecureStore() {
  const values = new Map();
  return {
    values,
    async getItemAsync(key) {
      return values.has(key) ? values.get(key) : null;
    },
    async setItemAsync(key, value) {
      values.set(key, value);
    },
  };
}

test('stores credential records outside the AsyncStorage adapter', async () => {
  const adapter = createMemorySecureStore();
  const store = createSecureCredentialStore(adapter);

  const result = await store.create('user-1', credential);

  assert.equal(result.ok, true);
  assert.match(credentialKey('user-1'), /^[A-Za-z0-9._-]+$/);
  assert.equal(adapter.values.has(credentialKey('user-1')), true);
  assert.deepEqual(
    await store.read('user-1'),
    { ok: true, found: true, credential },
  );
});

test('does not overwrite an existing credential', async () => {
  const adapter = createMemorySecureStore();
  const store = createSecureCredentialStore(adapter);
  await store.create('user-1', credential);

  const result = await store.create('user-1', {
    ...credential,
    operationId: 'operation-2',
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, 'CREDENTIAL_CONFLICT');
  assert.equal(
    JSON.parse(adapter.values.get(credentialKey('user-1'))).operationId,
    'operation-1',
  );
});

test('surfaces read failures and malformed stored values', async () => {
  const readFailure = createSecureCredentialStore({
    async getItemAsync() {
      throw new Error('native details');
    },
    async setItemAsync() {},
  });
  const malformed = createMemorySecureStore();
  malformed.values.set(credentialKey('user-1'), '{"credential":false}');
  const malformedStore = createSecureCredentialStore(malformed);

  assert.deepEqual(await readFailure.read('user-1'), {
    ok: false,
    code: 'CREDENTIAL_STORE_UNAVAILABLE',
  });
  assert.deepEqual(await malformedStore.read('user-1'), {
    ok: false,
    code: 'INVALID_CREDENTIAL',
  });
});
