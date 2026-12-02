const { STORAGE_KEYS } = require('../constants/storageKeys');
const { failure, success } = require('./storageErrors');
const {
  isCanonicalUtcTimestamp,
  validateCollection,
} = require('./storageSerialization');

const BASE64URL_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function codePointLength(value) {
  return Array.from(value).length;
}

function hasNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isTrimmedString(value, minimum, maximum, normalizeNfc) {
  return (
    typeof value === 'string' &&
    value === value.trim() &&
    (!normalizeNfc || value.normalize('NFC') === value) &&
    codePointLength(value) >= minimum &&
    codePointLength(value) <= maximum
  );
}

function isOptionalDescription(record, field, maximum) {
  if (!hasOwn(record, field) || record[field] === null) return true;
  return (
    typeof record[field] === 'string' &&
    record[field] === record[field].trim() &&
    record[field].trim().length > 0 &&
    codePointLength(record[field]) <= maximum
  );
}

function isNullableTimestamp(value) {
  return value === null || isCanonicalUtcTimestamp(value);
}

function isBase64Url(value, expectedByteLength, minimumByteLength) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    !/^[A-Za-z0-9_-]+$/.test(value) ||
    value.length % 4 === 1
  ) {
    return false;
  }

  const remainder = value.length % 4;
  const finalCharacter = BASE64URL_ALPHABET.indexOf(
    value[value.length - 1],
  );
  if (
    (remainder === 2 && finalCharacter % 16 !== 0) ||
    (remainder === 3 && finalCharacter % 4 !== 0)
  ) {
    return false;
  }

  const byteLength = Math.floor((value.length * 3) / 4);
  if (expectedByteLength !== undefined) {
    return byteLength === expectedByteLength;
  }
  return byteLength >= minimumByteLength;
}

function setError(errors, field, valid, message) {
  if (!valid && !hasOwn(errors, field)) errors[field] = message;
}

function validateCommonRecordFields(record, errors) {
  setError(
    errors,
    'id',
    hasNonEmptyString(record.id),
    'Must be a non-empty string.',
  );
  setError(
    errors,
    'createdAt',
    isCanonicalUtcTimestamp(record.createdAt),
    'Must be a valid canonical UTC timestamp.',
  );
  setError(
    errors,
    'updatedAt',
    isCanonicalUtcTimestamp(record.updatedAt),
    'Must be a valid canonical UTC timestamp.',
  );
}

function validateUserFields(value) {
  if (!isPlainObject(value)) {
    return { record: 'Must be a plain object.' };
  }

  const errors = {};
  validateCommonRecordFields(value, errors);
  setError(
    errors,
    'fullName',
    isTrimmedString(value.fullName, 1, 120, true),
    'Must be NFC-normalized, trimmed, and 1-120 Unicode code points.',
  );

  const email = value.emailNormalized;
  const validEmail =
    typeof email === 'string' &&
    codePointLength(email) >= 3 &&
    codePointLength(email) <= 254 &&
    email === email.normalize('NFC').trim().toLowerCase() &&
    !/\s/.test(email) &&
    !/[<>]/.test(email);
  setError(
    errors,
    'emailNormalized',
    validEmail,
    'Must be a canonical normalized email without embedded whitespace or display-name formatting.',
  );

  setError(
    errors,
    'role',
    value.role === 'administrator' || value.role === 'regularUser',
    'Must be administrator or regularUser.',
  );
  setError(
    errors,
    'accountStatus',
    value.accountStatus === 'active' || value.accountStatus === 'disabled',
    'Must be active or disabled.',
  );
  setError(
    errors,
    'authVersion',
    Number.isSafeInteger(value.authVersion) && value.authVersion >= 1,
    'Must be a positive safe integer.',
  );
  setError(
    errors,
    'password',
    !hasOwn(value, 'password'),
    'Plaintext passwords must not be stored.',
  );

  const credential = value.passwordCredential;
  if (!isPlainObject(credential)) {
    errors.passwordCredential = 'Must be an object.';
    return errors;
  }

  setError(
    errors,
    'passwordCredential.algorithm',
    typeof credential.algorithm === 'string' &&
      credential.algorithm.length > 0 &&
      credential.algorithm === credential.algorithm.trim(),
    'Must be a non-empty, trimmed versioned identifier.',
  );
  setError(
    errors,
    'passwordCredential.parametersVersion',
    Number.isSafeInteger(credential.parametersVersion) &&
      credential.parametersVersion >= 1,
    'Must be a positive safe integer.',
  );
  setError(
    errors,
    'passwordCredential.parameters',
    isPlainObject(credential.parameters),
    'Must be an object.',
  );
  setError(
    errors,
    'passwordCredential.salt',
    isBase64Url(credential.salt, undefined, 16),
    'Must be unpadded base64url encoding of at least 16 bytes.',
  );
  setError(
    errors,
    'passwordCredential.derivedKey',
    isBase64Url(credential.derivedKey, 32),
    'Must be unpadded base64url encoding of exactly 32 bytes.',
  );
  setError(
    errors,
    'passwordCredential.updatedAt',
    isCanonicalUtcTimestamp(credential.updatedAt),
    'Must be a valid canonical UTC timestamp.',
  );

  return errors;
}

