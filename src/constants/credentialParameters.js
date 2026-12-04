const CREDENTIAL_PARAMETERS = Object.freeze({
  algorithm: 'PBKDF2-HMAC-SHA-256',
  parametersVersion: 1,
  iterations: 600000,
  outputLength: 32,
});

module.exports = { CREDENTIAL_PARAMETERS };
