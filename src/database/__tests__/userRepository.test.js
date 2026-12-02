const assert = require('node:assert/strict');
const { test } = require('node:test');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { createStorageFoundation } = require('../asyncStorageAdapter');
const { createUserRepository } = require('../userRepository');
const { createMemoryStorage } = require('./support/createMemoryStorage');

const TIMESTAMP = '2026-03-01T12:00:00.000Z';

function createUser(id, email, index = 0, overrides = {}) {
  const saltPrefix = String.fromCharCode(65 + (index % 26));
  return {
    id,
    fullName: `User ${id}`,
    emailNormalized: email,
    role: 'regularUser',
    accountStatus: 'active',
    authVersion: 1,
    passwordCredential: {
      algorithm: 'test-credential-v1',
      parametersVersion: 1,
      parameters: {},
      salt: `${saltPrefix}${'A'.repeat(21)}`,
      derivedKey: 'A'.repeat(43),
      updatedAt: TIMESTAMP,
    },
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  };
}

async function initializedRepository(users = []) {
  const storage = createMemoryStorage();
  const foundation = createStorageFoundation(storage);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);
  const saved = await foundation.saveCollection(STORAGE_KEYS.users, users);
  assert.equal(saved.ok, true);
  return {
    foundation,
    repository: createUserRepository(foundation),
    storage,
  };
}

function storedUsers(storage) {
  return JSON.parse(storage.values.get(STORAGE_KEYS.users));
}

test('getAll returns an empty collection for initialized empty storage', async () => {
  const { repository } = await initializedRepository();

  assert.deepEqual(await repository.getAll(), {
    ok: true,
    data: [],
    error: null,
  });
});

test('getAll returns all public user fields without credential material', async () => {
  const user = createUser('user-1', 'user1@example.test');
  user.privateLegacyField = 'preserved in storage';
  const { repository } = await initializedRepository([user]);

  const result = await repository.getAll();

  assert.equal(result.ok, true);
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].id, user.id);
  assert.equal(result.data[0].emailNormalized, user.emailNormalized);
  assert.equal('passwordCredential' in result.data[0], false);
  assert.equal('privateLegacyField' in result.data[0], false);
});

test('getById returns a public user and NOT_FOUND for a missing ID', async () => {
  const { repository } = await initializedRepository([
    createUser('user-1', 'user1@example.test'),
  ]);

  const found = await repository.getById('user-1');
  const missing = await repository.getById('missing');

  assert.equal(found.ok, true);
  assert.equal(found.data.id, 'user-1');
  assert.equal('passwordCredential' in found.data, false);
  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, 'NOT_FOUND');
});

test('getById rejects an invalid ID', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.getById(' ');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
});

test('findByEmail normalizes case and surrounding whitespace', async () => {
  const user = createUser('user-1', 'user1@example.test');
  const { repository } = await initializedRepository([user]);

  const result = await repository.findByEmail('  USER1@EXAMPLE.TEST  ');

  assert.equal(result.ok, true);
  assert.equal(result.data.id, user.id);
  assert.deepEqual(result.data.passwordCredential, user.passwordCredential);
});

test('findByEmail returns NOT_FOUND when no normalized address matches', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.findByEmail('missing@example.test');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
});

test('create stores a caller-ID user and returns no credential material', async () => {
  const { repository, storage } = await initializedRepository();
  const user = createUser('user-1', 'user1@example.test');
  Object.freeze(user.passwordCredential.parameters);
  Object.freeze(user.passwordCredential);
  Object.freeze(user);

  const result = await repository.create(user);

  assert.equal(result.ok, true);
  assert.equal(result.data.id, 'user-1');
  assert.equal('passwordCredential' in result.data, false);
  const savedUser = storedUsers(storage)[0];
  assert.deepEqual(savedUser.passwordCredential, user.passwordCredential);
  assert.equal('password' in savedUser, false);
});

test('create rejects duplicate IDs and normalized emails', async () => {
  const original = createUser('user-1', 'user1@example.test');
  const { repository } = await initializedRepository([original]);

  const duplicateId = await repository.create(
    createUser('user-1', 'other@example.test', 1),
  );
  const duplicateEmail = await repository.create(
    createUser('user-2', 'user1@example.test', 2),
  );

  assert.equal(duplicateId.ok, false);
  assert.equal(duplicateId.error.code, 'CONFLICT');
  assert.equal(duplicateEmail.ok, false);
  assert.equal(duplicateEmail.error.code, 'CONFLICT');
});

test('create rejects invalid records and plaintext password fields', async () => {
  const { repository, storage } = await initializedRepository();
  const missingCredential = createUser('user-1', 'user1@example.test');
  delete missingCredential.passwordCredential;
  const plaintextPassword = {
    ...createUser('user-2', 'user2@example.test', 1),
    password: 'must-not-persist',
  };

  const missing = await repository.create(missingCredential);
  const plaintext = await repository.create(plaintextPassword);

  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, 'INVALID_RECORD');
  assert.equal(plaintext.ok, false);
  assert.equal(plaintext.error.code, 'INVALID_RECORD');
  assert.deepEqual(storedUsers(storage), []);
});

