const {
  ALL_STORAGE_KEYS,
  COLLECTION_KEYS,
  STORAGE_KEYS,
  STORAGE_NAMESPACE,
} = require('../constants/storageKeys');
const {
  StorageFailure,
  failure,
  resultFromException,
  success,
  throwFailure,
} = require('./storageErrors');
const {
  isCanonicalUtcTimestamp,
  parseJson,
  serializeJson,
  validateCollection,
  validateStorageMetadata,
} = require('./storageSerialization');
const { StorageCoordinator } = require('./storageCoordinator');
const {
  CREDENTIAL_KEY_PREFIX,
  createPlatformSecureCredentialStore,
  validateCredential,
} = require('./secureCredentialStore');

const STORAGE_SCHEMA_VERSION = 1;
const DATA_KEYS = ALL_STORAGE_KEYS.filter((key) => key !== STORAGE_KEYS.journal);
const VALID_KEYS = new Set(DATA_KEYS);
const VALID_COLLECTION_KEYS = new Set(COLLECTION_KEYS);
const storageCoordinators = new WeakMap();

function resolveAsyncStorage() {
  const imported = require('@react-native-async-storage/async-storage');
  return imported.default || imported;
}

function validateStorageKey(key, operation) {
  if (typeof key !== 'string' || !VALID_KEYS.has(key)) {
    return failure('INVALID_KEY', operation);
  }
  return null;
}

function validateStorageValue(key, value, operation) {
  if (VALID_COLLECTION_KEYS.has(key)) {
    return validateCollection(value, operation, key);
  }

  if (key === STORAGE_KEYS.metadata) {
    const validation = validateStorageMetadata(value, operation, key);
    if (!validation.ok) return validation;
    if (validation.data.schemaVersion !== STORAGE_SCHEMA_VERSION) {
      return failure('UNSUPPORTED_VERSION', operation, key);
    }
    return validation;
  }

  if (key === STORAGE_KEYS.session) {
    if (value === null) return success(value);
    if (
      typeof value !== 'object' ||
      Array.isArray(value) ||
      typeof value.userId !== 'string' ||
      value.userId.trim().length === 0 ||
      !Number.isSafeInteger(value.authVersion) ||
      value.authVersion < 1 ||
      !isCanonicalUtcTimestamp(value.issuedAt) ||
      (value.lastValidatedAt !== undefined &&
        !isCanonicalUtcTimestamp(value.lastValidatedAt))
    ) {
      return failure('INVALID_VALUE', operation, key);
    }
    return success(value);
  }

  if (key === STORAGE_KEYS.bootstrap) {
    const operationId = value && value.operationId;
    const initialAdministratorId = value && value.initialAdministratorId;
    const completedAt = value && value.completedAt;
    const isObject =
      value !== null && typeof value === 'object' && !Array.isArray(value);
    const isOptionalId =
      operationId === null ||
      (typeof operationId === 'string' && operationId.trim().length > 0);

    if (
      !isObject ||
      !['required', 'complete'].includes(value.state) ||
      !isOptionalId ||
      (value.state === 'complete' &&
        (typeof operationId !== 'string' ||
          typeof initialAdministratorId !== 'string' ||
          initialAdministratorId.trim().length === 0 ||
          !isCanonicalUtcTimestamp(completedAt))) ||
      (value.state === 'required' &&
        ((initialAdministratorId !== undefined &&
          initialAdministratorId !== null) ||
          (completedAt !== undefined && completedAt !== null)))
    ) {
      return failure('INVALID_VALUE', operation, key);
    }
    return success(value);
  }

  return failure('INVALID_KEY', operation, key);
}

function serializeStorageValue(key, value, operation) {
  const serialized = serializeJson(value, operation, key);
  if (!serialized.ok) return serialized;

  const parsed = parseJson(serialized.data, operation, key);
  if (!parsed.ok || !parsed.data.found) {
    return failure('SERIALIZATION_FAILED', operation, key);
  }
  const validation = validateStorageValue(
    key,
    parsed.data.value,
    operation,
  );
  if (!validation.ok) return validation;
  return success({ raw: serialized.data, value: parsed.data.value });
}

const CREDENTIAL_JOURNAL_STATES = new Set([
  'prepared',
  'credential_write_pending',
  'credential_verified',
  'async_write_pending',
  'async_verified',
  'committed',
  'failed_compensated',
  'manual_recovery',
]);

