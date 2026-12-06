import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import PrimaryButton from '../components/PrimaryButton';
import { THEME } from '../constants/theme';
import { useAuth } from '../context/AuthProvider';
import { createProjectRepository } from '../database/projectRepository';
import { createTaskRepository } from '../database/taskRepository';
import { createActivityService } from '../services/activityService';

export default function UserDashboardScreen() {
  const { error, isSubmitting, logout, user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardError, setDashboardError] = useState(null);

  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);

  // Creation modals state
  const [projectModalVisible, setProjectModalVisible] = useState(false);
  const [taskModalVisible, setTaskModalVisible] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');

  const loadData = useCallback(async () => {
    if (!user || !user.id) return;
    try {
      setDashboardError(null);
      const projectRepo = createProjectRepository();
      const taskRepo = createTaskRepository();

      const [projResult, taskResult] = await Promise.all([
        projectRepo.getByOwner(user.id),
        taskRepo.getByOwner(user.id),
      ]);

      if (projResult.ok) {
        const activeProjects = projResult.data.filter((p) => p.deletedAt === null);
        setProjects(activeProjects);
      } else {
        setDashboardError(projResult.error?.message || 'Failed to load projects.');
      }

      if (taskResult.ok) {
        const activeTasks = taskResult.data.filter((t) => t.deletedAt === null);
        // Sort tasks: overdue first, then upcoming deadlines, then others
        const now = new Date();
        const sortedTasks = [...activeTasks].sort((a, b) => {
          const aCompleted = a.completion?.isCompleted || a.completion?.completedAt;
          const bCompleted = b.completion?.isCompleted || b.completion?.completedAt;
          if (aCompleted !== bCompleted) return aCompleted ? 1 : -1;

          const aDue = a.deadlineAt ? new Date(a.deadlineAt) : null;
          const bDue = b.deadlineAt ? new Date(b.deadlineAt) : null;
          if (aDue && bDue) return aDue - bDue;
          if (aDue) return -1;
          if (bDue) return 1;
          return 0;
        });
        setTasks(sortedTasks);
      } else {
        setDashboardError(taskResult.error?.message || 'Failed to load tasks.');
      }
    } catch (err) {
      setDashboardError(err.message || 'Failed to load workspace data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) {
      Alert.alert('Validation Error', 'Project name is required.');
      return;
    }
    try {
      const projectRepo = createProjectRepository();
      const now = new Date().toISOString();
      const newProj = {
        id: `proj-${Date.now()}`,
        ownerId: user.id,
        name: newProjectName.trim(),
        description: newProjectDesc.trim() || null,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      const result = await projectRepo.create(newProj);
      if (result.ok) {
        const activityService = createActivityService();
        await activityService.record(
          'PROJECT_CREATED',
          `Created project: ${newProj.name}`,
          user.id,
          user.fullName,
          newProj.id,
        );
        setNewProjectName('');
        setNewProjectDesc('');
        setProjectModalVisible(false);
        loadData();
      } else {
        Alert.alert('Error', result.error?.message || 'Failed to create project.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to create project.');
    }
  };

  const handleCreateTask = async () => {
    if (!newTaskTitle.trim()) {
      Alert.alert('Validation Error', 'Task title is required.');
      return;
    }
    try {
      const taskRepo = createTaskRepository();
      const now = new Date().toISOString();
      const newTask = {
        id: `task-${Date.now()}`,
        ownerId: user.id,
        categoryId: 'default-category',
        projectId: null,
        title: newTaskTitle.trim(),
        description: newTaskDesc.trim() || null,
        priority: 'Medium',
        deadlineAt: null,
        completion: {
          isCompleted: false,
          completedAt: null,
          history: [],
        },
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      const result = await taskRepo.create(newTask);
      if (result.ok) {
        const activityService = createActivityService();
        await activityService.record(
          'TASK_CREATED',
          `Created task: ${newTask.title}`,
          user.id,
          user.fullName,
          newTask.id,
        );
        setNewTaskTitle('');
        setNewTaskDesc('');
        setTaskModalVisible(false);
        loadData();
      } else {
        Alert.alert('Error', result.error?.message || 'Failed to create task.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to create task.');
    }
  };

  const handleToggleTaskStatus = async (task) => {
    const isCompleted = task.completion?.isCompleted || task.completion?.completedAt;
    const nextCompleted = !isCompleted;
    const now = new Date().toISOString();
    try {
      const taskRepo = createTaskRepository();
      const patch = {
        completion: {
          isCompleted: nextCompleted,
          completedAt: nextCompleted ? now : null,
          history: [
            ...(task.completion?.history || []),
            { state: nextCompleted ? 'completed' : 'pending', timestamp: now },
          ],
        },
        updatedAt: now,
      };
      const result = await taskRepo.update(task.id, patch);
      if (result.ok) {
        loadData();
      } else {
        Alert.alert('Error', result.error?.message || 'Failed to update task status.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to update task status.');
    }
  };

  // Metrics calculations
  const totalProjects = projects.length;
  const activeProjects = projects.length; // all non-deleted are active

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completion?.isCompleted || t.completion?.completedAt).length;
  const pendingTasks = totalTasks - completedTasks;

  const now = new Date();
  const overdueTasksCount = tasks.filter((t) => {
    const isCompleted = t.completion?.isCompleted || t.completion?.completedAt;
    if (isCompleted) return false;
    if (t.deadlineAt) return new Date(t.deadlineAt) < now;
    return false;
  }).length;

  const currentDateFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={THEME.colors.primary} size="large" />
          <Text style={styles.loadingText}>Loading your workspace...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              colors={[THEME.colors.primary]}
              onRefresh={onRefresh}
              refreshing={refreshing}
              tintColor={THEME.colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Welcome Header */}
          <View style={styles.header}>
            <View style={styles.headerTopRow}>
              <View>
                <Text style={styles.greeting}>Welcome back,</Text>
                <Text style={styles.name}>{user ? user.fullName : 'User'}</Text>
              </View>
              <View style={styles.dateBadge}>
                <Text style={styles.dateText}>{currentDateFormatted}</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>Your personal project and task workspace</Text>
          </View>

          {/* Quick Actions */}
          <View style={styles.quickActionsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setProjectModalVisible(true)}
              style={styles.actionCard}
            >
              <Text style={styles.actionIcon}>📁</Text>
              <Text style={styles.actionText}>New Project</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTaskModalVisible(true)}
              style={styles.actionCard}
            >
              <Text style={styles.actionIcon}>✅</Text>
              <Text style={styles.actionText}>New Task</Text>
            </Pressable>
          </View>

          {/* Metrics Overview */}
          <View style={styles.metricsContainer}>
            <View style={styles.metricCard}>
              <Text style={styles.metricValue}>{totalProjects}</Text>
              <Text style={styles.metricLabel}>Projects</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={[styles.metricValue, styles.completedText]}>{completedTasks}/{totalTasks}</Text>
              <Text style={styles.metricLabel}>Tasks Done</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={[styles.metricValue, overdueTasksCount > 0 ? styles.overdueText : styles.pendingText]}>
                {overdueTasksCount}
              </Text>
              <Text style={styles.metricLabel}>Overdue</Text>
            </View>
          </View>

          {dashboardError ? (
            <Text accessibilityLiveRegion="polite" style={styles.error}>
              {dashboardError}
            </Text>
          ) : null}

          {/* Projects Overview Section */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Your Projects</Text>
            <Text style={styles.sectionCount}>{totalProjects}</Text>
          </View>

          {projects.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No projects yet</Text>
              <Text style={styles.emptySubtitle}>
                Create your first project to organize your workflows.
              </Text>
            </View>
          ) : (
            <View style={styles.listContainer}>
              {projects.map((proj) => (
                <View key={proj.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>{proj.name}</Text>
                    <View style={styles.statusChip}>
                      <Text style={styles.statusChipText}>Active</Text>
                    </View>
                  </View>
                  {proj.description ? (
                    <Text style={styles.cardDescription}>{proj.description}</Text>
                  ) : null}
                </View>
              ))}
            </View>
          )}

          {/* Tasks List Section */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>My Tasks</Text>
            <Text style={styles.sectionCount}>{totalTasks}</Text>
          </View>

          {tasks.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No tasks yet</Text>
              <Text style={styles.emptySubtitle}>
                Add tasks to track your daily progress and priorities.
              </Text>
            </View>
          ) : (
            <View style={styles.listContainer}>
              {tasks.map((task) => {
                const isCompleted = task.completion?.isCompleted || task.completion?.completedAt;
                const isOverdue =
                  !isCompleted && task.deadlineAt && new Date(task.deadlineAt) < now;
                return (
                  <View
                    key={task.id}
                    style={[styles.taskCard, isOverdue && styles.overdueTaskCard]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => handleToggleTaskStatus(task)}
                      style={[styles.checkbox, isCompleted && styles.checkboxChecked]}
                    >
                      {isCompleted ? <Text style={styles.checkmark}>✓</Text> : null}
                    </Pressable>
                    <View style={styles.taskInfo}>
                      <Text
                        style={[
                          styles.taskTitle,
                          isCompleted && styles.taskTitleCompleted,
                        ]}
                      >
                        {task.title}
                      </Text>
                      {task.description ? (
                        <Text style={styles.taskDescription} numberOfLines={2}>
                          {task.description}
                        </Text>
                      ) : null}
                      <View style={styles.taskMetaRow}>
                        {task.deadlineAt ? (
                          <Text
                            style={[
                              styles.taskDate,
                              isOverdue && styles.overdueTextDate,
                            ]}
                          >
                            {isOverdue ? '⚠️ Overdue: ' : 'Due: '}
                            {new Date(task.deadlineAt).toLocaleDateString()}
                          </Text>
                        ) : null}
                        <View
                          style={[
                            styles.badge,
                            isCompleted
                              ? styles.badgeCompleted
                              : isOverdue
                                ? styles.badgeOverdue
                                : styles.badgePending,
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              isCompleted
                                ? styles.badgeTextCompleted
                                : isOverdue
                                  ? styles.badgeTextOverdue
                                  : styles.badgeTextPending,
                            ]}
                          >
                            {isCompleted ? 'Completed' : isOverdue ? 'Overdue' : 'Pending'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {error ? (
            <Text accessibilityLiveRegion="polite" style={styles.error}>
              {error}
            </Text>
          ) : null}

          <View style={styles.footer}>
            <PrimaryButton
              disabled={isSubmitting}
              onPress={logout}
              title={isSubmitting ? 'Signing Out...' : 'Sign Out'}
            />
          </View>
        </ScrollView>
      )}

      {/* New Project Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={projectModalVisible}
        onRequestClose={() => setProjectModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Create New Project</Text>
            <TextInput
              placeholder="Project Name"
              placeholderTextColor="#94A3B8"
              style={styles.modalInput}
              value={newProjectName}
              onChangeText={setNewProjectName}
            />
            <TextInput
              placeholder="Description (Optional)"
              placeholderTextColor="#94A3B8"
              style={[styles.modalInput, styles.modalTextArea]}
              value={newProjectDesc}
              onChangeText={setNewProjectDesc}
              multiline
            />
            <View style={styles.modalButtonsRow}>
              <Pressable
                onPress={() => setProjectModalVisible(false)}
                style={styles.modalCancelButton}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleCreateProject} style={styles.modalCreateButton}>
                <Text style={styles.modalCreateText}>Create Project</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* New Task Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={taskModalVisible}
        onRequestClose={() => setTaskModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Create New Task</Text>
            <TextInput
              placeholder="Task Title"
              placeholderTextColor="#94A3B8"
              style={styles.modalInput}
              value={newTaskTitle}
              onChangeText={setNewTaskTitle}
            />
            <TextInput
              placeholder="Description (Optional)"
              placeholderTextColor="#94A3B8"
              style={[styles.modalInput, styles.modalTextArea]}
              value={newTaskDesc}
              onChangeText={setNewTaskDesc}
              multiline
            />
            <View style={styles.modalButtonsRow}>
              <Pressable
                onPress={() => setTaskModalVisible(false)}
                style={styles.modalCancelButton}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleCreateTask} style={styles.modalCreateButton}>
                <Text style={styles.modalCreateText}>Create Task</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#F8FAFC',
    flex: 1,
  },
  content: {
    paddingHorizontal: 22,
    paddingVertical: 18,
    paddingBottom: 40,
  },
  centerContainer: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  loadingText: {
    color: '#64748B',
    fontSize: 15,
    marginTop: 12,
  },
  header: {
    marginBottom: 20,
  },
  headerTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  greeting: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
  name: {
    color: '#0F172A',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 2,
  },
  dateBadge: {
    backgroundColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dateText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  subtitle: {
    color: '#475569',
    fontSize: 14,
    marginTop: 4,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  actionCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 14,
    ...THEME.shadows.card,
  },
  actionIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  actionText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
  },
  metricsContainer: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  metricCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    elevation: 1,
    flex: 1,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  metricValue: {
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '800',
  },
  completedText: {
    color: '#16A34A',
  },
  pendingText: {
    color: '#D97706',
  },
  overdueText: {
    color: '#DC2626',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    marginTop: 10,
  },
  sectionTitle: {
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '700',
  },
  sectionCount: {
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    color: '#334155',
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  listContainer: {
    gap: 10,
    marginBottom: 16,
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 12,
    borderWidth: 1,
    padding: 24,
    marginBottom: 16,
  },
  emptyTitle: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySubtitle: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    ...THEME.shadows.card,
  },
  cardHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardTitle: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  statusChip: {
    backgroundColor: '#E0F2FE',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusChipText: {
    color: '#0369A1',
    fontSize: 11,
    fontWeight: '700',
  },
  cardDescription: {
    color: '#475569',
    fontSize: 13,
    marginBottom: 4,
  },
  taskCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    padding: 14,
    ...THEME.shadows.card,
  },
  overdueTaskCard: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  checkbox: {
    alignItems: 'center',
    borderColor: '#CBD5E1',
    borderRadius: 6,
    borderWidth: 2,
    height: 22,
    justifyContent: 'center',
    marginRight: 12,
    width: 22,
  },
  checkboxChecked: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  taskInfo: {
    flex: 1,
  },
  taskTitle: {
    color: '#1E293B',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  taskTitleCompleted: {
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  taskDescription: {
    color: '#64748B',
    fontSize: 13,
    marginBottom: 6,
  },
  taskMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  taskDate: {
    color: '#64748B',
    fontSize: 11,
  },
  overdueTextDate: {
    color: '#DC2626',
    fontWeight: '700',
  },
  badge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeCompleted: {
    backgroundColor: '#DCFCE7',
  },
  badgePending: {
    backgroundColor: '#FEF3C7',
  },
  badgeOverdue: {
    backgroundColor: '#FEE2E2',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  badgeTextCompleted: {
    color: '#166534',
  },
  badgeTextPending: {
    color: '#B45309',
  },
  badgeTextOverdue: {
    color: '#991B1B',
  },
  error: {
    color: '#B42318',
    fontSize: 13,
    marginVertical: 12,
    textAlign: 'center',
  },
  footer: {
    marginTop: 20,
  },
  modalOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 16,
  },
  modalInput: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderRadius: 10,
    borderWidth: 1,
    color: '#0F172A',
    fontSize: 15,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  modalTextArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  modalCancelButton: {
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    flex: 1,
    paddingVertical: 12,
  },
  modalCancelText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
  },
  modalCreateButton: {
    alignItems: 'center',
    backgroundColor: '#3983DB',
    borderRadius: 10,
    flex: 1,
    paddingVertical: 12,
  },
  modalCreateText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
