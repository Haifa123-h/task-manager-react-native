const { ROLES } = require('../constants/roles');
const { STORAGE_KEYS } = require('../constants/storageKeys');
const { authFailure, authSuccess, fromStorage } = require('./authResults');
const { createActivityService } = require('./activityService');

function createSessionService({
  storage,
  userRepository,
  now = () => new Date(),
}) {
  if (
    !storage ||
    typeof storage.readValue !== 'function' ||
    typeof storage.writeValue !== 'function' ||
    typeof storage.removeValue !== 'function' ||
    !userRepository ||
    typeof userRepository.getById !== 'function'
  ) {
    throw new TypeError('Storage and user repository are required.');
  }

  async function clearInvalidSession() {
    const result = await storage.removeValue(STORAGE_KEYS.session);
    return result.ok ? null : fromStorage(result);
  }

  async function restore() {
    const stored = await storage.readValue(STORAGE_KEYS.session);
    if (!stored.ok) return fromStorage(stored);
    if (!stored.data.found || stored.data.value === null) {
      return authSuccess({ state: 'signedOut', user: null });
    }

    const session = stored.data.value;
    const user = await userRepository.getById(session.userId);
    if (!user.ok && user.error.code !== 'NOT_FOUND') {
      return fromStorage(user);
    }
    if (
      !user.ok ||
      user.data.accountStatus !== 'active' ||
      ![ROLES.USER, ROLES.ADMINISTRATOR].includes(user.data.role) ||
      session.authVersion !== user.data.authVersion
    ) {
      const clearFailure = await clearInvalidSession();
      return clearFailure || authSuccess({ state: 'signedOut', user: null });
    }

    let lastValidatedAt;
    try {
      lastValidatedAt = now().toISOString();
    } catch (_error) {
      return authFailure('STORAGE_FAILURE');
    }
    const updatedSession = { ...session, lastValidatedAt };
    const saved = await storage.writeValue(
      STORAGE_KEYS.session,
      updatedSession,
    );
    if (!saved.ok) return fromStorage(saved);
    return authSuccess({ state: 'authenticated', user: user.data });
  }

  async function logout() {
    const result = await storage.removeValue(STORAGE_KEYS.session);
    if (!result.ok) return fromStorage(result);

    const allUsersResult = await userRepository.getAll();
    const userCount = allUsersResult.ok ? allUsersResult.data.length : 'unknown';
    console.log('[PersistenceDiagnostic] User record count after logout:', userCount);

    try {
      const activityService = createActivityService({ storage });
      await activityService.record(
        'USER_LOGOUT',
        'User signed out',
      );
    } catch (_e) {}

    return authSuccess({ state: 'signedOut', user: null });
  }

  return { logout, restore };
}

module.exports = { createSessionService };