test('update applies a patch while retaining immutable and unknown existing fields', async () => {
  const user = createUser('user-1', 'user1@example.test', 0, {
    legacyProperty: { retained: true },
  });
  const { repository, storage } = await initializedRepository([user]);
  const patch = Object.freeze({
    fullName: 'Updated User',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  const result = await repository.update('user-1', patch);

  assert.equal(result.ok, true);
  assert.equal(result.data.fullName, 'Updated User');
  assert.equal(result.data.id, user.id);
  assert.equal(result.data.createdAt, user.createdAt);
  const savedUser = storedUsers(storage)[0];
  assert.deepEqual(savedUser.legacyProperty, { retained: true });
  assert.equal(savedUser.passwordCredential.salt, user.passwordCredential.salt);
});

test('update returns NOT_FOUND when the target user is missing', async () => {
  const { repository } = await initializedRepository();

  const result = await repository.update('missing', {
    fullName: 'Missing',
    updatedAt: TIMESTAMP,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NOT_FOUND');
});

test('update rejects a normalized email conflict without overwriting users', async () => {
  const first = createUser('user-1', 'user1@example.test', 0);
  const second = createUser('user-2', 'user2@example.test', 1);
  const { repository, storage } = await initializedRepository([first, second]);

  const result = await repository.update('user-2', {
    emailNormalized: 'user1@example.test',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedUsers(storage), [first, second]);
});

test('update rejects attempts to change immutable fields', async () => {
  const user = createUser('user-1', 'user1@example.test');
  const { repository, storage } = await initializedRepository([user]);

  const result = await repository.update('user-1', {
    id: 'user-2',
    createdAt: '2026-03-02T12:00:00.000Z',
    updatedAt: '2026-03-02T12:00:00.000Z',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.deepEqual(storedUsers(storage), [user]);
});

test('delete returns CONFLICT and leaves the users collection unchanged', async () => {
  const user = createUser('user-1', 'user1@example.test');
  const { repository, storage } = await initializedRepository([user]);

  const result = await repository.delete('user-1');

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.deepEqual(storedUsers(storage), [user]);
});

test('reads reject malformed collection shapes and invalid persisted users', async () => {
  const { repository, storage } = await initializedRepository();

  storage.values.set(STORAGE_KEYS.users, '{"not":"an array"}');
  const invalidCollection = await repository.getAll();
  storage.values.set(STORAGE_KEYS.users, '[{}]');
  const invalidUser = await repository.getAll();

  assert.equal(invalidCollection.ok, false);
  assert.equal(invalidCollection.error.code, 'INVALID_COLLECTION');
  assert.equal(invalidUser.ok, false);
  assert.equal(invalidUser.error.code, 'INVALID_RECORD');
});

test('read failures preserve the storage error code', async () => {
  const { repository, storage } = await initializedRepository();
  storage.failGet.add(STORAGE_KEYS.users);

  const result = await repository.getAll();

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_READ_FAILED');
});

test('write failures preserve the storage error code', async () => {
  const { repository, storage } = await initializedRepository();
  storage.failSetOnce.add(STORAGE_KEYS.users);

  const result = await repository.create(
    createUser('user-1', 'user1@example.test'),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED');
  assert.deepEqual(storedUsers(storage), []);
});

test('concurrent creates preserve distinct users and reject normalized collisions', async () => {
  const { repository } = await initializedRepository();

  const distinct = await Promise.all([
    repository.create(createUser('user-1', 'user1@example.test', 0)),
    repository.create(createUser('user-2', 'user2@example.test', 1)),
  ]);
  const duplicates = await Promise.all([
    repository.create(createUser('user-3', 'shared@example.test', 2)),
    repository.create(createUser('user-4', 'shared@example.test', 3)),
  ]);
  const allUsers = await repository.getAll();

  assert.equal(distinct.every((result) => result.ok), true);
  assert.equal(
    duplicates.filter((result) => result.ok).length,
    1,
  );
  assert.equal(
    duplicates.filter(
      (result) => !result.ok && result.error.code === 'CONFLICT',
    ).length,
    1,
  );
  assert.equal(allUsers.data.length, 3);
});

test('concurrent updates to different users preserve both patches', async () => {
  const users = [
    createUser('user-1', 'user1@example.test', 0),
    createUser('user-2', 'user2@example.test', 1),
  ];
  const { repository } = await initializedRepository(users);

  const results = await Promise.all([
    repository.update('user-1', {
      fullName: 'Updated One',
      updatedAt: '2026-03-02T12:00:00.000Z',
    }),
    repository.update('user-2', {
      fullName: 'Updated Two',
      updatedAt: '2026-03-02T12:00:00.000Z',
    }),
  ]);
  const allUsers = await repository.getAll();

  assert.equal(results.every((result) => result.ok), true);
  assert.deepEqual(
    allUsers.data.map((user) => user.fullName),
    ['Updated One', 'Updated Two'],
  );
});