function validateCredentialJournal(value) {
  const expectedFields = [
    'affectedKeys',
    'createdAt',
    'desiredValues',
    'kind',
    'operationId',
    'priorValues',
    'schemaVersion',
    'secureAction',
    'secureKey',
    'state',
    'type',
    'userId',
  ];
  const expectedKeys =
    value.kind === 'registerUser'
      ? [STORAGE_KEYS.session, STORAGE_KEYS.users].sort()
      : value.kind === 'bootstrapAdministrator'
        ? [STORAGE_KEYS.bootstrap, STORAGE_KEYS.users].sort()
        : [];
  if (
    value.type !== 'credential-v1' ||
    Object.keys(value).sort().join('\0') !== expectedFields.join('\0') ||
    !['registerUser', 'bootstrapAdministrator'].includes(value.kind) ||
    !CREDENTIAL_JOURNAL_STATES.has(value.state) ||
    typeof value.userId !== 'string' ||
    value.userId.trim().length === 0 ||
    value.secureAction !== 'create' ||
    value.secureKey !== `${CREDENTIAL_KEY_PREFIX}${value.userId}` ||
    value.affectedKeys.join('\0') !== expectedKeys.join('\0') ||
    value.priorValues === null ||
    typeof value.priorValues !== 'object' ||
    Array.isArray(value.priorValues) ||
    value.desiredValues === null ||
    typeof value.desiredValues !== 'object' ||
    Array.isArray(value.desiredValues)
  ) {
    return false;
  }

  const priorKeys = Object.keys(value.priorValues).sort();
  const desiredKeys = Object.keys(value.desiredValues).sort();
  if (
    priorKeys.join('\0') !== value.affectedKeys.join('\0') ||
    desiredKeys.join('\0') !== value.affectedKeys.join('\0')
  ) {
    return false;
  }

  return value.affectedKeys.every((key) => {
    const prior = value.priorValues[key];
    const desired = value.desiredValues[key];
    if (
      (prior !== null && typeof prior !== 'string') ||
      typeof desired !== 'string'
    ) {
      return false;
    }
    if (prior !== null) {
      const parsedPrior = parseJson(prior, 'validate-journal', key);
      if (
        !parsedPrior.ok ||
        !parsedPrior.data.found ||
        !validateStorageValue(key, parsedPrior.data.value, 'validate-journal')
          .ok
      ) {
        return false;
      }
    }
    const parsedDesired = parseJson(desired, 'validate-journal', key);
    return (
      parsedDesired.ok &&
      parsedDesired.data.found &&
      validateStorageValue(key, parsedDesired.data.value, 'validate-journal')
        .ok
    );
  });
}

function validateJournal(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    value.schemaVersion !== STORAGE_SCHEMA_VERSION ||
    typeof value.operationId !== 'string' ||
    value.operationId.length === 0 ||
    typeof value.kind !== 'string' ||
    value.kind.length === 0 ||
    !isCanonicalUtcTimestamp(value.createdAt) ||
    !Array.isArray(value.affectedKeys) ||
    value.affectedKeys.length < 2 ||
    value.affectedKeys.some((key) => !VALID_KEYS.has(key)) ||
    value.affectedKeys.includes(STORAGE_KEYS.journal) ||
    new Set(value.affectedKeys).size !== value.affectedKeys.length ||
    value.affectedKeys.join('\0') !== [...value.affectedKeys].sort().join('\0') ||
    value.desiredValues === null ||
    typeof value.desiredValues !== 'object' ||
    Array.isArray(value.desiredValues)
  ) {
    return false;
  }

  if (value.type === 'credential-v1') {
    return validateCredentialJournal(value);
  }
  if (value.type !== undefined) return false;
  if (!['prepared', 'committed'].includes(value.state)) return false;

  const desiredKeys = Object.keys(value.desiredValues).sort();
  if (desiredKeys.join('\0') !== value.affectedKeys.join('\0')) return false;

  return desiredKeys.every((key) => {
    const raw = value.desiredValues[key];
    if (typeof raw !== 'string') return false;
    const parsed = parseJson(raw, 'validate-journal', key);
    return (
      parsed.ok &&
      parsed.data.found &&
      validateStorageValue(key, parsed.data.value, 'validate-journal').ok
    );
  });
}

