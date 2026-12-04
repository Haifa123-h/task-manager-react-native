const { codePointLength } = require('./credentialCrypto');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeFullName(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFC').trim();
  const length = codePointLength(normalized);
  return length >= 1 && length <= 120 ? normalized : null;
}

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFC').trim().toLowerCase();
  const length = codePointLength(normalized);
  if (
    length < 3 ||
    length > 254 ||
    /\s/.test(normalized) ||
    !EMAIL_PATTERN.test(normalized)
  ) {
    return null;
  }
  return normalized;
}

function validateAccountFields({
  fullName,
  email,
  password,
  confirmation,
  termsAccepted,
  requireTerms,
}) {
  const errors = {};
  const normalizedName = normalizeFullName(fullName);
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedName) {
    errors.fullName = 'Enter a name between 1 and 120 Unicode code points.';
  }
  if (!normalizedEmail) errors.email = 'Enter a valid email address.';
  if (typeof password !== 'string') {
    errors.password = 'Enter a password.';
  } else {
    const length = codePointLength(password);
    if (length < 8 || length > 128) {
      errors.password = 'Password must contain 8-128 Unicode code points.';
    }
  }
  if (password !== confirmation) {
    errors.confirmation = 'Passwords do not match.';
  }
  if (requireTerms && termsAccepted !== true) {
    errors.terms = 'Accept the Terms of Service to continue.';
  }
  return {
    errors,
    normalizedName,
    normalizedEmail,
  };
}

function validateLoginFields(email, password) {
  const errors = {};
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) errors.email = 'Enter a valid email address.';
  if (
    typeof password !== 'string' ||
    codePointLength(password) < 1 ||
    codePointLength(password) > 128
  ) {
    errors.password = 'Password must contain 1-128 Unicode code points.';
  }
  return { errors, normalizedEmail };
}

module.exports = {
  normalizeEmail,
  normalizeFullName,
  validateAccountFields,
  validateLoginFields,
};
