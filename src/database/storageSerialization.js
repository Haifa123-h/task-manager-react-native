const { failure, success } = require('./storageErrors');

function isPlainObject(value) {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertJsonValue(value, ancestors) {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Invalid JSON number');
    return;
  }

  if (typeof value !== 'object') {
    throw new TypeError('Unsupported JSON value');
  }

  if (ancestors.has(value)) throw new TypeError('Cyclic JSON value');
  ancestors.add(value);

  if (Array.isArray(value)) {
    if (
      Object.getOwnPropertySymbols(value).length > 0 ||
      Object.getOwnPropertyNames(value).length !== value.length + 1
    ) {
      throw new TypeError('Unsupported JSON array properties');
    }
    for (let index = 0; index < value.length; index += 1) {
      if (!Object.prototype.hasOwnProperty.call(value, index)) {
        throw new TypeError('Sparse JSON array');
      }
      assertJsonValue(value[index], ancestors);
    }
  } else {
    const propertyNames = Object.getOwnPropertyNames(value);
    if (
      !isPlainObject(value) ||
      Object.getOwnPropertySymbols(value).length > 0 ||
      propertyNames.length !== Object.keys(value).length
    ) {
      throw new TypeError('Unsupported JSON object');
    }
    for (const key of Object.keys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new TypeError('JSON object accessors are not supported');
      }
      assertJsonValue(descriptor.value, ancestors);
    }
  }

  ancestors.delete(value);
}

function serializeJson(value, operation, key) {
  try {
    assertJsonValue(value, new Set());
    const serialized = JSON.stringify(value);
    if (typeof serialized !== 'string') {
      return failure('SERIALIZATION_FAILED', operation, key);
    }
    return success(serialized);
  } catch (_error) {
    return failure('SERIALIZATION_FAILED', operation, key);
  }
}

function parseJson(raw, operation, key) {
  if (raw === null) return success({ found: false, value: null });
  if (typeof raw !== 'string') return failure('INVALID_JSON', operation, key);

  try {
    return success({ found: true, value: JSON.parse(raw) });
  } catch (_error) {
    return failure('INVALID_JSON', operation, key);
  }
}

function validateCollection(value, operation, key) {
  if (!Array.isArray(value)) {
    return failure('INVALID_COLLECTION', operation, key);
  }
  return success(value);
}

function isCanonicalUtcTimestamp(value) {
  if (typeof value !== 'string' || !value.endsWith('Z')) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
}

function validateStorageMetadata(value, operation, key) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !Number.isSafeInteger(value.schemaVersion) ||
    value.schemaVersion < 1 ||
    !isCanonicalUtcTimestamp(value.createdAt) ||
    !isCanonicalUtcTimestamp(value.updatedAt) ||
    typeof value.migrationStatus !== 'string' ||
    value.migrationStatus.trim().length === 0
  ) {
    return failure('INVALID_METADATA', operation, key);
  }
  return success(value);
}

module.exports = {
  isCanonicalUtcTimestamp,
  parseJson,
  serializeJson,
  validateCollection,
  validateStorageMetadata,
};
