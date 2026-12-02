class StorageCoordinator {
  constructor() {
    this.activeReaders = 0;
    this.activeWriter = false;
    this.waiters = [];
    this.keyTails = new Map();
  }

  acquireShared() {
    if (!this.activeWriter && this.waiters.length === 0) {
      this.activeReaders += 1;
      return Promise.resolve(this.createRelease('shared'));
    }
    return new Promise((resolve) => {
      this.waiters.push({ mode: 'shared', resolve });
    });
  }

  acquireExclusive() {
    if (
      !this.activeWriter &&
      this.activeReaders === 0 &&
      this.waiters.length === 0
    ) {
      this.activeWriter = true;
      return Promise.resolve(this.createRelease('exclusive'));
    }
    return new Promise((resolve) => {
      this.waiters.push({ mode: 'exclusive', resolve });
    });
  }

  createRelease(mode) {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (mode === 'exclusive') this.activeWriter = false;
      else this.activeReaders -= 1;
      this.drainWaiters();
    };
  }

  drainWaiters() {
    if (this.activeWriter || this.activeReaders > 0 || this.waiters.length === 0) {
      return;
    }

    if (this.waiters[0].mode === 'exclusive') {
      const waiter = this.waiters.shift();
      this.activeWriter = true;
      waiter.resolve(this.createRelease('exclusive'));
      return;
    }

    while (
      this.waiters.length > 0 &&
      this.waiters[0].mode === 'shared'
    ) {
      const waiter = this.waiters.shift();
      this.activeReaders += 1;
      waiter.resolve(this.createRelease('shared'));
    }
  }

  async withKeys(keys, callback) {
    const orderedKeys = [...new Set(keys)].sort();
    const releases = [];

    try {
      for (const key of orderedKeys) {
        releases.push(await this.acquireKey(key));
      }
      return await callback();
    } finally {
      for (let index = releases.length - 1; index >= 0; index -= 1) {
        releases[index]();
      }
    }
  }

  async acquireKey(key) {
    const previousTail = this.keyTails.get(key) || Promise.resolve();
    let releaseCurrent;
    const current = new Promise((resolve) => {
      releaseCurrent = resolve;
    });
    const tail = previousTail.then(() => current);
    this.keyTails.set(key, tail);

    await previousTail;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      releaseCurrent();
      if (this.keyTails.get(key) === tail) this.keyTails.delete(key);
    };
  }
}

module.exports = { StorageCoordinator };
