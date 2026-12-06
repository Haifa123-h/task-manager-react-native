const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const { test } = require('node:test');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { CREDENTIAL_PARAMETERS } = require('../../constants/credentialParameters');
const { createStorageFoundation } = require('../../database/asyncStorageAdapter');
const { createUserRepository } = require('../../database/userRepository');
const { createSecureCredentialStore } = require('../../database/secureCredentialStore');
const { createMemoryStorage } = require('../../database/__tests__/support/createMemoryStorage');
const { encodeBase64Url } = require('../../utils/base64url');
const { createAuthenticationService } = require('../authenticationService');
const { createBootstrapService } = require('../bootstrapService');
const {
  CredentialCryptoError,
  createCredentialCrypto,
} = require('../credentialCrypto');
const { createCredentialService } = require('../credentialService');
const { createSessionService } = require('../sessionService');

const NOW = '2026-03-01T12:00:00.000Z';

function createPbkdf2CredentialService() {
  const crypto = createCredentialCrypto({
    approvedParameters: CREDENTIAL_PARAMETERS,
    getRandomBytesAsync: async (count) =>
      new Uint8Array(nodeCrypto.randomBytes(count)),
    pbkdf2: (password, salt, iterations, length, digest, callback) =>
      nodeCrypto.pbkdf2(
        Buffer.from(password),
        Buffer.from(salt),
        iterations,
        length,
        digest,
        callback,
      ),
    timingSafeEqual: (left, right) =>
      nodeCrypto.timingSafeEqual(Buffer.from(left), Buffer.from(right)),
  });
  return createCredentialService({ crypto, now: () => new Date(NOW) });
}

function createServices(options = {}) {
  const asyncStorage = createMemoryStorage();
  const secureValues = new Map();
  const secureAdapter = {
    async getItemAsync(key) {
      if (options.failSecureRead) throw new Error('native error');
      return secureValues.has(key) ? secureValues.get(key) : null;
    },
    async setItemAsync(key, value) {
      secureValues.set(key, value);
    },
  };
  const credentialStore = createSecureCredentialStore(secureAdapter);
  let credentialCount = 0;
  const credentialService = options.credentialService || {
    getApprovedParameters() {
      if (options.unconfigured) {
        throw new CredentialCryptoError(
          'AUTH_CONFIGURATION_REQUIRED',
          'Credential parameters have not been approved.',
        );
      }
      return {
        algorithm: 'PBKDF2-HMAC-SHA-256',
        parametersVersion: 1,
        iterations: 3,
        outputLength: 32,
      };
    },
    async create(userId, _password, operationId) {
      credentialCount += 1;
      return {
        userId,
        algorithm: 'PBKDF2-HMAC-SHA-256',
        parametersVersion: 1,
        parameters: { iterations: 3, outputLength: 32 },
        salt: encodeBase64Url(new Uint8Array(16).fill(credentialCount)),
        derivedKey: encodeBase64Url(new Uint8Array(32).fill(5)),
        updatedAt: NOW,
        operationId,
      };
    },
    async verify(password) {
      return password === 'Password123';
    },
  };
  let id = 0;
  const generateId = async () => {
    id += 1;
    return `id-${id}`;
  };
  const storage = createStorageFoundation(asyncStorage, { credentialStore });
  const userRepository = createUserRepository(storage);
  const now = () => new Date(NOW);
  const bootstrapService = createBootstrapService({
    storage,
    credentialService,
    generateId,
    now,
  });
  const authenticationService = createAuthenticationService({
    storage,
    userRepository,
    credentialStore,
    credentialService,
    bootstrapService,
    generateId,
    now,
  });
  const sessionService = createSessionService({
    storage,
    userRepository,
    now,
  });
  return {
    asyncStorage,
    authenticationService,
    bootstrapService,
    credentialStore,
    sessionService,
    storage,
    userRepository,
  };
}

async function initialize(services) {
  const result = await services.storage.initializeStorage();
  assert.equal(result.ok, true);
}

const administratorInput = {
  fullName: 'Ada Lovelace',
  email: ' ADA@EXAMPLE.TEST ',
  password: 'Password123',
  confirmation: 'Password123',
};

test('gates administrator bootstrap until parameters have approval', async () => {
  const services = createServices({ unconfigured: true });
  await initialize(services);

  const result = await services.bootstrapService.createAdministrator(
    administratorInput,
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'AUTH_CONFIGURATION_REQUIRED');
  assert.equal(
    (await services.bootstrapService.getState()).data.state,
    'required',
  );
});

