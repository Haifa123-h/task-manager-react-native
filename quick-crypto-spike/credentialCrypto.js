import { pbkdf2, timingSafeEqual } from 'react-native-quick-crypto';

const encoder = new TextEncoder();

export function validateLoginPassword(password) {
  if (typeof password !== 'string') throw new TypeError('password must be a string');
  const codePoints = Array.from(password).length;
  if (codePoints < 1 || codePoints > 128) {
    throw new RangeError('password must contain 1-128 Unicode code points');
  }
}

export function derivePbkdf2(password, saltBytes, iterations, length) {
  validateLoginPassword(password);
  if (!(saltBytes instanceof Uint8Array)) throw new TypeError('salt must be Uint8Array');
  if (saltBytes.byteLength < 1) throw new RangeError('salt must not be empty');
  if (!Number.isSafeInteger(iterations) || iterations < 1) {
    throw new TypeError('iterations must be a positive safe integer');
  }
  if (!Number.isSafeInteger(length) || length < 1 || length > 64) {
    throw new RangeError('derived key length must be between 1 and 64 bytes');
  }
  return new Promise((resolve, reject) => {
    pbkdf2(encoder.encode(password), saltBytes, iterations, length, 'sha256', (error, key) => {
      if (error) reject(error);
      else if (!(key instanceof Uint8Array) || key.byteLength !== length) {
        reject(new Error(`expected ${length}-byte derived key`));
      } else resolve(new Uint8Array(key));
    });
  });
}

export function deriveVerifier(password, saltBytes, iterations) {
  if (!(saltBytes instanceof Uint8Array)) throw new TypeError('salt must be Uint8Array');
  if (saltBytes.byteLength < 16) throw new RangeError('credential salt must be at least 16 bytes');
  return derivePbkdf2(password, saltBytes, iterations, 32);
}

export function compareVerifiers(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) {
    throw new TypeError('verifiers must be Uint8Array values');
  }
  if (a.byteLength !== 32 || b.byteLength !== 32) {
    throw new RangeError('verifiers must each be exactly 32 bytes');
  }
  return timingSafeEqual(a, b);
}
