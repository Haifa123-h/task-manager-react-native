const { decodeBase64Url, encodeBase64Url } = require('../utils/base64url');
const {
  ALGORITHM,
  OUTPUT_LENGTH,
  CredentialCryptoError,
  SALT_LENGTH,
} = require('./credentialCrypto');

function createCredentialService({ crypto, now = () => new Date() }) {
  if (
    !crypto ||
    typeof crypto.generateSalt !== 'function' ||
    typeof crypto.deriveVerifier !== 'function' ||
    typeof crypto.compareVerifiers !== 'function' ||
    typeof crypto.getApprovedParameters !== 'function'
  ) {
    throw new TypeError('A credential crypto adapter is required.');
  }

  async function create(userId, password, operationId) {
    const parameters = crypto.getApprovedParameters();
    if (
      parameters.algorithm !== ALGORITHM ||
      parameters.outputLength !== OUTPUT_LENGTH
    ) {
      throw new CredentialCryptoError(
        'UNSUPPORTED_CREDENTIAL_PARAMETERS',
        'Credential parameters are not supported.',
      );
    }

    const salt = await crypto.generateSalt();
    if (!(salt instanceof Uint8Array) || salt.byteLength < SALT_LENGTH) {
      throw new CredentialCryptoError(
        'RANDOM_SOURCE_UNAVAILABLE',
        'Secure random salt generation returned invalid data.',
      );
    }
    const derivedKey = await crypto.deriveVerifier(password, salt, parameters);
    if (
      !(derivedKey instanceof Uint8Array) ||
      derivedKey.byteLength !== OUTPUT_LENGTH
    ) {
      throw new CredentialCryptoError(
        'DERIVATION_FAILED',
        'Password verification returned invalid data.',
      );
    }
    let updatedAt;
    try {
      updatedAt = now().toISOString();
    } catch (_error) {
      throw new CredentialCryptoError(
        'DERIVATION_FAILED',
        'Credential creation time is invalid.',
      );
    }

    return {
      userId,
      algorithm: ALGORITHM,
      parametersVersion: parameters.parametersVersion,
      parameters: {
        iterations: parameters.iterations,
        outputLength: OUTPUT_LENGTH,
      },
      salt: encodeBase64Url(salt),
      derivedKey: encodeBase64Url(derivedKey),
      updatedAt,
      operationId,
    };
  }

  async function verify(password, credential) {
    const salt = decodeBase64Url(credential.salt);
    const storedVerifier = decodeBase64Url(
      credential.derivedKey,
      OUTPUT_LENGTH,
    );
    const candidate = await crypto.deriveVerifier(
      password,
      salt,
      {
        algorithm: credential.algorithm,
        parametersVersion: credential.parametersVersion,
        iterations: credential.parameters.iterations,
        outputLength: credential.parameters.outputLength,
      },
    );
    return crypto.compareVerifiers(candidate, storedVerifier);
  }

  function getApprovedParameters() {
    return crypto.getApprovedParameters();
  }

  return { create, getApprovedParameters, verify };
}

module.exports = { createCredentialService };
