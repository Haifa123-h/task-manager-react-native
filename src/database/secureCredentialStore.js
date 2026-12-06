const CREDENTIAL_KEY_PREFIX = 'taskmanagerrn.credential.v1.';
const { decodeBase64Url } = require('../utils/base64url');
const { isCanonicalUtcTimestamp } = require('./storageSerialization');

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}

function credentialKey(userId) {
  if (typeof userId !== 'string' || userId.trim().length === 0) {
    throw new TypeError('A valid user ID is required.');
  }
  return `${CREDENTIAL_KEY_PREFIX}${userId}`;
}

function validateCredential(credential, userId, operationId) {
  if (
    !isPlainObject(credential) ||
    credential.userId !== userId ||
    credential.algorithm !== 'PBKDF2-HMAC-SHA-256' ||
    !Number.isSafeInteger(credential.parametersVersion) ||
    credential.parametersVersion < 1 ||
    !isPlainObject(credential.parameters) ||
    Object.keys(credential.parameters).sort().join('\0') !==
      ['iterations', 'outputLength'].join('\0') ||
    !Number.isSafeInteger(credential.parameters.iterations) ||
    credential.parameters.iterations <= 0 ||
    credential.parameters.outputLength !== 32 ||
    !isCanonicalUtcTimestamp(credential.updatedAt) ||
    typeof operationId !== 'string' ||
    operationId.trim().length === 0 ||
    credential.operationId !== operationId
  ) {
    return false;
  }

  const expectedFields = [
    'algorithm',
    'derivedKey',
    'operationId',
    'parameters',
    'parametersVersion',
    'salt',
    'updatedAt',
    'userId',
  ];
  if (Object.keys(credential).sort().join('\0') !== expectedFields.join('\0')) {
    return false;
  }
  try {
    return (
      decodeBase64Url(credential.salt).byteLength >= 16 &&
      decodeBase64Url(credential.derivedKey, 32).byteLength === 32
    );
  } catch (_error) {
    return false;
  }
}

function createSecureCredentialStore(adapter) {
  if (
    !adapter ||
    typeof adapter.getItemAsync !== 'function' ||
    typeof adapter.setItemAsync !== 'function'
  ) {
    throw new TypeError('Expo SecureStore-compatible methods are required.');
  }

  async function read(userId) {
    let raw;
    try {
      raw = await adapter.getItemAsync(credentialKey(userId));
    } catch (error) {
      console.log('[AuthDiagnostic] SecureStore getItemAsync error:', error.message);
      return { ok: false, code: 'CREDENTIAL_STORE_UNAVAILABLE' };
    }
    if (raw === null) {
      console.log('[AuthDiagnostic] SecureStore item found: null for userId:', userId);
      return { ok: true, found: false, credential: null };
    }
    if (typeof raw !== 'string') {
      console.log('[AuthDiagnostic] SecureStore item not a string:', typeof raw);
      return { ok: false, code: 'INVALID_CREDENTIAL' };
    }
    try {
      const credential = JSON.parse(raw);
      const valid =
        isPlainObject(credential) &&
        validateCredential(credential, userId, credential.operationId);
      console.log('[AuthDiagnostic] SecureStore item parsed, valid credential:', valid);
      if (!valid) {
        return { ok: false, code: 'INVALID_CREDENTIAL' };
      }
      return { ok: true, found: true, credential };
    } catch (error) {
      console.log('[AuthDiagnostic] SecureStore JSON parse error:', error.message);
      return { ok: false, code: 'INVALID_CREDENTIAL' };
    }
  }

  async function create(userId, credential) {
    if (
      !isPlainObject(credential) ||
      credential.userId !== userId ||
      typeof credential.operationId !== 'string' ||
      !validateCredential(credential, userId, credential.operationId)
    ) {
      return { ok: false, code: 'INVALID_CREDENTIAL' };
    }

    const existing = await read(userId);
    if (!existing.ok) return existing;
    if (existing.found) return { ok: false, code: 'CREDENTIAL_CONFLICT' };

    let serialized;
    try {
      serialized = JSON.stringify(credential);
      await adapter.setItemAsync(credentialKey(userId), serialized);
    } catch (_error) {
      return { ok: false, code: 'CREDENTIAL_WRITE_UNCERTAIN' };
    }

    const persisted = await read(userId);
    if (!persisted.ok) return persisted;
    if (
      !persisted.found ||
      !validateCredential(
        persisted.credential,
        userId,
        credential.operationId,
      ) ||
      JSON.stringify(persisted.credential) !== serialized
    ) {
      return { ok: false, code: 'CREDENTIAL_WRITE_UNCERTAIN' };
    }
    return { ok: true, credential: persisted.credential };
  }

  return { create, read };
}

function createPlatformSecureCredentialStore() {
  return createSecureCredentialStore(require('expo-secure-store'));
}

module.exports = {
  CREDENTIAL_KEY_PREFIX,
  createPlatformSecureCredentialStore,
  createSecureCredentialStore,
  credentialKey,
  validateCredential,
};
