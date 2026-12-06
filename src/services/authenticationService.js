const { ROLES } = require('../constants/roles');
const { STORAGE_KEYS } = require('../constants/storageKeys');
const { StorageFailure, failure } = require('../database/storageErrors');
const { authFailure, authSuccess, fromStorage } = require('./authResults');
const {
  validateAccountFields,
  validateLoginFields,
} = require('./authValidation');
const { CredentialCryptoError } = require('./credentialCrypto');
const { createActivityService } = require('./activityService');

function createAuthenticationService({
  storage,
  userRepository,
  credentialStore,
  credentialService,
  bootstrapService,
  generateId,
  now = () => new Date(),
}) {
  if (
    !storage ||
    typeof storage.readValue !== 'function' ||
    typeof storage.writeValue !== 'function' ||
    typeof storage.runCredentialOperation !== 'function' ||
    !userRepository ||
    typeof userRepository.findByEmail !== 'function' ||
    typeof userRepository.getById !== 'function' ||
    !credentialStore ||
    typeof credentialStore.read !== 'function' ||
    !credentialService ||
    typeof credentialService.create !== 'function' ||
    typeof credentialService.verify !== 'function' ||
    typeof credentialService.getApprovedParameters !== 'function' ||
    !bootstrapService ||
    typeof bootstrapService.getState !== 'function' ||
    typeof generateId !== 'function'
  ) {
    throw new TypeError('Authentication service dependencies are required.');
  }

  function failureForCredentialError(error) {
    if (error instanceof CredentialCryptoError) {
      return authFailure(error.code);
    }
    return authFailure('STORAGE_FAILURE');
  }

  async function register(input = {}) {
    const validation = validateAccountFields({
      ...input,
      requireTerms: true,
    });
    if (Object.keys(validation.errors).length > 0) {
      return authFailure('INVALID_INPUT', validation.errors);
    }

    try {
      credentialService.getApprovedParameters();
    } catch (error) {
      return failureForCredentialError(error);
    }

    const bootstrap = await bootstrapService.getState();
    if (!bootstrap.ok) return bootstrap;
    if (bootstrap.data.state !== 'complete') {
      return authFailure('BOOTSTRAP_REQUIRED');
    }

    const existing = await userRepository.findByEmail(
      validation.normalizedEmail,
    );
    if (existing.ok) return authFailure('ACCOUNT_EXISTS');
    if (existing.error.code !== 'NOT_FOUND') return fromStorage(existing);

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
      return failureForCredentialError(error);
    }

    const user = {
      id: userId,
      fullName: validation.normalizedName,
      emailNormalized: validation.normalizedEmail,
      role: ROLES.USER,
      accountStatus: 'active',
      authVersion: 1,
      createdAt,
      updatedAt: createdAt,
    };
    const session = {
      userId,
      authVersion: user.authVersion,
      issuedAt: createdAt,
      lastValidatedAt: createdAt,
    };
    const result = await storage.runCredentialOperation({
      operationId,
      kind: 'registerUser',
      userId,
      credential,
      keys: [STORAGE_KEYS.users, STORAGE_KEYS.session],
      prepare: (currentValues) => {
        const usersValue = currentValues[STORAGE_KEYS.users];
        const users = usersValue.found ? usersValue.value : [];
        if (
          users.some(
            (record) =>
              record.id === userId ||
              record.emailNormalized === validation.normalizedEmail,
          )
        ) {
          throw new StorageFailure(
            failure('CONFLICT', 'register-user', STORAGE_KEYS.users),
          );
        }
        return {
          [STORAGE_KEYS.users]: [...users, user],
          [STORAGE_KEYS.session]: session,
        };
      },
    });
    if (!result.ok) {
      console.log('[PersistenceDiagnostic] User registration persistence failed:', result.error);
      if (result.error.code === 'CONFLICT') {
        return authFailure('ACCOUNT_EXISTS');
      }
      return fromStorage(result);
    }

    const allUsersResult = await userRepository.getAll();
    const userCount = allUsersResult.ok ? allUsersResult.data.length : 'unknown';
    console.log('[PersistenceDiagnostic] User registration persistence successful. Operation result ok: true. User repository record count after registration:', userCount);

    try {
      const activityService = createActivityService({ storage });
      await activityService.record(
        'USER_REGISTRATION',
        `New user account registered: ${user.emailNormalized}`,
        user.id,
        user.fullName,
        user.id,
      );
    } catch (_e) {}

    return authSuccess({ state: 'authenticated', user });
  }

  async function login(input = {}) {
    const validation = validateLoginFields(input.email, input.password);
    if (Object.keys(validation.errors).length > 0) {
      return authFailure('INVALID_INPUT', validation.errors);
    }
    try {
      credentialService.getApprovedParameters();
    } catch (error) {
      return failureForCredentialError(error);
    }

    const lookup = await userRepository.findByEmail(validation.normalizedEmail);
    console.log('[PersistenceDiagnostic] Normalized email lookup result for:', validation.normalizedEmail, 'Status:', lookup.ok ? 'FOUND' : lookup.error?.code);
    if (!lookup.ok) {
      return lookup.error.code === 'NOT_FOUND'
        ? authFailure('INVALID_CREDENTIALS')
        : fromStorage(lookup);
    }
    const user = lookup.data;
    if (user.accountStatus !== 'active') {
      console.log('[PersistenceDiagnostic] Login user not active:', user.accountStatus);
      return authFailure('INVALID_CREDENTIALS');
    }

    const stored = await credentialStore.read(user.id);
    if (!stored.ok || !stored.found) {
      console.log('[PersistenceDiagnostic] Credential read failed during login:', { ok: stored.ok, found: stored.found, code: stored.code });
      return stored.code === 'CREDENTIAL_STORE_UNAVAILABLE'
        ? authFailure('CREDENTIAL_STORE_UNAVAILABLE')
        : authFailure('INVALID_CREDENTIALS');
    }

    let verified;
    try {
      verified = await credentialService.verify(
        input.password,
        stored.credential,
      );
    } catch (error) {
      console.log('[PersistenceDiagnostic] Credential verification threw error:', error.code || error.message);
      if (
        error instanceof CredentialCryptoError &&
        error.code === 'AUTH_CONFIGURATION_REQUIRED'
      ) {
        return authFailure(error.code);
      }
      return authFailure('INVALID_CREDENTIALS');
    }
    if (!verified) {
      console.log('[PersistenceDiagnostic] Credential verification returned false.');
      return authFailure('INVALID_CREDENTIALS');
    }

    const current = await userRepository.getById(user.id);
    if (!current.ok) return fromStorage(current);
    if (
      current.data.accountStatus !== 'active' ||
      current.data.authVersion !== user.authVersion ||
      ![ROLES.USER, ROLES.ADMINISTRATOR].includes(current.data.role)
    ) {
      return authFailure('INVALID_CREDENTIALS');
    }

    let issuedAt;
    try {
      issuedAt = now().toISOString();
    } catch (_error) {
      return authFailure('STORAGE_FAILURE');
    }
    const session = {
      userId: current.data.id,
      authVersion: current.data.authVersion,
      issuedAt,
      lastValidatedAt: issuedAt,
    };
    const saved = await storage.writeValue(STORAGE_KEYS.session, session);
    if (!saved.ok) return fromStorage(saved);

    try {
      const activityService = createActivityService({ storage });
      await activityService.record(
        'USER_LOGIN',
        `User logged in: ${current.data.emailNormalized}`,
        current.data.id,
        current.data.fullName,
        current.data.id,
      );
    } catch (_e) {}

    return authSuccess({ state: 'authenticated', user: current.data });
  }

  return { login, register };
}

module.exports = { createAuthenticationService };
