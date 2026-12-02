const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  STORAGE_ERROR_CODES,
  failure,
} = require('../storageErrors');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const {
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
} = require('../entityValidators');

const timestamp = '2026-01-02T03:04:05.000Z';

function user(overrides = {}) {
  return {
    id: 'user-1',
    fullName: 'Ada Lovelace',
    emailNormalized: 'ada@example.com',
    passwordCredential: {
      algorithm: 'PBKDF2-HMAC-SHA-256',
      parametersVersion: 1,
      parameters: {},
      salt: 'A'.repeat(22),
      derivedKey: 'A'.repeat(43),
      updatedAt: timestamp,
    },
    role: 'regularUser',
    accountStatus: 'active',
    authVersion: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
}

function category(overrides = {}) {
  return {
    id: 'category-1',
    type: 'personal',
    ownerId: 'user-1',
    name: 'Work',
    description: null,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
}

function project(overrides = {}) {
  return {
    id: 'project-1',
    ownerId: 'user-1',
    name: 'Home',
    description: null,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
}

function task(overrides = {}) {
  return {
    id: 'task-1',
    ownerId: 'user-1',
    categoryId: 'category-1',
    projectId: null,
    title: 'Review notes',
    description: null,
    priority: 'Medium',
    deadlineAt: null,
    completion: {
      isCompleted: false,
      completedAt: null,
      history: [],
    },
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
}

function reminder(overrides = {}) {
  return {
    id: 'reminder-1',
    taskId: 'task-1',
    ownerId: 'user-1',
    scheduledAt: '2027-01-02T03:04:05.000Z',
    channel: 'inApp',
    status: 'active',
    deliveryState: 'notApplicable',
    notificationRef: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

const recordValidators = [
  ['user', validateUserRecord, user],
  ['category', validateCategoryRecord, category],
  ['project', validateProjectRecord, project],
  ['task', validateTaskRecord, task],
  ['reminder', validateReminderRecord, reminder],
];

const collectionValidators = [
  ['user', validateUserCollection, user],
  ['category', validateCategoryCollection, category],
  ['project', validateProjectCollection, project],
  ['task', validateTaskCollection, task],
  ['reminder', validateReminderCollection, reminder],
];

for (const [entity, validateRecord] of recordValidators) {
  test(`validates a complete ${entity} record`, () => {
    const result = validateRecord(
      recordValidators.find(([name]) => name === entity)[2](),
    );

    assert.equal(result.ok, true);
    assert.equal(result.error, null);
  });

  test(`rejects a missing required field in a ${entity} record`, () => {
    const result = validateRecord({});

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
    assert.ok(Object.keys(result.error.fieldErrors).length > 0);
  });
}

const collectionKeyByEntity = {
  user: STORAGE_KEYS.users,
  category: STORAGE_KEYS.categories,
  project: STORAGE_KEYS.projects,
  task: STORAGE_KEYS.tasks,
  reminder: STORAGE_KEYS.reminders,
};

for (const [entity, validateCollection, makeRecord] of collectionValidators) {
  test(`rejects a non-array ${entity} collection with the storage error shape`, () => {
    const result = validateCollection({ records: [] });

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_COLLECTION');
    assert.equal(result.error.key, collectionKeyByEntity[entity]);
    assert.equal(typeof result.error.operation, 'string');
  });

  test(`rejects an invalid ${entity} record in a collection`, () => {
    const record = makeRecord();
    delete record.id;

    const result = validateCollection([record]);

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
    assert.ok(result.error.fieldErrors['[0].id']);
  });

  test(`rejects duplicate IDs in the ${entity} collection`, () => {
    const first = makeRecord();
    const second = makeRecord({ id: first.id });
    if (entity === 'user') {
      second.emailNormalized = 'other@example.com';
      second.passwordCredential = {
        ...second.passwordCredential,
        salt: `B${'A'.repeat(21)}`,
      };
    } else if (entity === 'category' || entity === 'project') {
      second.name = `${first.name} copy`;
    }

    const result = validateCollection([first, second]);

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'CONFLICT');
    assert.ok(result.error.fieldErrors['[1].id']);
  });
}

test('rejects invalid entity types and enum values', () => {
  const invalidRecords = [
    [validateUserRecord, user({ role: 'admin' }), 'role'],
    [validateCategoryRecord, category({ type: 'custom' }), 'type'],
    [validateProjectRecord, project({ ownerId: 7 }), 'ownerId'],
    [validateTaskRecord, task({ priority: 'high' }), 'priority'],
    [validateReminderRecord, reminder({ channel: 'push' }), 'channel'],
  ];

  for (const [validateRecord, record, field] of invalidRecords) {
    const result = validateRecord(record);

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
    assert.ok(result.error.fieldErrors[field]);
  }
});

test('rejects a non-canonical or duplicate normalized user email', () => {
  const nonCanonical = validateUserRecord(
    user({ emailNormalized: ' Ada@Example.com ' }),
  );
  const duplicate = validateUserCollection([
    user(),
    user({
      id: 'user-2',
      passwordCredential: {
        ...user().passwordCredential,
        salt: `B${'A'.repeat(21)}`,
      },
    }),
  ]);

  assert.equal(nonCanonical.ok, false);
  assert.ok(nonCanonical.error.fieldErrors.emailNormalized);
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.error.code, 'CONFLICT');
  assert.ok(duplicate.error.fieldErrors['[1].emailNormalized']);
});

test('enforces user salt uniqueness without performing credential work', () => {
  const result = validateUserCollection([
    user(),
    user({
      id: 'user-2',
      emailNormalized: 'grace@example.com',
    }),
  ]);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFLICT');
  assert.ok(result.error.fieldErrors['[1].passwordCredential.salt']);
});

test('enforces category name uniqueness only within documented active scopes', () => {
  const valid = validateCategoryCollection([
    category({ id: 'system-1', type: 'system', ownerId: null, name: 'Work' }),
    category({ id: 'personal-1', ownerId: 'user-1', name: 'Work' }),
    category({ id: 'personal-2', ownerId: 'user-2', name: 'work' }),
    category({
      id: 'deleted-1',
      ownerId: 'user-1',
      name: 'Work',
      deletedAt: timestamp,
    }),
  ]);
  const duplicate = validateCategoryCollection([
    category({ id: 'personal-1', name: 'Work' }),
    category({ id: 'personal-2', name: 'work' }),
  ]);

  assert.equal(valid.ok, true);
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.error.code, 'CONFLICT');
  assert.ok(duplicate.error.fieldErrors['[1].name']);
});

test('enforces active project name uniqueness per owner', () => {
  const valid = validateProjectCollection([
    project({ id: 'project-1', ownerId: 'user-1', name: 'Home' }),
    project({ id: 'project-2', ownerId: 'user-2', name: 'home' }),
    project({
      id: 'project-3',
      ownerId: 'user-1',
      name: 'HOME',
      deletedAt: timestamp,
    }),
  ]);
  const duplicate = validateProjectCollection([
    project({ id: 'project-1', name: 'Home' }),
    project({ id: 'project-2', name: 'home' }),
  ]);

  assert.equal(valid.ok, true);
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.error.code, 'CONFLICT');
  assert.ok(duplicate.error.fieldErrors['[1].name']);
});

test('validates completion state consistency and event structure', () => {
  const invalid = validateTaskRecord(
    task({
      completion: {
        isCompleted: true,
        completedAt: null,
        history: [{ type: 'finished', at: timestamp }],
      },
    }),
  );

  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'INVALID_RECORD');
  assert.ok(invalid.error.fieldErrors['completion.completedAt']);
  assert.ok(invalid.error.fieldErrors['completion.history[0].type']);
});

test('rejects a stored overdue property regardless of its value', () => {
  for (const overdue of [true, false, null, { derived: true }]) {
    const result = validateTaskRecord(task({ overdue }));

    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVALID_RECORD');
    assert.ok(result.error.fieldErrors.overdue);
  }
});

test('rejects overdue properties in Task collections', () => {
  const result = validateTaskCollection([task({ overdue: false })]);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_RECORD');
  assert.ok(result.error.fieldErrors['[0].overdue']);
});

test('preserves legitimate unknown Task properties', () => {
  const record = task({ futureTaskField: { keep: true } });
  const result = validateTaskRecord(record);

  assert.equal(result.ok, true);
  assert.strictEqual(result.data, record);
  assert.deepEqual(result.data.futureTaskField, { keep: true });
});

test('does not select a production credential algorithm', () => {
  const result = validateUserRecord(
    user({
      passwordCredential: {
        ...user().passwordCredential,
        algorithm: 'future-credential-v2',
        parameters: { futureParameter: true },
      },
    }),
  );

  assert.equal(result.ok, true);
});

test('rejects missing or malformed credential structure', () => {
  const missing = validateUserRecord(user({ passwordCredential: undefined }));
  const malformed = validateUserRecord(
    user({
      passwordCredential: {
        ...user().passwordCredential,
        algorithm: 42,
        parameters: [],
      },
    }),
  );

  assert.equal(missing.ok, false);
  assert.ok(missing.error.fieldErrors.passwordCredential);
  assert.equal(malformed.ok, false);
  assert.ok(malformed.error.fieldErrors['passwordCredential.algorithm']);
  assert.ok(malformed.error.fieldErrors['passwordCredential.parameters']);
});

test('requires a positive safe integer parametersVersion', () => {
  for (const parametersVersion of [0, -1, 1.5, '1', null, NaN]) {
    const result = validateUserRecord(
      user({
        passwordCredential: {
          ...user().passwordCredential,
          parametersVersion,
        },
      }),
    );

    assert.equal(result.ok, false, String(parametersVersion));
    assert.ok(
      result.error.fieldErrors['passwordCredential.parametersVersion'],
    );
  }

  for (const parametersVersion of [1, 2, Number.MAX_SAFE_INTEGER]) {
    const result = validateUserRecord(
      user({
        passwordCredential: {
          ...user().passwordCredential,
          parametersVersion,
        },
      }),
    );

    assert.equal(result.ok, true);
  }
});

test('retains the documented salt and derived-verifier structure checks', () => {
  const invalidSalt = validateUserRecord(
    user({
      passwordCredential: {
        ...user().passwordCredential,
        salt: 'not base64url',
      },
    }),
  );
  const shortSalt = validateUserRecord(
    user({
      passwordCredential: {
        ...user().passwordCredential,
        salt: 'A'.repeat(21),
      },
    }),
  );
  const invalidDerivedKey = validateUserRecord(
    user({
      passwordCredential: {
        ...user().passwordCredential,
        derivedKey: 'A'.repeat(42),
      },
    }),
  );
  const plaintext = validateUserRecord(user({ password: 'not persisted' }));

  assert.equal(invalidSalt.ok, false);
  assert.ok(invalidSalt.error.fieldErrors['passwordCredential.salt']);
  assert.equal(shortSalt.ok, false);
  assert.ok(shortSalt.error.fieldErrors['passwordCredential.salt']);
  assert.equal(invalidDerivedKey.ok, false);
  assert.ok(
    invalidDerivedKey.error.fieldErrors['passwordCredential.derivedKey'],
  );
  assert.equal(plaintext.ok, false);
  assert.ok(plaintext.error.fieldErrors.password);
});

test('validators preserve unknown properties and do not mutate inputs', () => {
  for (const [entity, validateRecord, makeRecord] of recordValidators) {
    const record = deepFreeze(
      makeRecord({ futureField: { nested: ['preserve-me'] } }),
    );
    const before = JSON.stringify(record);
    const result = validateRecord(record);

    assert.equal(result.ok, true, entity);
    assert.strictEqual(result.data, record);
    assert.equal(JSON.stringify(record), before);
    assert.deepEqual(result.data.futureField, { nested: ['preserve-me'] });
  }
});

test('collection validators do not mutate input arrays or records', () => {
  const records = deepFreeze([
    category({
      id: 'category-1',
      futureField: { keep: true },
    }),
  ]);
  const before = JSON.stringify(records);
  const result = validateCategoryCollection(records);

  assert.equal(result.ok, true);
  assert.strictEqual(result.data, records);
  assert.equal(JSON.stringify(records), before);
  assert.deepEqual(result.data[0].futureField, { keep: true });
});

test('validation failures are deterministic and use the shared result envelope', () => {
  const invalid = task({ priority: 'urgent' });
  const first = validateTaskRecord(invalid);
  const second = validateTaskRecord(invalid);

  assert.deepEqual(first, second);
  assert.deepEqual(Object.keys(first), ['ok', 'data', 'error']);
  assert.equal(first.error.code, STORAGE_ERROR_CODES.INVALID_RECORD);
  assert.equal(first.error.message, 'Entity record is invalid.');
  assert.equal(first.error.operation, 'validate-task-record');
  assert.ok(first.error.fieldErrors.priority);
});

test('repository error conventions extend the existing storage result helpers', () => {
  for (const code of ['INVALID_RECORD', 'NOT_FOUND', 'CONFLICT']) {
    assert.equal(typeof STORAGE_ERROR_CODES[code], 'string');
    const result = failure(code, 'repository-test');
    assert.equal(result.ok, false);
    assert.equal(result.data, null);
    assert.equal(result.error.code, code);
    assert.equal(result.error.operation, 'repository-test');
    assert.equal(typeof result.error.message, 'string');
  }

  const conflict = failure('CONFLICT', 'create-user', undefined, {
    emailNormalized: 'Must be unique.',
  });
  assert.deepEqual(conflict.error.fieldErrors, {
    emailNormalized: 'Must be unique.',
  });
});
