function createMemoryStorage(initialValues = {}) {
  const values = new Map(Object.entries(initialValues));
  const failSetOnce = new Set();
  const failGet = new Set();
  const failRemoveOnce = new Set();
  let beforeSetItem = null;
  let beforeGetItem = null;

  return {
    values,
    failGet,
    failSetOnce,
    failRemoveOnce,
    setBeforeSetItem(callback) {
      beforeSetItem = callback;
    },
    setBeforeGetItem(callback) {
      beforeGetItem = callback;
    },
    async getItem(key) {
      if (beforeGetItem) await beforeGetItem(key);
      if (failGet.has(key)) throw new Error('test read failure');
      return values.has(key) ? values.get(key) : null;
    },
    async setItem(key, value) {
      if (beforeSetItem) await beforeSetItem(key, value);
      if (failSetOnce.has(key)) {
        failSetOnce.delete(key);
        throw new Error('test write failure');
      }
      values.set(key, value);
    },
    async removeItem(key) {
      if (failRemoveOnce.has(key)) {
        failRemoveOnce.delete(key);
        throw new Error('test remove failure');
      }
      values.delete(key);
    },
    async getAllKeys() {
      return [...values.keys()];
    },
  };
}

module.exports = { createMemoryStorage };
