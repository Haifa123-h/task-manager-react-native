const { createNotificationRepository } = require('../database/notificationRepository');
const defaultStorage = require('../database/asyncStorageAdapter');
const { createPlatformIdGenerator } = require('../utils/identifiers');

function createNotificationService({
  storage = defaultStorage,
  notificationRepository = createNotificationRepository(storage),
  generateId = createPlatformIdGenerator(),
  now = () => new Date(),
} = {}) {
  async function notify(title, description, type = 'system', targetId = null) {
    try {
      const id = await generateId();
      const createdAt = now().toISOString();
      await notificationRepository.create({
        id,
        title,
        description,
        type,
        targetId,
        read: false,
        createdAt,
        updatedAt: createdAt,
      });
    } catch (_error) {
      // Notification persistence failure must not break core operations
    }
  }

  async function getAllNotifications() {
    try {
      const result = await notificationRepository.getAll();
      return result.ok ? result.data : [];
    } catch (_error) {
      return [];
    }
  }

  async function markAsRead(id) {
    try {
      return await notificationRepository.markAsRead(id);
    } catch (error) {
      return { ok: false, error };
    }
  }

  async function markAllAsRead() {
    try {
      return await notificationRepository.markAllAsRead();
    } catch (error) {
      return { ok: false, error };
    }
  }

  return { notify, getAllNotifications, markAsRead, markAllAsRead };
}

module.exports = { createNotificationService };
