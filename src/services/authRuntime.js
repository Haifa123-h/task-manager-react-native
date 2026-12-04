const storage = require('../database/asyncStorageAdapter');
const { createSecureCredentialStore } = require('../database/secureCredentialStore');
const { createUserRepository } = require('../database/userRepository');
const { CREDENTIAL_PARAMETERS } = require('../constants/credentialParameters');
const { createAuthenticationService } = require('./authenticationService');
const { createBootstrapService } = require('./bootstrapService');
const { createCredentialService } = require('./credentialService');
const { createPlatformCredentialCrypto } = require('./credentialCrypto');
const { createPlatformIdGenerator } = require('../utils/identifiers');
const { createSessionService } = require('./sessionService');

function createAuthRuntime() {
  const credentialStore = createSecureCredentialStore(
    require('expo-secure-store'),
  );
  const credentialCrypto = createPlatformCredentialCrypto(
    CREDENTIAL_PARAMETERS,
  );
  const credentialService = createCredentialService({
    crypto: credentialCrypto,
  });
  const generateId = createPlatformIdGenerator();
  const userRepository = createUserRepository(storage);
  const bootstrapService = createBootstrapService({
    storage,
    credentialService,
    generateId,
  });
  const authenticationService = createAuthenticationService({
    storage,
    userRepository,
    credentialStore,
    credentialService,
    bootstrapService,
    generateId,
  });
  const sessionService = createSessionService({
    storage,
    userRepository,
  });
  return {
    authenticationService,
    bootstrapService,
    sessionService,
    storage,
  };
}

module.exports = { createAuthRuntime };
