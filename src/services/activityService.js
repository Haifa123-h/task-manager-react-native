const { createActivityRepository } = require('../database/activityRepository');
const defaultStorage = require('../database/asyncStorageAdapter');
const { createPlatformIdGenerator } = require('../utils/identifiers');

function createActivityService({
  storage = defaultStorage,
  activityRepository = createActivityRepository(storage),
  generateId,
  now = () => new Date(),
} = {}) {
  async function record(type, description, actorId = null, actorName = null, targetId = null, metadata = {}) {
    try {
      const getId = generateId || createPlatformIdGenerator();
      const id = await getId();
      const timestamp = now().toISOString();
      await activityRepository.create({
        id,
        type,
        description,
        actorId,
        actorName,
        targetId,
        timestamp,
        metadata,
      });
    } catch (_error) {
      // Activity logging must never break core operations
    }
  }

  async function getAllActivities() {
    try {
      const result = await activityRepository.getAll();
      return result;
    } catch (error) {
      return { ok: false, error: { message: error.message || 'Storage error' } };
    }
  }

  return { record, getAllActivities };
}

module.exports = { createActivityService };