function validateCategoryFields(value) {
  if (!isPlainObject(value)) {
    return { record: 'Must be a plain object.' };
  }

  const errors = {};
  validateCommonRecordFields(value, errors);

  setError(
    errors,
    'type',
    value.type === 'system' || value.type === 'personal',
    'Must be system or personal.',
  );
  setError(
    errors,
    'ownerId',
    value.type === 'system'
      ? value.ownerId === null
      : value.type === 'personal' && hasNonEmptyString(value.ownerId),
    'Must be null for a system category or a non-empty string for a personal category.',
  );
  setError(
    errors,
    'name',
    isTrimmedString(value.name, 1, 60, true),
    'Must be NFC-normalized, trimmed, and 1-60 Unicode code points.',
  );
  setError(
    errors,
    'description',
    isOptionalDescription(value, 'description', 1000),
    'Must be null or a trimmed, non-blank string of at most 1,000 Unicode code points.',
  );
  setError(
    errors,
    'deletedAt',
    hasOwn(value, 'deletedAt') && isNullableTimestamp(value.deletedAt),
    'Must be null or a valid canonical UTC timestamp.',
  );
  if (value.type === 'system') {
    setError(
      errors,
      'deletedAt',
      value.deletedAt === null,
      'System categories cannot be deleted.',
    );
  }

  return errors;
}

function validateProjectFields(value) {
  if (!isPlainObject(value)) {
    return { record: 'Must be a plain object.' };
  }

  const errors = {};
  validateCommonRecordFields(value, errors);
  setError(
    errors,
    'ownerId',
    hasNonEmptyString(value.ownerId),
    'Must be a non-empty string.',
  );
  setError(
    errors,
    'name',
    isTrimmedString(value.name, 1, 80, true),
    'Must be NFC-normalized, trimmed, and 1-80 Unicode code points.',
  );
  setError(
    errors,
    'description',
    isOptionalDescription(value, 'description', 2000),
    'Must be null or a trimmed, non-blank string of at most 2,000 Unicode code points.',
  );
  setError(
    errors,
    'deletedAt',
    hasOwn(value, 'deletedAt') && isNullableTimestamp(value.deletedAt),
    'Must be null or a valid canonical UTC timestamp.',
  );
  return errors;
}