test('bootstraps one uppercase administrator and registers only USER accounts', async () => {
  const services = createServices();
  await initialize(services);

  const setup = await services.bootstrapService.createAdministrator(
    administratorInput,
  );
  assert.equal(setup.ok, true);
  assert.equal(setup.data.user.role, 'ADMINISTRATOR');
  assert.equal(setup.data.user.emailNormalized, 'ada@example.test');

  const registration = await services.authenticationService.register({
    fullName: 'Grace Hopper',
    email: 'GRACE@EXAMPLE.TEST',
    password: 'Password123',
    confirmation: 'Password123',
    termsAccepted: true,
    role: 'ADMINISTRATOR',
  });

  assert.equal(registration.ok, true);
  assert.equal(registration.data.user.role, 'USER');
  assert.equal(registration.data.user.emailNormalized, 'grace@example.test');
  const storedCredential = await services.credentialStore.read(
    registration.data.user.id,
  );
  assert.equal(storedCredential.ok, true);
  assert.equal(storedCredential.found, true);
  assert.equal(storedCredential.credential.userId, registration.data.user.id);
  assert.equal(
    JSON.parse(services.asyncStorage.values.get(STORAGE_KEYS.session)).userId,
    registration.data.user.id,
  );
  const users = await services.userRepository.getAll();
  assert.deepEqual(
    users.data.map((user) => user.role),
    ['ADMINISTRATOR', 'USER'],
  );
  assert.equal(
    users.data.some((user) => Object.hasOwn(user, 'passwordCredential')),
    false,
  );
});

