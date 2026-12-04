const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const LOOKUP = new Map(
  Array.from(ALPHABET, (character, index) => [character, index]),
);

function encodeBase64Url(value) {
  if (!(value instanceof Uint8Array)) {
    throw new TypeError('Expected a byte array.');
  }

  let encoded = '';
  for (let index = 0; index < value.length; index += 3) {
    const first = value[index];
    const hasSecond = index + 1 < value.length;
    const hasThird = index + 2 < value.length;
    const second = hasSecond ? value[index + 1] : 0;
    const third = hasThird ? value[index + 2] : 0;

    encoded += ALPHABET[first >> 2];
    encoded += ALPHABET[((first & 3) << 4) | (second >> 4)];
    if (hasSecond) {
      encoded += ALPHABET[((second & 15) << 2) | (third >> 6)];
    }
    if (hasThird) encoded += ALPHABET[third & 63];
  }
  return encoded;
}

function decodeBase64Url(value, expectedLength) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length % 4 === 1 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new TypeError('Invalid base64url value.');
  }

  const remainder = value.length % 4;
  const finalValue = LOOKUP.get(value[value.length - 1]);
  if (
    (remainder === 2 && finalValue % 16 !== 0) ||
    (remainder === 3 && finalValue % 4 !== 0)
  ) {
    throw new TypeError('Invalid base64url value.');
  }

  const outputLength = Math.floor((value.length * 3) / 4);
  if (expectedLength !== undefined && outputLength !== expectedLength) {
    throw new RangeError('Unexpected decoded byte length.');
  }

  const output = new Uint8Array(outputLength);
  let outputIndex = 0;
  for (let index = 0; index < value.length; index += 4) {
    const remaining = value.length - index;
    const first = LOOKUP.get(value[index]);
    const second = LOOKUP.get(value[index + 1]);
    const third = remaining > 2 ? LOOKUP.get(value[index + 2]) : 0;
    const fourth = remaining > 3 ? LOOKUP.get(value[index + 3]) : 0;

    output[outputIndex] = (first << 2) | (second >> 4);
    outputIndex += 1;
    if (remaining > 2) {
      output[outputIndex] = ((second & 15) << 4) | (third >> 2);
      outputIndex += 1;
    }
    if (remaining > 3) {
      output[outputIndex] = ((third & 3) << 6) | fourth;
      outputIndex += 1;
    }
  }
  return output;
}

module.exports = { decodeBase64Url, encodeBase64Url };
