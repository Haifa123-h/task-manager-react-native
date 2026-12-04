const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  CredentialCryptoError,
  createCredentialCrypto,
} = require('../credentialCrypto');

const parameters = {
  algorithm: 'PBKDF2-HMAC-SHA-256',
  parametersVersion: 1,
  iterations: 600000,
  outputLength: 32,
};

function createCrypto(overrides = {}) {
  const calls = { derivation: null, randomBytes: 0 };
  const crypto = createCredentialCrypto({
    approvedParameters: parameters,
    getRandomBytesAsync: async (count) => {
      calls.randomBytes += 1;
      return new Uint8Array(count).fill(7);
    },
    pbkdf2: (password, salt, iterations, length, digest, callback) => {
      calls.derivation = { password, salt, iterations, length, digest };
      callback(null, new Uint8Array(length).fill(9));
    },
    timingSafeEqual: (left, right) =>
      left.every((value, index) => value === right[index]),
    ...overrides,
  });
  return { calls, crypto };
}

test('requires an explicitly approved parameter profile', async () => {
  const { crypto } = createCrypto({
    approvedParameters: null,
  });

  assert.throws(
    () => crypto.getApprovedParameters(),
    (error) =>
      error instanceof CredentialCryptoError &&
      error.code === 'AUTH_CONFIGURATION_REQUIRED',
  );
  await assert.rejects(
    crypto.deriveVerifier('valid password', new Uint8Array(16), parameters),
    (error) => error.code === 'AUTH_CONFIGURATION_REQUIRED',
  );
});

test('generates a cryptographically sourced 16-byte salt', async () => {
  const { calls, crypto } = createCrypto();

  const salt = await crypto.generateSalt();

  assert.equal(calls.randomBytes, 1);
  assert.equal(salt.byteLength, 16);
  assert.deepEqual(salt, new Uint8Array(16).fill(7));
});

test('derives exactly 32 bytes from UTF-8 input using the approved profile', async () => {
  const { calls, crypto } = createCrypto();
  const salt = new Uint8Array(16).fill(3);

  const verifier = await crypto.deriveVerifier('päss🔐', salt, parameters);

  assert.equal(verifier.byteLength, 32);
  assert.deepEqual(
    Array.from(calls.derivation.password),
    Array.from(new TextEncoder().encode('päss🔐')),
  );
  assert.strictEqual(calls.derivation.salt, salt);
  assert.equal(calls.derivation.iterations, parameters.iterations);
  assert.equal(calls.derivation.length, 32);
  assert.equal(calls.derivation.digest, 'sha256');
});

test('accepts 1 and 128 code points but rejects empty and 129 at login', async () => {
  const { crypto } = createCrypto();
  const salt = new Uint8Array(16);

  assert.equal(
    (await crypto.deriveVerifier('🔐', salt, parameters)).byteLength,
    32,
  );
  assert.equal(
    (await crypto.deriveVerifier(`${'a'.repeat(127)}🔐`, salt, parameters))
      .byteLength,
    32,
  );
  for (const password of ['', `${'a'.repeat(128)}🔐`]) {
    await assert.rejects(
      crypto.deriveVerifier(password, salt, parameters),
      (error) => error.code === 'INVALID_PASSWORD',
    );
  }
});

test('rejects invalid salts, parameters, output, and verifier lengths', async () => {
  const { crypto } = createCrypto();

  await assert.rejects(
    crypto.deriveVerifier('password', new Uint8Array(15), parameters),
    (error) => error.code === 'INVALID_CREDENTIAL',
  );
  await assert.rejects(
    crypto.deriveVerifier('password', new Uint8Array(16), {
      ...parameters,
      iterations: 0,
    }),
    (error) => error.code === 'UNSUPPORTED_CREDENTIAL_PARAMETERS',
  );
  assert.throws(
    () => crypto.compareVerifiers(new Uint8Array(32), new Uint8Array(31)),
    (error) => error.code === 'INVALID_CREDENTIAL',
  );
});
