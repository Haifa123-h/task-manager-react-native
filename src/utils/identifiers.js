function createRandomIdGenerator(getRandomBytesAsync) {
  if (typeof getRandomBytesAsync !== 'function') {
    throw new TypeError('An asynchronous secure random source is required.');
  }

  return async function generateId() {
    const bytes = await getRandomBytesAsync(16);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength !== 16) {
      throw new TypeError('Secure random identifier generation failed.');
    }
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  };
}

function createPlatformIdGenerator() {
  return createRandomIdGenerator(require('expo-crypto').getRandomBytesAsync);
}

module.exports = { createPlatformIdGenerator, createRandomIdGenerator };
