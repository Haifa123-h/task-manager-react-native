const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createStorageFoundation } = require('../../database/asyncStorageAdapter');
const { createProjectRepository } = require('../../database/projectRepository');
const { createTaskRepository } = require('../../database/taskRepository');
const { STORAGE_KEYS } = require('../../constants/storageKeys');
const { createMemoryStorage } = require('../../database/__tests__/support/createMemoryStorage');

const TIMESTAMP = '2026-03-01T12:00:00.000Z';

test('project and task repositories filter strictly by authenticated user ownership', async () => {
  const memory = createMemoryStorage();
  const foundation = createStorageFoundation(memory);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);

  const savedProj = await foundation.saveCollection(STORAGE_KEYS.projects, [
    {
      id: 'proj-1',
      ownerId: 'user-alice',
      name: 'Alice Project',
      description: null,
      deletedAt: null,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
    },
    {
      id: 'proj-2',
      ownerId: 'user-bob',
      name: 'Bob Project',
      description: null,
      deletedAt: null,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
    },
  ]);
  assert.equal(savedProj.ok, true);

  const savedTask = await foundation.saveCollection(STORAGE_KEYS.tasks, [
    {
      id: 'task-1',
      ownerId: 'user-alice',
      categoryId: 'category-1',
      projectId: null,
      title: 'Alice Task',
      description: null,
      priority: 'Medium',
      deadlineAt: null,
      completion: { isCompleted: false, completedAt: null, history: [] },
      deletedAt: null,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
    },
    {
      id: 'task-2',
      ownerId: 'user-bob',
      categoryId: 'category-1',
      projectId: null,
      title: 'Bob Task',
      description: null,
      priority: 'Medium',
      deadlineAt: null,
      completion: { isCompleted: false, completedAt: null, history: [] },
      deletedAt: null,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
    },
  ]);
  assert.equal(savedTask.ok, true);

  const projectRepo = createProjectRepository(foundation);
  const taskRepo = createTaskRepository(foundation);

  const aliceProjects = await projectRepo.getByOwner('user-alice');
  assert.equal(aliceProjects.ok, true);
  assert.equal(aliceProjects.data.length, 1);
  assert.equal(aliceProjects.data[0].id, 'proj-1');

  const aliceTasks = await taskRepo.getByOwner('user-alice');
  assert.equal(aliceTasks.ok, true);
  assert.equal(aliceTasks.data.length, 1);
  assert.equal(aliceTasks.data[0].id, 'task-1');
});

test('dashboard handles empty states correctly for users with no records', async () => {
  const memory = createMemoryStorage();
  const foundation = createStorageFoundation(memory);
  const initialized = await foundation.initializeStorage();
  assert.equal(initialized.ok, true);

  await foundation.saveCollection(STORAGE_KEYS.projects, []);
  await foundation.saveCollection(STORAGE_KEYS.tasks, []);

  const projectRepo = createProjectRepository(foundation);
  const taskRepo = createTaskRepository(foundation);

  const projects = await projectRepo.getByOwner('user-empty');
  assert.equal(projects.ok, true);
  assert.deepEqual(projects.data, []);

  const tasks = await taskRepo.getByOwner('user-empty');
  assert.equal(tasks.ok, true);
  assert.deepEqual(tasks.data, []);
});
