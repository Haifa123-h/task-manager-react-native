const AUTH_MESSAGES = Object.freeze({
  AUTH_CONFIGURATION_REQUIRED: 'Authentication setup is incomplete.',
  ACCOUNT_EXISTS: 'An account already uses this email address.',
  BOOTSTRAP_REQUIRED: 'Administrator setup must be completed first.',
  CREDENTIAL_STORE_UNAVAILABLE: 'Secure credential storage is unavailable.',
  INCOMPLETE_OPERATION: 'The account operation is incomplete and needs recovery.',
  INTEGRITY_VIOLATION: 'Authentication data is inconsistent and needs recovery.',
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  INVALID_INPUT: 'Review the highlighted fields.',
  MANUAL_RECOVERY_REQUIRED: 'Authentication data needs manual recovery.',
  SESSION_CREATION_FAILED:
    'Administrator setup is complete, but sign-in could not be saved. Please log in.',
  STORAGE_FAILURE: 'Authentication data could not be saved or loaded.',
  UNSUPPORTED_CREDENTIAL_PARAMETERS: 'Stored credential parameters are not supported.',
});

function authSuccess(data) {
  return { ok: true, data, error: null };
}

function authFailure(code, fieldErrors) {
  const error = {
    code,
    message: AUTH_MESSAGES[code] || 'Authentication could not be completed.',
  };
  if (fieldErrors && Object.keys(fieldErrors).length > 0) {
    error.fieldErrors = fieldErrors;
  }
  return { ok: false, data: null, error };
}

function fromStorage(result, fallbackCode = 'STORAGE_FAILURE') {
  if (!result || result.ok !== false || !result.error) {
    return authFailure(fallbackCode);
  }
  const code = AUTH_MESSAGES[result.error.code]
    ? result.error.code
    : fallbackCode;
  return authFailure(code, result.error.fieldErrors);
}

module.exports = { authFailure, authSuccess, fromStorage };
