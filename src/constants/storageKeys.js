const STORAGE_NAMESPACE = 'taskmanagerrn:';

const STORAGE_KEYS = Object.freeze({
  metadata: `${STORAGE_NAMESPACE}storage:metadata:v1`,
  users: `${STORAGE_NAMESPACE}users:v1`,
  categories: `${STORAGE_NAMESPACE}categories:v1`,
  projects: `${STORAGE_NAMESPACE}projects:v1`,
  tasks: `${STORAGE_NAMESPACE}tasks:v1`,
  reminders: `${STORAGE_NAMESPACE}reminders:v1`,
  session: `${STORAGE_NAMESPACE}session:v1`,
  bootstrap: `${STORAGE_NAMESPACE}bootstrap:v1`,
  activities: `${STORAGE_NAMESPACE}activities:v1`,
  notifications: `${STORAGE_NAMESPACE}notifications:v1`,
  journal: `${STORAGE_NAMESPACE}operation:v1`,
});

const COLLECTION_KEYS = Object.freeze([
  STORAGE_KEYS.users,
  STORAGE_KEYS.categories,
  STORAGE_KEYS.projects,
  STORAGE_KEYS.tasks,
  STORAGE_KEYS.reminders,
  STORAGE_KEYS.activities,
  STORAGE_KEYS.notifications,
]);

const ALL_STORAGE_KEYS = Object.freeze(Object.values(STORAGE_KEYS));

module.exports = {
  ALL_STORAGE_KEYS,
  COLLECTION_KEYS,
  STORAGE_KEYS,
  STORAGE_NAMESPACE,
};
