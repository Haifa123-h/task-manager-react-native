const assert = require('node:assert/strict');
const { test } = require('node:test');
const { decodeBase64Url, encodeBase64Url } = require('../base64url');

test('encodes and decodes canonical unpadded base64url values', () => {
  for (const bytes of [
    new Uint8Array([0]),
    new Uint8Array([0, 1]),
    new Uint8Array([0, 1, 2]),
    new Uint8Array([0, 251, 255, 254]),
    Uint8Array.from({ length: 32 }, (_value, index) => index),
  ]) {
    const encoded = encodeBase64Url(bytes);
    assert.equal(encoded.includes('='), false);
    assert.deepEqual(decodeBase64Url(encoded), bytes);
  }
});

test('rejects malformed or non-canonical base64url values', () => {
  for (const value of ['', 'a', 'abc=', 'ab+', 'Zh', 'Zm9']) {
    assert.throws(() => decodeBase64Url(value), TypeError, value);
  }
});

test('validates an expected decoded length', () => {
  assert.throws(
    () => decodeBase64Url(encodeBase64Url(new Uint8Array(15)), 16),
    RangeError,
  );
});