function validateTaskFields(value) {
  if (!isPlainObject(value)) {
    return { record: 'Must be a plain object.' };
  }

  const errors = {};
  validateCommonRecordFields(value, errors);
  setError(
    errors,
    'overdue',
    !hasOwn(value, 'overdue'),
    'Overdue status is derived and must not be stored.',
  );
  setError(
    errors,
    'ownerId',
    hasNonEmptyString(value.ownerId),
    'Must be a non-empty string.',
  );
  setError(
    errors,
    'categoryId',
    hasNonEmptyString(value.categoryId),
    'Must be a non-empty string.',
  );
  setError(
    errors,
    'projectId',
    !hasOwn(value, 'projectId') ||
      value.projectId === null ||
      hasNonEmptyString(value.projectId),
    'Must be omitted, null, or a non-empty string.',
  );
  setError(
    errors,
    'title',
    isTrimmedString(value.title, 1, 200, false),
    'Must be trimmed and 1-200 Unicode code points.',
  );
  setError(
    errors,
    'description',
    isOptionalDescription(value, 'description', 5000),
    'Must be null or a trimmed, non-blank string of at most 5,000 Unicode code points.',
  );
  setError(
    errors,
    'priority',
    ['Low', 'Medium', 'High'].includes(value.priority),
    'Must be Low, Medium, or High.',
  );
  setError(
    errors,
    'deadlineAt',
    !hasOwn(value, 'deadlineAt') || isNullableTimestamp(value.deadlineAt),
    'Must be omitted, null, or a valid canonical UTC timestamp.',
  );
  setError(
    errors,
    'deletedAt',
    hasOwn(value, 'deletedAt') && isNullableTimestamp(value.deletedAt),
    'Must be null or a valid canonical UTC timestamp.',
  );

  const completion = value.completion;
  if (!isPlainObject(completion)) {
    errors.completion = 'Must be an object.';
    return errors;
  }
  setError(
    errors,
    'completion.isCompleted',
    typeof completion.isCompleted === 'boolean',
    'Must be a boolean.',
  );
  setError(
    errors,
    'completion.completedAt',
    hasOwn(completion, 'completedAt') &&
      isNullableTimestamp(completion.completedAt),
    'Must be null or a valid canonical UTC timestamp.',
  );
  setError(
    errors,
    'completion.history',
    Array.isArray(completion.history),
    'Must be an array.',
  );
  if (Array.isArray(completion.history)) {
    completion.history.forEach((event, index) => {
      const field = `completion.history[${index}]`;
      if (!isPlainObject(event)) {
        errors[field] = 'Must be an object.';
        return;
      }
      if (!['completed', 'reopened'].includes(event.type)) {
        errors[`${field}.type`] = 'Must be completed or reopened.';
      }
      if (!isCanonicalUtcTimestamp(event.at)) {
        errors[`${field}.at`] = 'Must be a valid canonical UTC timestamp.';
      }
    });
  }
  if (
    typeof completion.isCompleted === 'boolean' &&
    hasOwn(completion, 'completedAt') &&
    (completion.isCompleted !== (completion.completedAt !== null))
  ) {
    errors['completion.completedAt'] =
      'Must be set exactly when isCompleted is true.';
  }

  return errors;
}

function validateReminderFields(value) {
  if (!isPlainObject(value)) {
    return { record: 'Must be a plain object.' };
  }

  const errors = {};
  validateCommonRecordFields(value, errors);
  setError(
    errors,
    'taskId',
    hasNonEmptyString(value.taskId),
    'Must be a non-empty string.',
  );
  setError(
    errors,
    'ownerId',
    hasNonEmptyString(value.ownerId),
    'Must be a non-empty string.',
  );
  setError(
    errors,
    'scheduledAt',
    isCanonicalUtcTimestamp(value.scheduledAt),
    'Must be a valid canonical UTC timestamp.',
  );
  setError(
    errors,
    'channel',
    value.channel === 'inApp' || value.channel === 'localNotification',
    'Must be inApp or localNotification.',
  );
  setError(
    errors,
    'status',
    ['active', 'delivered', 'cancelled'].includes(value.status),
    'Must be active, delivered, or cancelled.',
  );
  setError(
    errors,
    'deliveryState',
    [
      'notApplicable',
      'pending',
      'scheduled',
      'delivered',
      'permissionDenied',
      'failed',
      'cancelled',
    ].includes(value.deliveryState),
    'Must be a supported delivery state.',
  );
  setError(
    errors,
    'notificationRef',
    value.notificationRef === null ||
      (typeof value.notificationRef === 'string' &&
        value.notificationRef.length > 0),
    'Must be null or a non-empty string.',
  );
  return errors;
}

function validateRecord(value, fieldsValidator, operation) {
  const fieldErrors = fieldsValidator(value);
  if (Object.keys(fieldErrors).length > 0) {
    return failure('INVALID_RECORD', operation, undefined, fieldErrors);
  }
  return success(value);
}

