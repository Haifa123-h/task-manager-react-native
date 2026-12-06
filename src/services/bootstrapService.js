const { ROLES } = require('../constants/roles');
const { STORAGE_KEYS } = require('../constants/storageKeys');
const { StorageFailure, failure } = require('../database/storageErrors');
const { validateUserCollection } = require('../database/entityValidators');
const { authFailure, authSuccess, fromStorage } = require('./authResults');
const { validateAccountFields } = require('./authValidation');
const { CredentialCryptoError } = require('./credentialCrypto');
const { createActivityService } = require('./activityService');

function createBootstrapService({
  storage,
  credentialService,
  generateId,
  now = () => new Date(),
}) {
  if (
    !storage ||
    typeof storage.readCollection !== 'function' ||
    typeof storage.readValue !== 'function' ||
    typeof storage.writeValue !== 'function' ||
    typeof storage.runCredentialOperation !== 'function' ||
    !credentialService ||
    typeof credentialService.create !== 'function' ||
    typeof credentialService.getApprovedParameters !== 'function' ||
    typeof generateId !== 'function'
  ) {
    throw new TypeError('Bootstrap service dependencies are required.');
  }

  async function readUsers() {
    const result = await storage.readCollection(STORAGE_KEYS.users);
    if (!result.ok) return fromStorage(result);
    const users = result.data.found ? result.data.value : [];
    const validation = validateUserCollection(users);
    if (!validation.ok) return fromStorage(validation);
    return authSuccess(users);
  }

  async function getState() {
    const usersResult = await readUsers();
    if (!usersResult.ok) return usersResult;
    const bootstrapResult = await storage.readValue(STORAGE_KEYS.bootstrap);
    if (!bootstrapResult.ok) return fromStorage(bootstrapResult);

    const users = usersResult.data;
    const bootstrap = bootstrapResult.data.found
      ? bootstrapResult.data.value
      : null;
    if (!bootstrap || bootstrap.state === 'required') {
      if (users.length === 0) {
        return authSuccess({ state: 'required' });
      }
      return authFailure('INTEGRITY_VIOLATION');
    }
    if (bootstrap.state !== 'complete') {
      return authFailure('INTEGRITY_VIOLATION');
    }

    const administrators = users.filter(
      (user) => user.role === ROLES.ADMINISTRATOR,
    );
    if (
      administrators.length !== 1 ||
      administrators[0].id !== bootstrap.initialAdministratorId
    ) {
      return authFailure('INTEGRITY_VIOLATION');
    }
    return authSuccess({
      state: 'complete',
      administratorId: administrators[0].id,
    });
  }

  async function createAdministrator(input = {}) {
    const validation = validateAccountFields({
      ...input,
      requireTerms: false,
    });
    if (Object.keys(validation.errors).length > 0) {
      delete validation.errors.terms;
      return authFailure('INVALID_INPUT', validation.errors);
    }
    try {
      credentialService.getApprovedParameters();
    } catch (error) {
      return error instanceof CredentialCryptoError
        ? authFailure(error.code)
        : authFailure('STORAGE_FAILURE');
    }

    const state = await getState();
    if (!state.ok) return state;
    if (state.data.state !== 'required') {
      return authFailure('INTEGRITY_VIOLATION');
    }

    let userId;
    let operationId;
    let createdAt;
    let credential;
    try {
      [userId, operationId] = await Promise.all([
        generateId(),
        generateId(),
      ]);
      createdAt = now().toISOString();
      credential = await credentialService.create(
        userId,
        input.password,
        operationId,
      );
    } catch (error) {
      return error instanceof CredentialCryptoError
        ? authFailure(error.code)
        : authFailure('STORAGE_FAILURE');
    }

    const user = {
      id: userId,
      fullName: validation.normalizedName,
      emailNormalized: validation.normalizedEmail,
      role: ROLES.ADMINISTRATOR,
      accountStatus: 'active',
      authVersion: 1,
      createdAt,
      updatedAt: createdAt,
    };
    const bootstrap = {
      state: 'complete',
      operationId,
      initialAdministratorId: userId,
      completedAt: createdAt,
    };
    const result = await storage.runCredentialOperation({
      operationId,
      kind: 'bootstrapAdministrator',
      userId,
      credential,
      keys: [STORAGE_KEYS.users, STORAGE_KEYS.bootstrap],
      prepare: (currentValues) => {
        const usersValue = currentValues[STORAGE_KEYS.users];
        const users = usersValue.found ? usersValue.value : [];
        const bootstrapValue = currentValues[STORAGE_KEYS.bootstrap];
        if (
          users.length !== 0 ||
          (bootstrapValue.found &&
            bootstrapValue.value.state !== 'required')
        ) {
          throw new StorageFailure(
            failure('INTEGRITY_VIOLATION', 'bootstrap-administrator'),
          );
        }
        return {
          [STORAGE_KEYS.users]: [user],
          [STORAGE_KEYS.bootstrap]: bootstrap,
        };
      },
    });
    if (!result.ok) return fromStorage(result);

    const session = {
      userId,
      authVersion: user.authVersion,
      issuedAt: createdAt,
      lastValidatedAt: createdAt,
    };
    const sessionResult = await storage.writeValue(
      STORAGE_KEYS.session,
      session,
    );
    if (!sessionResult.ok) return authFailure('SESSION_CREATION_FAILED');

    try {
      const activityService = createActivityService({ storage });
      await activityService.record(
        'ADMINISTRATOR_BOOTSTRAP',
        `Device administrator account created: ${user.emailNormalized}`,
        user.id,
        user.fullName,
        user.id,
      );
    } catch (_e) {}

    return authSuccess({ state: 'authenticated', user });
  }

  return { createAdministrator, getState };
}

module.exports = { createBootstrapService };
