const ALGORITHM = 'PBKDF2-HMAC-SHA-256';
const OUTPUT_LENGTH = 32;
const SALT_LENGTH = 16;
const PARAMETERS_VERSION = 1;

class CredentialCryptoError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'CredentialCryptoError';
    this.code = code;
  }
}

function codePointLength(value) {
  return Array.from(value).length;
}

function validateLoginPassword(password) {
  if (typeof password !== 'string') {
    throw new CredentialCryptoError(
      'INVALID_PASSWORD',
      'Enter a valid password.',
    );
  }
  const length = codePointLength(password);
  if (length < 1 || length > 128) {
    throw new CredentialCryptoError(
      'INVALID_PASSWORD',
      'Password must contain 1-128 Unicode code points.',
    );
  }
}

function isValidParameters(parameters) {
  return (
    parameters !== null &&
    typeof parameters === 'object' &&
    !Array.isArray(parameters) &&
    parameters.algorithm === ALGORITHM &&
    parameters.parametersVersion === PARAMETERS_VERSION &&
    Number.isSafeInteger(parameters.iterations) &&
    parameters.iterations > 0 &&
    parameters.outputLength === OUTPUT_LENGTH
  );
}

function createCredentialCrypto({
  getRandomBytesAsync,
  pbkdf2,
  timingSafeEqual,
  approvedParameters = null,
}) {
  if (
    typeof getRandomBytesAsync !== 'function' ||
    typeof pbkdf2 !== 'function' ||
    typeof timingSafeEqual !== 'function'
  ) {
    throw new TypeError('Cryptographic adapter functions are required.');
  }

  function requireApprovedParameters(parameters) {
    if (!isValidParameters(approvedParameters)) {
      throw new CredentialCryptoError(
        'AUTH_CONFIGURATION_REQUIRED',
        'Credential parameters have not been approved.',
      );
    }
    if (
      !isValidParameters(parameters) ||
      parameters.iterations !== approvedParameters.iterations ||
      parameters.parametersVersion !== approvedParameters.parametersVersion
    ) {
      throw new CredentialCryptoError(
        'UNSUPPORTED_CREDENTIAL_PARAMETERS',
        'Stored credential parameters are not supported.',
      );
    }
  }

  async function generateSalt() {
    let salt;
    try {
      salt = await getRandomBytesAsync(SALT_LENGTH);
    } catch (_error) {
      throw new CredentialCryptoError(
        'RANDOM_SOURCE_UNAVAILABLE',
        'Secure random salt generation is unavailable.',
      );
    }
    if (!(salt instanceof Uint8Array) || salt.byteLength < SALT_LENGTH) {
      throw new CredentialCryptoError(
        'RANDOM_SOURCE_UNAVAILABLE',
        'Secure random salt generation returned invalid data.',
      );
    }
    return new Uint8Array(salt);
  }

  async function deriveVerifier(password, salt, parameters) {
    validateLoginPassword(password);
    if (!(salt instanceof Uint8Array) || salt.byteLength < SALT_LENGTH) {
      throw new CredentialCryptoError(
        'INVALID_CREDENTIAL',
        'Stored credential data is invalid.',
      );
    }
    requireApprovedParameters(parameters);

    return new Promise((resolve, reject) => {
      try {
        pbkdf2(
          new TextEncoder().encode(password),
          salt,
          approvedParameters.iterations,
          OUTPUT_LENGTH,
          'sha256',
          (error, derived) => {
            if (error) {
              reject(
                new CredentialCryptoError(
                  'DERIVATION_FAILED',
                  'Password verification could not be completed.',
                ),
              );
            } else if (
              !(derived instanceof Uint8Array) ||
              derived.byteLength !== OUTPUT_LENGTH
            ) {
              reject(
                new CredentialCryptoError(
                  'DERIVATION_FAILED',
                  'Password verification returned invalid data.',
                ),
              );
            } else {
              resolve(new Uint8Array(derived));
            }
          },
        );
      } catch (_error) {
        reject(
          new CredentialCryptoError(
            'DERIVATION_FAILED',
            'Password verification could not be completed.',
          ),
        );
      }
    });
  }

  function compareVerifiers(left, right) {
    if (
      !(left instanceof Uint8Array) ||
      !(right instanceof Uint8Array) ||
      left.byteLength !== OUTPUT_LENGTH ||
      right.byteLength !== OUTPUT_LENGTH
    ) {
      throw new CredentialCryptoError(
        'INVALID_CREDENTIAL',
        'Stored credential data is invalid.',
      );
    }
    return timingSafeEqual(left, right);
  }

  function getApprovedParameters() {
    if (!isValidParameters(approvedParameters)) {
      throw new CredentialCryptoError(
        'AUTH_CONFIGURATION_REQUIRED',
        'Credential parameters have not been approved.',
      );
    }
    return { ...approvedParameters };
  }

  return {
    compareVerifiers,
    deriveVerifier,
    generateSalt,
    getApprovedParameters,
  };
}

function createPlatformCredentialCrypto(approvedParameters = null) {
  let quickCrypto;
  const getRandomBytesAsync = (...args) =>
    require('expo-crypto').getRandomBytesAsync(...args);
  const getQuickCrypto = () => {
    if (!quickCrypto) quickCrypto = require('react-native-quick-crypto');
    return quickCrypto;
  };
  return createCredentialCrypto({
    approvedParameters,
    getRandomBytesAsync,
    pbkdf2: (...args) => getQuickCrypto().pbkdf2(...args),
    timingSafeEqual: (...args) =>
      getQuickCrypto().timingSafeEqual(...args),
  });
}

module.exports = {
  ALGORITHM,
  OUTPUT_LENGTH,
  PARAMETERS_VERSION,
  SALT_LENGTH,
  CredentialCryptoError,
  codePointLength,
  createCredentialCrypto,
  createPlatformCredentialCrypto,
  isValidParameters,
  validateLoginPassword,
};