test('registers, logs out, and logs in with the same PBKDF2 credentials', async () => {
  const services = createServices({
    credentialService: createPbkdf2CredentialService(),
  });
  await initialize(services);

  const setup = await services.bootstrapService.createAdministrator(
    administratorInput,
  );
  assert.equal(setup.ok, true);

  const input = {
    fullName: 'Grace Hopper',
    email: '  GRACE@EXAMPLE.TEST  ',
    password: 'UserPassword123',
    confirmation: 'UserPassword123',
    termsAccepted: true,
  };
  const registration = await services.authenticationService.register(input);
  assert.equal(registration.ok, true);
  assert.equal(registration.data.user.role, 'USER');
  assert.equal(registration.data.user.accountStatus, 'active');
  assert.equal(registration.data.user.emailNormalized, 'grace@example.test');

  const userId = registration.data.user.id;
  assert.equal(
    JSON.parse(services.asyncStorage.values.get(STORAGE_KEYS.session)).userId,
    userId,
  );
  const storedCredential = await services.credentialStore.read(userId);
  assert.equal(storedCredential.ok, true);
  assert.equal(storedCredential.found, true);
  assert.equal(storedCredential.credential.userId, userId);
  assert.equal(
    storedCredential.credential.algorithm,
    CREDENTIAL_PARAMETERS.algorithm,
  );
  assert.equal(
    storedCredential.credential.parametersVersion,
    CREDENTIAL_PARAMETERS.parametersVersion,
  );
  assert.equal(
    storedCredential.credential.parameters.iterations,
    CREDENTIAL_PARAMETERS.iterations,
  );
  assert.equal(
    storedCredential.credential.parameters.outputLength,
    CREDENTIAL_PARAMETERS.outputLength,
  );
  assert.equal(services.asyncStorage.values.has(STORAGE_KEYS.journal), false);
  assert.equal(
    JSON.stringify(
      JSON.parse(services.asyncStorage.values.get(STORAGE_KEYS.users)),
    ).includes(input.password),
    false,
  );

  const logout = await services.sessionService.logout();
  assert.equal(logout.ok, true);
  assert.equal(services.asyncStorage.values.has(STORAGE_KEYS.session), false);
  assert.equal((await services.credentialStore.read(userId)).found, true);

  const invalid = await services.authenticationService.login({
    email: input.email,
    password: 'WrongPassword123',
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'INVALID_CREDENTIALS');

  const login = await services.authenticationService.login({
    email: input.email,
    password: input.password,
  });
  assert.equal(login.ok, true);
  assert.equal(login.data.user.id, userId);
  assert.equal(login.data.user.role, 'USER');
  assert.equal(
    JSON.parse(services.asyncStorage.values.get(STORAGE_KEYS.session)).userId,
    userId,
  );
});

test('login uses generic invalid credentials and permits a one-code-point password', async () => {
  const services = createServices();
  await initialize(services);
  await services.bootstrapService.createAdministrator(administratorInput);

  const unknown = await services.authenticationService.login({
    email: 'missing@example.test',
    password: 'x',
  });
  const wrongPassword = await services.authenticationService.login({
    email: 'ada@example.test',
    password: 'x',
  });
  const valid = await services.authenticationService.login({
    email: 'ADA@example.test',
    password: 'Password123',
  });

  assert.equal(unknown.error.code, 'INVALID_CREDENTIALS');
  assert.equal(wrongPassword.error.code, 'INVALID_CREDENTIALS');
  assert.equal(unknown.error.message, wrongPassword.error.message);
  assert.equal(valid.ok, true);
  assert.equal(valid.data.user.role, 'ADMINISTRATOR');
  const session = JSON.parse(
    services.asyncStorage.values.get(STORAGE_KEYS.session),
  );
  assert.deepEqual(Object.keys(session).sort(), [
    'authVersion',
    'issuedAt',
    'lastValidatedAt',
    'userId',
  ]);
});

test('registration rejects password lengths outside the approved code-point limits', async () => {
  const services = createServices();
  await initialize(services);
  await services.bootstrapService.createAdministrator(administratorInput);

  for (const password of ['🔐'.repeat(7), 'a'.repeat(128) + '🔐']) {
    const result = await services.authenticationService.register({
      fullName: 'Test User',
      email: `test${password.length}@example.test`,
      password,
      confirmation: password,
      termsAccepted: true,
    });
    assert.equal(result.ok, false);
    assert.ok(result.error.fieldErrors.password);
  }
});

test('session restore validates current user state and logout reports storage failure', async () => {
  const services = createServices();
  await initialize(services);
  await services.bootstrapService.createAdministrator(administratorInput);

  const restored = await services.sessionService.restore();
  assert.equal(restored.ok, true);
  assert.equal(restored.data.state, 'authenticated');

  services.asyncStorage.failRemoveOnce.add(STORAGE_KEYS.session);
  const failedLogout = await services.sessionService.logout();
  assert.equal(failedLogout.ok, false);
  assert.equal(failedLogout.error.code, 'STORAGE_FAILURE');
  assert.equal(services.asyncStorage.values.has(STORAGE_KEYS.session), true);

  const restoredAfterFailure = await services.sessionService.restore();
  assert.equal(restoredAfterFailure.ok, true);
  assert.equal(restoredAfterFailure.data.state, 'authenticated');
});

test('completed bootstrap survives a failed session write without creating another administrator', async () => {
  const services = createServices();
  await initialize(services);
  services.asyncStorage.failSetOnce.add(STORAGE_KEYS.session);

  const setup = await services.bootstrapService.createAdministrator(
    administratorInput,
  );

  assert.equal(setup.ok, false);
  assert.equal(setup.error.code, 'SESSION_CREATION_FAILED');
  assert.deepEqual(await services.bootstrapService.getState(), {
    ok: true,
    data: {
      state: 'complete',
      administratorId: 'id-1',
    },
    error: null,
  });
  const retry = await services.bootstrapService.createAdministrator({
    ...administratorInput,
    email: 'second-admin@example.test',
  });
  assert.equal(retry.ok, false);
  assert.equal(retry.error.code, 'INTEGRITY_VIOLATION');
  assert.equal((await services.userRepository.getAll()).data.length, 1);
  assert.equal(
    (await services.authenticationService.login({
      email: administratorInput.email,
      password: administratorInput.password,
    })).ok,
    true,
  );
});

test('successful logout removes the persisted session and restores signed out', async () => {
  const services = createServices();
  await initialize(services);
  await services.bootstrapService.createAdministrator(administratorInput);

  const logout = await services.sessionService.logout();

  assert.deepEqual(logout, {
    ok: true,
    data: { state: 'signedOut', user: null },
    error: null,
  });
  assert.equal(services.asyncStorage.values.has(STORAGE_KEYS.session), false);
  assert.deepEqual(await services.sessionService.restore(), {
    ok: true,
    data: { state: 'signedOut', user: null },
    error: null,
  });
});

test('refuses to proceed when secure credential storage is unavailable', async () => {
  const services = createServices({ failSecureRead: true });
  await initialize(services);

  const result = await services.bootstrapService.createAdministrator(
    administratorInput,
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CREDENTIAL_STORE_UNAVAILABLE');
  assert.equal(services.asyncStorage.values.has(STORAGE_KEYS.journal), false);
});

test('role-based registration, logout, login, and administrator routing', async () => {
  const services = createServices();
  await initialize(services);
  await services.bootstrapService.createAdministrator(administratorInput);
  await services.sessionService.logout();

  const regResult = await services.authenticationService.register({
    fullName: 'Standard User',
    email: 'user@example.test',
    password: 'Password123',
    confirmation: 'Password123',
    termsAccepted: true,
  });
  assert.equal(regResult.ok, true);
  assert.equal(regResult.data.user.role, 'USER');
  assert.equal(regResult.data.state, 'authenticated');

  const logoutResult = await services.sessionService.logout();
  assert.equal(logoutResult.ok, true);
  assert.equal(services.asyncStorage.values.has(STORAGE_KEYS.session), false);
  const userCheck = await services.userRepository.findByEmail('user@example.test');
  assert.equal(userCheck.ok, true);

  const loginResult = await services.authenticationService.login({
    email: 'user@example.test',
    password: 'Password123',
  });
  assert.equal(loginResult.ok, true);
  assert.equal(loginResult.data.user.role, 'USER');
  assert.equal(loginResult.data.state, 'authenticated');

  await services.sessionService.logout();
  const adminLogin = await services.authenticationService.login({
    email: administratorInput.email,
    password: administratorInput.password,
  });
  assert.equal(adminLogin.ok, true);
  assert.equal(adminLogin.data.user.role, 'ADMINISTRATOR');
});