function createStorageFoundation(storage = resolveAsyncStorage(), options = {}) {
  if (
    !storage ||
    typeof storage.getItem !== 'function' ||
    typeof storage.setItem !== 'function' ||
    typeof storage.removeItem !== 'function' ||
    typeof storage.getAllKeys !== 'function'
  ) {
    throw new TypeError('AsyncStorage-compatible methods are required.');
  }

  let coordinator = storageCoordinators.get(storage);
  if (!coordinator) {
    coordinator = new StorageCoordinator();
    storageCoordinators.set(storage, coordinator);
  }
  let initialized = false;
  const credentialStore = options.credentialStore || null;

  async function readRaw(key, operation) {
    try {
      const raw = await storage.getItem(key);
      if (raw !== null && typeof raw !== 'string') {
        throwFailure('INVALID_JSON', operation, key);
      }
      return raw;
    } catch (error) {
      if (error instanceof StorageFailure) throw error;
      throwFailure('STORAGE_READ_FAILED', operation, key);
    }
  }

  async function writeRaw(key, raw, operation) {
    try {
      await storage.setItem(key, raw);
    } catch (_error) {
      throwFailure('STORAGE_WRITE_FAILED', operation, key);
    }
  }

  async function removeRaw(key, operation) {
    try {
      await storage.removeItem(key);
    } catch (_error) {
      throwFailure('STORAGE_WRITE_FAILED', operation, key);
    }
  }

  async function getAllKeys(operation) {
    try {
      const keys = await storage.getAllKeys();
      if (!Array.isArray(keys) || keys.some((key) => typeof key !== 'string')) {
        throwFailure('INTEGRITY_VIOLATION', operation);
      }
      return keys;
    } catch (error) {
      if (error instanceof StorageFailure) throw error;
      throwFailure('STORAGE_READ_FAILED', operation);
    }
  }

  async function readJournal() {
    const raw = await readRaw(STORAGE_KEYS.journal, 'read-journal');
    if (raw === null) return null;

    const parsed = parseJson(raw, 'read-journal', STORAGE_KEYS.journal);
    if (!parsed.ok || !parsed.data.found || !validateJournal(parsed.data.value)) {
      throwFailure('INTEGRITY_VIOLATION', 'read-journal', STORAGE_KEYS.journal);
    }
    return parsed.data.value;
  }

  function incompleteJournalResult(operation, key) {
    return failure('INCOMPLETE_OPERATION', operation, key);
  }

  function manualRecoveryResult(operation) {
    return failure(
      'MANUAL_RECOVERY_REQUIRED',
      operation,
      STORAGE_KEYS.journal,
    );
  }

  async function readJournalCredential(intent, operation) {
    if (!credentialStore || typeof credentialStore.read !== 'function') {
      return { ok: false };
    }
    let result;
    try {
      result = await credentialStore.read(intent.userId);
    } catch (_error) {
      return { ok: false };
    }
    if (!result || result.ok !== true) return { ok: false };
    if (!result.found) return { ok: true, found: false, credential: null };
    if (
      !validateCredential(result.credential, intent.userId, intent.operationId)
    ) {
      return { ok: true, found: true, valid: false, credential: null };
    }
    return {
      ok: true,
      found: true,
      valid: true,
      credential: result.credential,
      operation,
    };
  }

  async function writeCredentialJournalState(intent, state) {
    const updated = { ...intent, state };
    try {
      await writeRaw(
        STORAGE_KEYS.journal,
        JSON.stringify(updated),
        'update-credential-journal',
      );
    } catch (_error) {
      try {
        const persisted = await readJournal();
        if (
          persisted &&
          persisted.type === 'credential-v1' &&
          persisted.operationId === intent.operationId &&
          persisted.state === state
        ) {
          return { ok: true, journal: persisted };
        }
      } catch (_readError) {
        return { ok: false };
      }
      return { ok: false };
    }

    try {
      const persisted = await readJournal();
      if (
        !persisted ||
        persisted.type !== 'credential-v1' ||
        persisted.operationId !== intent.operationId ||
        persisted.state !== state
      ) {
        return { ok: false };
      }
      return { ok: true, journal: persisted };
    } catch (_error) {
      return { ok: false };
    }
  }

  async function clearCredentialJournal(intent, operation) {
    try {
      await removeRaw(STORAGE_KEYS.journal, 'clear-credential-journal');
      const current = await readJournal();
      if (current) return incompleteJournalResult(operation, STORAGE_KEYS.journal);
      return success({ operationId: intent.operationId, reconciled: true });
    } catch (_error) {
      return incompleteJournalResult(operation, STORAGE_KEYS.journal);
    }
  }

  async function credentialJournalRecovery(intent) {
    const operation = 'reconcile-credential-operation';
    const secure = await readJournalCredential(intent, operation);
    if (!secure.ok) return manualRecoveryResult(operation);
    if (intent.state === 'manual_recovery') {
      return manualRecoveryResult(operation);
    }

    const currentValues = {};
    for (const key of intent.affectedKeys) {
      try {
        currentValues[key] = await readRaw(key, operation);
      } catch (_error) {
        return incompleteJournalResult(operation, key);
      }
    }
    const priorMatches = intent.affectedKeys.every(
      (key) => currentValues[key] === intent.priorValues[key],
    );
    const desiredMatches = intent.affectedKeys.every(
      (key) => currentValues[key] === intent.desiredValues[key],
    );

    async function compensateIfSafe() {
      if (!priorMatches || secure.found) {
        await writeCredentialJournalState(intent, 'manual_recovery');
        return manualRecoveryResult(operation);
      }
      const marked = await writeCredentialJournalState(
        intent,
        'failed_compensated',
      );
      if (!marked.ok) {
        return incompleteJournalResult(operation, STORAGE_KEYS.journal);
      }
      return clearCredentialJournal(marked.journal, operation);
    }

    if (intent.state === 'prepared') return compensateIfSafe();

    if (intent.state === 'credential_write_pending') {
      if (!secure.found) return compensateIfSafe();
      if (!secure.valid) {
        await writeCredentialJournalState(intent, 'manual_recovery');
        return manualRecoveryResult(operation);
      }
      const marked = await writeCredentialJournalState(
        intent,
        'credential_verified',
      );
      if (!marked.ok) {
        return incompleteJournalResult(operation, STORAGE_KEYS.journal);
      }
      return credentialJournalRecovery(marked.journal);
    }

    if (intent.state === 'failed_compensated') {
      if (!priorMatches || secure.found) {
        await writeCredentialJournalState(intent, 'manual_recovery');
        return manualRecoveryResult(operation);
      }
      return clearCredentialJournal(intent, operation);
    }

    if (!secure.found || !secure.valid) {
      await writeCredentialJournalState(intent, 'manual_recovery');
      return manualRecoveryResult(operation);
    }

    if (intent.state === 'credential_verified') {
      const marked = await writeCredentialJournalState(
        intent,
        'async_write_pending',
      );
      if (!marked.ok) {
        return incompleteJournalResult(operation, STORAGE_KEYS.journal);
      }
      return credentialJournalRecovery(marked.journal);
    }

    if (
      intent.state === 'async_write_pending' ||
      intent.state === 'async_verified' ||
      intent.state === 'committed'
    ) {
      const allKnown = intent.affectedKeys.every(
        (key) =>
          currentValues[key] === intent.priorValues[key] ||
          currentValues[key] === intent.desiredValues[key],
      );
      if (!allKnown) {
        await writeCredentialJournalState(intent, 'manual_recovery');
        return manualRecoveryResult(operation);
      }

      if (!desiredMatches) {
        for (const key of intent.affectedKeys) {
          try {
            await writeRaw(
              key,
              intent.desiredValues[key],
              'replay-credential-operation',
            );
            if (
              (await readRaw(key, 'verify-credential-operation')) !==
              intent.desiredValues[key]
            ) {
              return incompleteJournalResult(operation, key);
            }
          } catch (_error) {
            return incompleteJournalResult(operation, key);
          }
        }
      }

      if (intent.state === 'async_write_pending') {
        const marked = await writeCredentialJournalState(
          intent,
          'async_verified',
        );
        if (!marked.ok) {
          return incompleteJournalResult(operation, STORAGE_KEYS.journal);
        }
        return credentialJournalRecovery(marked.journal);
      }
      if (intent.state === 'async_verified') {
        const marked = await writeCredentialJournalState(intent, 'committed');
        if (!marked.ok) {
          return incompleteJournalResult(operation, STORAGE_KEYS.journal);
        }
        return credentialJournalRecovery(marked.journal);
      }
      return clearCredentialJournal(intent, operation);
    }

    await writeCredentialJournalState(intent, 'manual_recovery');
    return manualRecoveryResult(operation);
  }

  async function reconcileJournalWithExclusiveGate() {
    let observedJournal;
    try {
      observedJournal = await coordinator.withKeys(
        [STORAGE_KEYS.journal],
        readJournal,
      );
    } catch (error) {
      return resultFromException(
        error,
        'reconcile-journal',
        STORAGE_KEYS.journal,
        'STORAGE_READ_FAILED',
      );
    }

    if (!observedJournal) return success({ reconciled: false });

    const lockKeys = [
      STORAGE_KEYS.journal,
      ...observedJournal.affectedKeys,
    ];
    if (observedJournal.type === 'credential-v1') {
      lockKeys.push(`secure:${observedJournal.secureKey}`);
    }

    return coordinator.withKeys(lockKeys, async () => {
        let currentJournal;
        try {
          currentJournal = await readJournal();
        } catch (_error) {
          return failure(
            'INTEGRITY_VIOLATION',
            'reconcile-journal',
            STORAGE_KEYS.journal,
          );
        }

        if (!currentJournal) return success({ reconciled: false });
        if (currentJournal.operationId !== observedJournal.operationId) {
          return failure(
            'INTEGRITY_VIOLATION',
            'reconcile-journal',
            STORAGE_KEYS.journal,
          );
        }

        if (currentJournal.type === 'credential-v1') {
          return credentialJournalRecovery(currentJournal);
        }

        let needsReplay = currentJournal.state === 'prepared';
        if (!needsReplay) {
          for (const key of currentJournal.affectedKeys) {
            try {
              const actual = await readRaw(key, 'verify-journal');
              if (actual !== currentJournal.desiredValues[key]) {
                needsReplay = true;
                break;
              }
            } catch (_error) {
              return incompleteJournalResult('reconcile-journal', key);
            }
          }
        }

        if (needsReplay) {
          for (const key of currentJournal.affectedKeys) {
            try {
              await writeRaw(
                key,
                currentJournal.desiredValues[key],
                'replay-journal',
              );
              const actual = await readRaw(key, 'verify-journal');
              if (actual !== currentJournal.desiredValues[key]) {
                return incompleteJournalResult('reconcile-journal', key);
              }
            } catch (_error) {
              return incompleteJournalResult('reconcile-journal', key);
            }
          }
        }

        if (currentJournal.state !== 'committed') {
          const committed = { ...currentJournal, state: 'committed' };
          try {
            await writeRaw(
              STORAGE_KEYS.journal,
              JSON.stringify(committed),
              'commit-journal',
            );
          } catch (_error) {
            return incompleteJournalResult(
              'reconcile-journal',
              STORAGE_KEYS.journal,
            );
          }
        }

        try {
          await removeRaw(STORAGE_KEYS.journal, 'clear-journal');
        } catch (_error) {
          return incompleteJournalResult(
            'reconcile-journal',
            STORAGE_KEYS.journal,
          );
        }

        return success({ reconciled: true });
      });
  }

  async function reconcileJournal() {
    try {
      const releaseGate = await coordinator.acquireExclusive();
      try {
        return await reconcileJournalWithExclusiveGate();
      } finally {
        releaseGate();
      }
    } catch (error) {
      return resultFromException(
        error,
        'reconcile-journal',
        STORAGE_KEYS.journal,
        'INTEGRITY_VIOLATION',
      );
    }
  }

  async function runShared(keys, operation, callback) {
    if (!initialized) {
      return failure('STORAGE_NOT_INITIALIZED', operation);
    }

    while (true) {
      let releaseGate;
      try {
        releaseGate = await coordinator.acquireShared();
        const pendingJournal = await coordinator.withKeys(
          [STORAGE_KEYS.journal],
          readJournal,
        );
        if (pendingJournal) {
          releaseGate();
          releaseGate = null;
          const recovery = await reconcileJournal();
          if (!recovery.ok) return recovery;
          continue;
        }
        return await coordinator.withKeys(keys, callback);
      } catch (error) {
        return resultFromException(
          error,
          operation,
          keys.length === 1 ? keys[0] : null,
          operation.startsWith('read') ? 'STORAGE_READ_FAILED' : 'STORAGE_WRITE_FAILED',
        );
      } finally {
        if (releaseGate) releaseGate();
      }
    }
  }

  async function initializeStorage() {
    try {
      const releaseGate = await coordinator.acquireExclusive();
      try {
        while (true) {
          const recovery = await reconcileJournalWithExclusiveGate();
          if (!recovery.ok) return recovery;

          const firstKeys = await getAllKeys('initialize-storage');
          const lockKeys = [
            ...ALL_STORAGE_KEYS,
            ...firstKeys.filter((key) => key.startsWith(STORAGE_NAMESPACE)),
          ];

          const outcome = await coordinator.withKeys(lockKeys, async () => {
            const journal = await readJournal();
            if (journal) return { retryRecovery: true };

            const currentKeys = await getAllKeys('initialize-storage');
            const metadataRaw = await readRaw(
              STORAGE_KEYS.metadata,
              'read-metadata',
            );

            if (metadataRaw === null) {
              const existingDataKeys = currentKeys.filter(
                (key) =>
                  key.startsWith(STORAGE_NAMESPACE) &&
                  key !== STORAGE_KEYS.metadata,
              );
              if (existingDataKeys.length > 0) {
                return {
                  retryRecovery: false,
                  result: failure(
                    'INTEGRITY_VIOLATION',
                    'initialize-storage',
                    STORAGE_KEYS.metadata,
                  ),
                };
              }

              const now = new Date().toISOString();
              const metadata = {
                schemaVersion: STORAGE_SCHEMA_VERSION,
                createdAt: now,
                updatedAt: now,
                migrationStatus: 'complete',
              };
              const serialized = serializeJson(
                metadata,
                'initialize-storage',
                STORAGE_KEYS.metadata,
              );
              if (!serialized.ok) {
                return { retryRecovery: false, result: serialized };
              }
              await writeRaw(
                STORAGE_KEYS.metadata,
                serialized.data,
                'initialize-storage',
              );
              initialized = true;
              return { retryRecovery: false, result: success(metadata) };
            }

            const parsed = parseJson(
              metadataRaw,
              'read-metadata',
              STORAGE_KEYS.metadata,
            );
            if (!parsed.ok) {
              return { retryRecovery: false, result: parsed };
            }
            const validation = validateStorageValue(
              STORAGE_KEYS.metadata,
              parsed.data.value,
              'read-metadata',
            );
            if (!validation.ok) {
              return { retryRecovery: false, result: validation };
            }

            for (const key of COLLECTION_KEYS) {
              const raw = await readRaw(key, 'validate-collection');
              if (raw === null) continue;

              const parsedCollection = parseJson(
                raw,
                'validate-collection',
                key,
              );
              if (!parsedCollection.ok) {
                return { retryRecovery: false, result: parsedCollection };
              }
              const collectionValidation = validateStorageValue(
                key,
                parsedCollection.data.value,
                'validate-collection',
              );
              if (!collectionValidation.ok) {
                return {
                  retryRecovery: false,
                  result: collectionValidation,
                };
              }
            }

            for (const key of [STORAGE_KEYS.session, STORAGE_KEYS.bootstrap]) {
              const raw = await readRaw(key, 'validate-singleton');
              const parsedSingleton = parseJson(raw, 'validate-singleton', key);
              if (!parsedSingleton.ok) {
                return { retryRecovery: false, result: parsedSingleton };
              }
              if (parsedSingleton.data.found) {
                const singletonValidation = validateStorageValue(
                  key,
                  parsedSingleton.data.value,
                  'validate-singleton',
                );
                if (!singletonValidation.ok) {
                  return {
                    retryRecovery: false,
                    result: singletonValidation,
                  };
                }
              }
            }

            initialized = true;
            return { retryRecovery: false, result: success(validation.data) };
          });

          if (outcome.retryRecovery) continue;
          return outcome.result;
        }
      } finally {
        releaseGate();
      }
    } catch (error) {
      return resultFromException(
        error,
        'initialize-storage',
        STORAGE_KEYS.metadata,
        'STORAGE_READ_FAILED',
      );
    }
  }

  async function readValue(key) {
    const invalidKey = validateStorageKey(key, 'read');
    if (invalidKey) return invalidKey;
    return runShared([key], 'read', async () => {
      const raw = await readRaw(key, 'read');
      const parsed = parseJson(raw, 'read', key);
      if (!parsed.ok) throw new StorageFailure(parsed);
      if (parsed.data.found) {
        const validation = validateStorageValue(
          key,
          parsed.data.value,
          'read',
        );
        if (!validation.ok) throw new StorageFailure(validation);
      }
      return success(parsed.data);
    });
  }

  async function writeValue(key, value) {
    const invalidKey = validateStorageKey(key, 'write');
    if (invalidKey) return invalidKey;
    const serialized = serializeStorageValue(key, value, 'write');
    if (!serialized.ok) return serialized;
    return runShared([key], 'write', async () => {
      await writeRaw(key, serialized.data.raw, 'write');
      return success({ saved: true });
    });
  }

  async function removeValue(key) {
    const invalidKey = validateStorageKey(key, 'remove');
    if (invalidKey) return invalidKey;
    return runShared([key], 'remove', async () => {
      await removeRaw(key, 'remove');
      return success({ removed: true });
    });
  }

  async function readCollection(key) {
    if (!VALID_COLLECTION_KEYS.has(key)) {
      return failure('INVALID_KEY', 'read-collection');
    }
    return runShared([key], 'read-collection', async () => {
      const raw = await readRaw(key, 'read-collection');
      const parsed = parseJson(raw, 'read-collection', key);
      if (!parsed.ok) throw new StorageFailure(parsed);
      if (!parsed.data.found) return success(parsed.data);

      const validation = validateCollection(
        parsed.data.value,
        'read-collection',
        key,
      );
      if (!validation.ok) throw new StorageFailure(validation);
      return success({ found: true, value: validation.data });
    });
  }

  async function saveCollection(key, collection) {
    if (!VALID_COLLECTION_KEYS.has(key)) {
      return failure('INVALID_KEY', 'save-collection');
    }
    const validation = validateCollection(collection, 'save-collection', key);
    if (!validation.ok) return validation;
    const serialized = serializeJson(collection, 'save-collection', key);
    if (!serialized.ok) return serialized;

    return runShared([key], 'save-collection', async () => {
      await writeRaw(key, serialized.data, 'save-collection');
      return success({ saved: true });
    });
  }

  async function mutateCollection(key, mutation) {
    if (!VALID_COLLECTION_KEYS.has(key)) {
      return failure('INVALID_KEY', 'mutate-collection');
    }
    if (typeof mutation !== 'function') {
      return failure('INVALID_VALUE', 'mutate-collection', key);
    }

    return runShared([key], 'mutate-collection', async () => {
      const raw = await readRaw(key, 'mutate-collection');
      const parsed = parseJson(raw, 'mutate-collection', key);
      if (!parsed.ok) throw new StorageFailure(parsed);

      let workingCollection = [];
      if (parsed.data.found) {
        const currentValidation = validateStorageValue(
          key,
          parsed.data.value,
          'mutate-collection',
        );
        if (!currentValidation.ok) throw new StorageFailure(currentValidation);
        workingCollection = currentValidation.data;
      }

      let updatedCollection;
      try {
        updatedCollection = await mutation(workingCollection, {
          found: parsed.data.found,
        });
      } catch (error) {
        return resultFromException(
          error,
          'mutate-collection',
          key,
          'INVALID_VALUE',
        );
      }

      const serialized = serializeStorageValue(
        key,
        updatedCollection,
        'mutate-collection',
      );
      if (!serialized.ok) return serialized;

      await writeRaw(key, serialized.data.raw, 'mutate-collection');
      return success({
        found: true,
        saved: true,
        value: serialized.data.value,
      });
    });
  }

  async function readValues(keys) {
    if (
      !Array.isArray(keys) ||
      keys.length === 0 ||
      keys.some((key) => validateStorageKey(key, 'read-values'))
    ) {
      return failure('INVALID_KEY', 'read-values');
    }

    const uniqueKeys = [...new Set(keys)];
    return runShared(uniqueKeys, 'read-values', async () => {
      const values = {};
      for (const key of uniqueKeys) {
        const raw = await readRaw(key, 'read-values');
        const parsed = parseJson(raw, 'read-values', key);
        if (!parsed.ok) throw new StorageFailure(parsed);
        if (parsed.data.found) {
          const validation = validateStorageValue(
            key,
            parsed.data.value,
            'read-values',
          );
          if (!validation.ok) throw new StorageFailure(validation);
        }
        values[key] = parsed.data;
      }
      return success(values);
    });
  }

  async function runJournaledOperation({
    operationId,
    kind,
    keys,
    prepare,
  } = {}) {
    if (
      !initialized ||
      typeof operationId !== 'string' ||
      operationId.length === 0 ||
      typeof kind !== 'string' ||
      kind.length === 0 ||
      !Array.isArray(keys) ||
      typeof prepare !== 'function'
    ) {
      return failure(
        initialized ? 'INVALID_VALUE' : 'STORAGE_NOT_INITIALIZED',
        'journaled-operation',
      );
    }

    const affectedKeys = [...new Set(keys)].sort();
    if (
      affectedKeys.length < 2 ||
      affectedKeys.some((key) => validateStorageKey(key, 'journaled-operation'))
    ) {
      return failure('INVALID_VALUE', 'journaled-operation');
    }

    try {
      const releaseGate = await coordinator.acquireExclusive();
      try {
        const recovery = await reconcileJournalWithExclusiveGate();
        if (!recovery.ok) return recovery;

        return await coordinator.withKeys(
          [STORAGE_KEYS.journal, ...affectedKeys],
          async () => {
            let existingJournal;
            try {
              existingJournal = await readJournal();
            } catch (error) {
              return resultFromException(
                error,
                'journaled-operation',
                STORAGE_KEYS.journal,
                'INTEGRITY_VIOLATION',
              );
            }
            if (existingJournal) {
              return failure(
                'INTEGRITY_VIOLATION',
                'journaled-operation',
                STORAGE_KEYS.journal,
              );
            }

            const currentValues = {};
            for (const key of affectedKeys) {
              const raw = await readRaw(key, 'prepare-journaled-operation');
              const parsed = parseJson(
                raw,
                'prepare-journaled-operation',
                key,
              );
              if (!parsed.ok) return parsed;
              if (parsed.data.found) {
                const validation = validateStorageValue(
                  key,
                  parsed.data.value,
                  'prepare-journaled-operation',
                );
                if (!validation.ok) return validation;
              }
              currentValues[key] = parsed.data;
            }

            let changes;
            try {
              changes = await prepare(currentValues);
            } catch (error) {
              return resultFromException(
                error,
                'journaled-operation',
                null,
                'INVALID_VALUE',
              );
            }
            if (
              changes === null ||
              typeof changes !== 'object' ||
              Array.isArray(changes)
            ) {
              return failure('INVALID_VALUE', 'journaled-operation');
            }
            const changeKeys = Object.keys(changes).sort();
            if (changeKeys.join('\0') !== affectedKeys.join('\0')) {
              return failure('INVALID_VALUE', 'journaled-operation');
            }

            const desiredValues = {};
            for (const key of affectedKeys) {
              const serialized = serializeStorageValue(
                key,
                changes[key],
                'journaled-operation',
              );
              if (!serialized.ok) return serialized;
              desiredValues[key] = serialized.data.raw;
            }

            const intent = {
              schemaVersion: STORAGE_SCHEMA_VERSION,
              operationId,
              kind,
              state: 'prepared',
              affectedKeys,
              desiredValues,
              createdAt: new Date().toISOString(),
            };
            const serializedIntent = JSON.stringify(intent);
            try {
              await writeRaw(
                STORAGE_KEYS.journal,
                serializedIntent,
                'prepare-journal',
              );
            } catch (_error) {
              try {
                const persistedIntent = await readJournal();
                if (persistedIntent?.operationId === operationId) {
                  return incompleteJournalResult(
                    'journaled-operation',
                    STORAGE_KEYS.journal,
                  );
                }
                return failure(
                  'STORAGE_WRITE_FAILED',
                  'prepare-journal',
                  STORAGE_KEYS.journal,
                );
              } catch (_readError) {
                return failure(
                  'INTEGRITY_VIOLATION',
                  'journaled-operation',
                  STORAGE_KEYS.journal,
                );
              }
            }

            for (const key of affectedKeys) {
              try {
                await writeRaw(
                  key,
                  desiredValues[key],
                  'write-journaled-value',
                );
                const actual = await readRaw(key, 'verify-journaled-value');
                if (actual !== desiredValues[key]) {
                  return incompleteJournalResult('journaled-operation', key);
                }
              } catch (_error) {
                return incompleteJournalResult('journaled-operation', key);
              }
            }

            const committed = { ...intent, state: 'committed' };
            try {
              await writeRaw(
                STORAGE_KEYS.journal,
                JSON.stringify(committed),
                'commit-journal',
              );
            } catch (_error) {
              return incompleteJournalResult(
                'journaled-operation',
                STORAGE_KEYS.journal,
              );
            }

            try {
              await removeRaw(STORAGE_KEYS.journal, 'clear-journal');
            } catch (_error) {
              return incompleteJournalResult(
                'journaled-operation',
                STORAGE_KEYS.journal,
              );
            }

            return success({ operationId, committed: true });
          },
        );
      } finally {
        releaseGate();
      }
    } catch (error) {
      return resultFromException(
        error,
        'journaled-operation',
        STORAGE_KEYS.journal,
        'INTEGRITY_VIOLATION',
      );
    }
  }

  async function runCredentialOperation({
    operationId,
    kind,
    userId,
    credential,
    keys,
    prepare,
  } = {}) {
    const operation = 'credential-operation';
    const affectedKeys = Array.isArray(keys) ? [...new Set(keys)].sort() : [];
    const expectedKeys =
      kind === 'registerUser'
        ? [STORAGE_KEYS.session, STORAGE_KEYS.users].sort()
        : kind === 'bootstrapAdministrator'
          ? [STORAGE_KEYS.bootstrap, STORAGE_KEYS.users].sort()
          : [];
    if (
      !initialized ||
      typeof operationId !== 'string' ||
      operationId.trim().length === 0 ||
      !expectedKeys.length ||
      affectedKeys.join('\0') !== expectedKeys.join('\0') ||
      typeof userId !== 'string' ||
      userId.trim().length === 0 ||
      typeof prepare !== 'function' ||
      !validateCredential(credential, userId, operationId)
    ) {
      return failure(
        initialized ? 'INVALID_VALUE' : 'STORAGE_NOT_INITIALIZED',
        operation,
      );
    }
    if (
      !credentialStore ||
      typeof credentialStore.read !== 'function' ||
      typeof credentialStore.create !== 'function'
    ) {
      return failure('CREDENTIAL_STORE_UNAVAILABLE', operation);
    }

    const secureKey = `${CREDENTIAL_KEY_PREFIX}${userId}`;
    try {
      const releaseGate = await coordinator.acquireExclusive();
      let prepared = false;
      try {
        const recovery = await reconcileJournalWithExclusiveGate();
        if (!recovery.ok) return recovery;

        const result = await coordinator.withKeys(
          [
            STORAGE_KEYS.journal,
            ...affectedKeys,
            `secure:${secureKey}`,
          ],
          async () => {
            let existingJournal;
            try {
              existingJournal = await readJournal();
            } catch (_error) {
              return failure(
                'INTEGRITY_VIOLATION',
                operation,
                STORAGE_KEYS.journal,
              );
            }
            if (existingJournal) {
              return failure(
                'INTEGRITY_VIOLATION',
                operation,
                STORAGE_KEYS.journal,
              );
            }

            const existingCredential = await credentialStore.read(userId);
            if (!existingCredential.ok) {
              return failure(
                'CREDENTIAL_STORE_UNAVAILABLE',
                operation,
                secureKey,
              );
            }
            if (existingCredential.found) {
              return failure('CONFLICT', operation, secureKey);
            }

            const priorValues = {};
            const currentValues = {};
            for (const key of affectedKeys) {
              let raw;
              try {
                raw = await readRaw(key, operation);
              } catch (error) {
                return resultFromException(
                  error,
                  operation,
                  key,
                  'STORAGE_READ_FAILED',
                );
              }
              const parsed = parseJson(raw, operation, key);
              if (!parsed.ok) return parsed;
              if (parsed.data.found) {
                const valid = validateStorageValue(
                  key,
                  parsed.data.value,
                  operation,
                );
                if (!valid.ok) return valid;
              }
              priorValues[key] = raw;
              currentValues[key] = parsed.data;
            }

            let desiredValues;
            try {
              desiredValues = await prepare(currentValues);
            } catch (error) {
              return resultFromException(error, operation, null, 'INVALID_VALUE');
            }
            if (
              desiredValues === null ||
              typeof desiredValues !== 'object' ||
              Array.isArray(desiredValues) ||
              Object.keys(desiredValues).sort().join('\0') !==
                affectedKeys.join('\0')
            ) {
              return failure('INVALID_VALUE', operation);
            }

            const serializedDesired = {};
            for (const key of affectedKeys) {
              const serialized = serializeStorageValue(
                key,
                desiredValues[key],
                operation,
              );
              if (!serialized.ok) return serialized;
              serializedDesired[key] = serialized.data.raw;
            }

            const intent = {
              type: 'credential-v1',
              schemaVersion: STORAGE_SCHEMA_VERSION,
              operationId,
              kind,
              state: 'prepared',
              affectedKeys,
              priorValues,
              desiredValues: serializedDesired,
              secureAction: 'create',
              userId,
              secureKey,
              createdAt: new Date().toISOString(),
            };
            try {
              await writeRaw(
                STORAGE_KEYS.journal,
                JSON.stringify(intent),
                'prepare-credential-journal',
              );
            } catch (_error) {
              try {
                const persisted = await readJournal();
                if (
                  persisted &&
                  persisted.type === 'credential-v1' &&
                  persisted.operationId === operationId
                ) {
                  return incompleteJournalResult(
                    operation,
                    STORAGE_KEYS.journal,
                  );
                }
                return failure(
                  'STORAGE_WRITE_FAILED',
                  operation,
                  STORAGE_KEYS.journal,
                );
              } catch (_readError) {
                return failure(
                  'INTEGRITY_VIOLATION',
                  operation,
                  STORAGE_KEYS.journal,
                );
              }
            }

            let persistedIntent;
            try {
              persistedIntent = await readJournal();
            } catch (_error) {
              return incompleteJournalResult(operation, STORAGE_KEYS.journal);
            }
            if (
              !persistedIntent ||
              persistedIntent.type !== 'credential-v1' ||
              persistedIntent.operationId !== operationId ||
              persistedIntent.state !== 'prepared'
            ) {
              return incompleteJournalResult(operation, STORAGE_KEYS.journal);
            }

            const pending = await writeCredentialJournalState(
              persistedIntent,
              'credential_write_pending',
            );
            if (!pending.ok) {
              return incompleteJournalResult(operation, STORAGE_KEYS.journal);
            }
            prepared = true;

            let created;
            try {
              created = await credentialStore.create(userId, credential);
            } catch (_error) {
              return incompleteJournalResult(operation, STORAGE_KEYS.journal);
            }
            if (!created || created.ok !== true) {
              return incompleteJournalResult(operation, STORAGE_KEYS.journal);
            }
            return success({ operationId, prepared: true });
          },
        );
        if (!result.ok || !prepared) return result;

        const reconciled = await reconcileJournalWithExclusiveGate();
        if (!reconciled.ok) return reconciled;
        return success({ operationId, committed: true });
      } finally {
        releaseGate();
      }
    } catch (error) {
      return resultFromException(
        error,
        operation,
        STORAGE_KEYS.journal,
        'INTEGRITY_VIOLATION',
      );
    }
  }

  return {
    initializeStorage,
    mutateCollection,
    readCollection,
    readValue,
    readValues,
    reconcileJournal,
    removeValue,
    runCredentialOperation,
    runJournaledOperation,
    saveCollection,
    writeValue,
  };
}

let defaultFoundation;

function getDefaultFoundation() {
  if (!defaultFoundation) {
    defaultFoundation = createStorageFoundation(undefined, {
      credentialStore: createPlatformSecureCredentialStore(),
    });
  }
  return defaultFoundation;
}

const defaultMethods = [
  'initializeStorage',
  'mutateCollection',
  'readCollection',
  'readValue',
  'readValues',
  'reconcileJournal',
  'removeValue',
  'runCredentialOperation',
  'runJournaledOperation',
  'saveCollection',
  'writeValue',
];

const defaultExports = {};
for (const method of defaultMethods) {
  defaultExports[method] = (...args) => getDefaultFoundation()[method](...args);
}

module.exports = {
  STORAGE_SCHEMA_VERSION,
  createStorageFoundation,
  ...defaultExports,
};