function validateEntityCollection(
  value,
  fieldsValidator,
  operation,
  key,
  collectionConstraints,
) {
  const arrayResult = validateCollection(value, operation, key);
  if (!arrayResult.ok) return arrayResult;

  const fieldErrors = {};
  value.forEach((record, index) => {
    const recordErrors = fieldsValidator(record);
    for (const [field, message] of Object.entries(recordErrors)) {
      fieldErrors[`[${index}].${field}`] = message;
    }
  });
  if (Object.keys(fieldErrors).length > 0) {
    return failure('INVALID_RECORD', operation, key, fieldErrors);
  }

  const conflicts = {};
  const seenIds = new Set();
  value.forEach((record, index) => {
    if (seenIds.has(record.id)) {
      conflicts[`[${index}].id`] = 'ID must be unique within the collection.';
    } else {
      seenIds.add(record.id);
    }
  });

  if (collectionConstraints) collectionConstraints(value, conflicts);
  if (Object.keys(conflicts).length > 0) {
    return failure('CONFLICT', operation, key, conflicts);
  }
  return success(value);
}

function validateUserRecord(value) {
  return validateRecord(
    value,
    validateUserFields,
    'validate-user-record',
  );
}

function validateCategoryRecord(value) {
  return validateRecord(
    value,
    validateCategoryFields,
    'validate-category-record',
  );
}

function validateProjectRecord(value) {
  return validateRecord(
    value,
    validateProjectFields,
    'validate-project-record',
  );
}

function validateTaskRecord(value) {
  return validateRecord(
    value,
    validateTaskFields,
    'validate-task-record',
  );
}

function validateReminderRecord(value) {
  return validateRecord(
    value,
    validateReminderFields,
    'validate-reminder-record',
  );
}

function validateUserCollection(value) {
  return validateEntityCollection(
    value,
    validateUserFields,
    'validate-user-collection',
    STORAGE_KEYS.users,
    (records, conflicts) => {
      const seenEmails = new Set();
      const seenSalts = new Set();
      records.forEach((record, index) => {
        if (seenEmails.has(record.emailNormalized)) {
          conflicts[`[${index}].emailNormalized`] =
            'Normalized email must be unique.';
        } else {
          seenEmails.add(record.emailNormalized);
        }

        const salt = record.passwordCredential.salt;
        if (seenSalts.has(salt)) {
          conflicts[`[${index}].passwordCredential.salt`] =
            'Salt must be unique per user.';
        } else {
          seenSalts.add(salt);
        }
      });
    },
  );
}

function validateCategoryCollection(value) {
  return validateEntityCollection(
    value,
    validateCategoryFields,
    'validate-category-collection',
    STORAGE_KEYS.categories,
    (records, conflicts) => {
      const seenNames = new Set();
      records.forEach((record, index) => {
        if (record.type === 'personal' && record.deletedAt !== null) return;
        const scope =
          record.type === 'system' ? 'system' : `owner:${record.ownerId}`;
        const key = `${scope}:${record.name.toLowerCase()}`;
        if (seenNames.has(key)) {
          conflicts[`[${index}].name`] =
            'Category name must be unique in its active scope.';
        } else {
          seenNames.add(key);
        }
      });
    },
  );
}

function validateProjectCollection(value) {
  return validateEntityCollection(
    value,
    validateProjectFields,
    'validate-project-collection',
    STORAGE_KEYS.projects,
    (records, conflicts) => {
      const seenNames = new Set();
      records.forEach((record, index) => {
        if (record.deletedAt !== null) return;
        const key = `${record.ownerId}:${record.name.toLowerCase()}`;
        if (seenNames.has(key)) {
          conflicts[`[${index}].name`] =
            'Active project name must be unique for its owner.';
        } else {
          seenNames.add(key);
        }
      });
    },
  );
}

function validateTaskCollection(value) {
  return validateEntityCollection(
    value,
    validateTaskFields,
    'validate-task-collection',
    STORAGE_KEYS.tasks,
  );
}

function validateReminderCollection(value) {
  return validateEntityCollection(
    value,
    validateReminderFields,
    'validate-reminder-collection',
    STORAGE_KEYS.reminders,
  );
}

module.exports = {
  validateCategoryCollection,
  validateCategoryRecord,
  validateProjectCollection,
  validateProjectRecord,
  validateReminderCollection,
  validateReminderRecord,
  validateTaskCollection,
  validateTaskRecord,
  validateUserCollection,
  validateUserRecord,
};
