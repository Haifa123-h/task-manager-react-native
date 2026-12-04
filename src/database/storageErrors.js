const STORAGE_ERROR_CODES = Object.freeze({
  STORAGE_READ_FAILED: 'STORAGE_READ_FAILED',
  STORAGE_WRITE_FAILED: 'STORAGE_WRITE_FAILED',
  INVALID_RECORD: 'INVALID_RECORD',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INVALID_JSON: 'INVALID_JSON',
  INVALID_COLLECTION: 'INVALID_COLLECTION',
  INVALID_METADATA: 'INVALID_METADATA',
  UNSUPPORTED_VERSION: 'UNSUPPORTED_VERSION',
  INTEGRITY_VIOLATION: 'INTEGRITY_VIOLATION',
  INCOMPLETE_OPERATION: 'INCOMPLETE_OPERATION',
  SERIALIZATION_FAILED: 'SERIALIZATION_FAILED',
  INVALID_VALUE: 'INVALID_VALUE',
  INVALID_KEY: 'INVALID_KEY',
  STORAGE_NOT_INITIALIZED: 'STORAGE_NOT_INITIALIZED',
  CREDENTIAL_STORE_UNAVAILABLE: 'CREDENTIAL_STORE_UNAVAILABLE',
  MANUAL_RECOVERY_REQUIRED: 'MANUAL_RECOVERY_REQUIRED',
});

const ERROR_MESSAGES = Object.freeze({
  STORAGE_READ_FAILED: 'Storage read failed.',
  STORAGE_WRITE_FAILED: 'Storage write failed.',
  INVALID_RECORD: 'Entity record is invalid.',
  NOT_FOUND: 'Entity was not found.',
  CONFLICT: 'Entity conflicts with existing data.',
  INVALID_JSON: 'Stored data is not valid JSON.',
  INVALID_COLLECTION: 'Stored collection must be a JSON array.',
  INVALID_METADATA: 'Storage metadata is missing required fields or has invalid values.',
  UNSUPPORTED_VERSION: 'The storage schema version is not supported.',
  INTEGRITY_VIOLATION: 'Storage state is inconsistent and requires recovery.',
  INCOMPLETE_OPERATION: 'The storage operation is incomplete and requires reconciliation.',
  SERIALIZATION_FAILED: 'The value cannot be safely serialized as JSON.',
  INVALID_VALUE: 'The storage value is invalid.',
  INVALID_KEY: 'The storage key is not supported.',
  STORAGE_NOT_INITIALIZED: 'Storage must be initialized before it can be accessed.',
  CREDENTIAL_STORE_UNAVAILABLE: 'Secure credential storage is unavailable.',
  MANUAL_RECOVERY_REQUIRED: 'Authentication storage requires manual recovery.',
});

function success(data) {
  return { ok: true, data, error: null };
}

function failure(code, operation, key, fieldErrors) {
  const error = {
    code,
    message: ERROR_MESSAGES[code] || 'Storage operation failed.',
    operation,
  };
  if (key) error.key = key;
  if (
    fieldErrors &&
    typeof fieldErrors === 'object' &&
    Object.keys(fieldErrors).length > 0
  ) {
    error.fieldErrors = fieldErrors;
  }
  return { ok: false, data: null, error };
}

class StorageFailure extends Error {
  constructor(result) {
    super(result.error.message);
    this.name = 'StorageFailure';
    this.result = result;
  }
}

function throwFailure(code, operation, key) {
  throw new StorageFailure(failure(code, operation, key));
}

function resultFromException(error, operation, key, fallbackCode) {
  if (error instanceof StorageFailure) return error.result;
  return failure(fallbackCode, operation, key);
}

module.exports = {
  STORAGE_ERROR_CODES,
  StorageFailure,
  failure,
  resultFromException,
  success,
  throwFailure,
};
