import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { THEME } from '../constants/theme';
import { createTaskRepository } from '../database/taskRepository';

export default function AdministratorTaskMonitoringScreen() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState('all'); // 'all', 'completed', 'pending'

  const fetchTasks = useCallback(async () => {
    try {
      setError(null);
      const repo = createTaskRepository();
      const result = await repo.getAll();
      if (result.ok) {
        setTasks(result.data);
      } else {
        setError(result.error?.message || 'Failed to load task monitoring records.');
      }
    } catch (err) {
      setError(err.message || 'Failed to load task monitoring records.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTasks();
  };

  const filteredTasks = tasks.filter((task) => {
    const isCompleted = task.status === 'completed' || task.completedAt;
    if (filter === 'completed' && !isCompleted) return false;
    if (filter === 'pending' && isCompleted) return false;

    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const titleMatch = task.title && task.title.toLowerCase().includes(q);
      const descMatch = task.description && task.description.toLowerCase().includes(q);
      if (!titleMatch && !descMatch) return false;
    }

    return true;
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerContainer}>
        <Text style={styles.headerTitle}>Task Monitoring</Text>
        <Text style={styles.headerSubtitle}>System-wide overview of all registered tasks</Text>

        <View style={styles.searchContainer}>
          <TextInput
            autoCapitalize="none"
            onChangeText={setSearchQuery}
            placeholder="Search tasks by title or description..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            value={searchQuery}
          />
        </View>

        <View style={styles.filterRow}>
          {['all', 'completed', 'pending'].map((tab) => (
            <PressableTab
              key={tab}
              active={filter === tab}
              onPress={() => setFilter(tab)}
              title={tab.charAt(0).toUpperCase() + tab.slice(1)}
            />
          ))}
        </View>
      </View>

      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={THEME.colors.primary} size="large" />
          <Text style={styles.loadingText}>Loading tasks...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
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
          {filteredTasks.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No tasks found</Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery || filter !== 'all'
                  ? 'Try adjusting your search or status filter.'
                  : 'No tasks have been created in the application yet.'}
              </Text>
            </View>
          ) : (
            filteredTasks.map((item) => {
              const isCompleted = item.status === 'completed' || item.completedAt;
              return (
                <View key={item.id} style={styles.taskCard}>
                  <View style={styles.taskHeader}>
                    <Text style={styles.taskTitle}>{item.title}</Text>
                    <View
                      style={[
                        styles.badge,
                        isCompleted ? styles.badgeCompleted : styles.badgePending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          isCompleted ? styles.badgeTextCompleted : styles.badgeTextPending,
                        ]}
                      >
                        {isCompleted ? 'Completed' : 'Pending'}
                      </Text>
                    </View>
                  </View>
                  {item.description ? (
                    <Text style={styles.taskDescription} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}
                  <View style={styles.taskFooter}>
                    <Text style={styles.taskOwner}>Owner ID: {item.ownerId}</Text>
                    <Text style={styles.taskDate}>
                      {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ''}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function PressableTab({ title, active, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.filterTab, active && styles.filterTabActive]}
    >
      <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: THEME.colors.background,
    flex: 1,
  },
  headerContainer: {
    backgroundColor: THEME.colors.surface,
    borderBottomColor: THEME.colors.border,
    borderBottomWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 18,
  },
  headerTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 2,
  },
  headerSubtitle: {
    color: THEME.colors.textSecondary,
    fontSize: 13,
    marginBottom: 12,
  },
  searchContainer: {
    marginBottom: 12,
  },
  searchInput: {
    backgroundColor: THEME.colors.background,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    borderWidth: 1,
    color: THEME.colors.textPrimary,
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterTab: {
    backgroundColor: THEME.colors.background,
    borderColor: THEME.colors.border,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  filterTabActive: {
    backgroundColor: THEME.colors.primary,
    borderColor: THEME.colors.primary,
  },
  filterTabText: {
    color: THEME.colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTabTextActive: {
    color: THEME.colors.surface,
  },
  centerContainer: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 32,
  },
  loadingText: {
    color: THEME.colors.textSecondary,
    fontSize: 14,
    marginTop: 12,
  },
  errorText: {
    color: THEME.colors.error,
    fontSize: 14,
    textAlign: 'center',
  },
  listContent: {
    padding: 22,
    gap: 12,
    paddingBottom: 40,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySubtitle: {
    color: THEME.colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 280,
  },
  taskCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    ...THEME.shadows.card,
  },
  taskHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  taskTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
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
  taskDescription: {
    color: THEME.colors.textSecondary,
    fontSize: 13,
    marginBottom: 12,
  },
  taskFooter: {
    alignItems: 'center',
    borderTopColor: THEME.colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  taskOwner: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
  },
  taskDate: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
  },
});
