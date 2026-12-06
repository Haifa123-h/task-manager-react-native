const { STORAGE_KEYS } = require('../constants/storageKeys');
const {
  StorageFailure,
  failure,
  success,
} = require('./storageErrors');
const { serializeJson } = require('./storageSerialization');
const defaultStorage = require('./asyncStorageAdapter');

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isValidId(id) {
  return typeof id === 'string' && id.trim().length > 0;
}

function abort(result) {
  throw new StorageFailure(result);
}

function snapshotInput(value, operation) {
  const serialized = serializeJson(value, operation, STORAGE_KEYS.notifications);
  if (!serialized.ok) return serialized;
  return success(JSON.parse(serialized.data));
}

function createNotificationRepository(storage = defaultStorage) {
  if (
    !storage ||
    typeof storage.readCollection !== 'function' ||
    typeof storage.mutateCollection !== 'function'
  ) {
    throw new TypeError('A storage foundation is required.');
  }

  async function getAll() {
    const result = await storage.readCollection(STORAGE_KEYS.notifications);
    if (!result.ok) return result;
    const notifications = result.data.found ? result.data.value : [];
    if (!Array.isArray(notifications)) {
      return failure('INVALID_COLLECTION', 'get-all-notifications', STORAGE_KEYS.notifications);
    }
    return success(notifications);
  }

  async function create(notification) {
    if (!isPlainObject(notification)) {
      return failure('INVALID_RECORD', 'create-notification', STORAGE_KEYS.notifications, {
        record: 'Must be a plain object.',
      });
    }

    const snapshot = snapshotInput(notification, 'create-notification');
    if (!snapshot.ok) return snapshot;
    const candidate = snapshot.data;

    if (!isValidId(candidate.id) || !isValidId(candidate.title)) {
      return failure('INVALID_RECORD', 'create-notification', STORAGE_KEYS.notifications, {
        fields: 'id and title are required non-empty strings.',
      });
    }

    const result = await storage.mutateCollection(
      STORAGE_KEYS.notifications,
      (currentNotifications, { found }) => {
        const notifications = found && Array.isArray(currentNotifications) ? currentNotifications : [];
        if (notifications.some((record) => record.id === candidate.id)) {
          abort(failure('CONFLICT', 'create-notification', STORAGE_KEYS.notifications, {
            id: 'Notification ID must be unique.',
          }));
        }
        return [...notifications, candidate];
      },
    );

    if (!result.ok) return result;
    const created = result.data.value.find((record) => record.id === candidate.id);
    return success(created || candidate);
  }

  async function markAsRead(id) {
    if (!isValidId(id)) {
      return failure('INVALID_RECORD', 'mark-notification-read', STORAGE_KEYS.notifications, {
        id: 'Must be a non-empty string.',
      });
    }

    const result = await storage.mutateCollection(
      STORAGE_KEYS.notifications,
      (currentNotifications, { found }) => {
        const notifications = found && Array.isArray(currentNotifications) ? currentNotifications : [];
        const index = notifications.findIndex((n) => n.id === id);
        if (index < 0) {
          abort(failure('NOT_FOUND', 'mark-notification-read', STORAGE_KEYS.notifications));
        }
        const updated = { ...notifications[index], read: true, updatedAt: new Date().toISOString() };
        const next = [...notifications];
        next[index] = updated;
        return next;
      },
    );

    if (!result.ok) return result;
    const updated = result.data.value.find((record) => record.id === id);
    return success(updated);
  }

  async function markAllAsRead() {
    const result = await storage.mutateCollection(
      STORAGE_KEYS.notifications,
      (currentNotifications, { found }) => {
        const notifications = found && Array.isArray(currentNotifications) ? currentNotifications : [];
        const timestamp = new Date().toISOString();
        return notifications.map((n) => ({ ...n, read: true, updatedAt: timestamp }));
      },
    );

    if (!result.ok) return result;
    return success(result.data.value);
  }

  return {
    create,
    getAll,
    markAsRead,
    markAllAsRead,
  };
}

module.exports = { createNotificationRepository };
