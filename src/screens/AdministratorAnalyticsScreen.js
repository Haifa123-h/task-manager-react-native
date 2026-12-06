import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { THEME } from '../constants/theme';
import { createUserRepository } from '../database/userRepository';
import { createTaskRepository } from '../database/taskRepository';

export default function AdministratorAnalyticsScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [analytics, setAnalytics] = useState({
    totalUsers: 0,
    activeUsers: 0,
    inactiveUsers: 0,
    adminCount: 0,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    overdueTasks: 0,
    completionRate: 0,
  });

  const fetchAnalytics = useCallback(async () => {
    try {
      setError(null);
      const userRepo = createUserRepository();
      const taskRepo = createTaskRepository();

      const [usersResult, tasksResult] = await Promise.all([
        userRepo.getAll(),
        taskRepo.getAll(),
      ]);

      if (!usersResult.ok) {
        throw new Error(usersResult.error?.message || 'Failed to load user analytics.');
      }
      if (!tasksResult.ok) {
        throw new Error(tasksResult.error?.message || 'Failed to load task analytics.');
      }

      const users = usersResult.data;
      const tasks = tasksResult.data;

      const totalUsers = users.length;
      const activeUsers = users.filter((u) => u.accountStatus === 'active').length;
      const inactiveUsers = users.filter((u) => u.accountStatus !== 'active').length;
      const adminCount = users.filter((u) => u.role === 'ADMINISTRATOR').length;

      const totalTasks = tasks.length;
      const completedTasks = tasks.filter((t) => t.status === 'completed' || t.completedAt).length;
      const pendingTasks = totalTasks - completedTasks;
      const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      const now = new Date();
      const overdueTasks = tasks.filter((t) => {
        if (t.status === 'completed' || t.completedAt) return false;
        if (t.deadline) {
          return new Date(t.deadline) < now;
        }
        return false;
      }).length;

      setAnalytics({
        totalUsers,
        activeUsers,
        inactiveUsers,
        adminCount,
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        completionRate,
      });
    } catch (err) {
      setError(err.message || 'Failed to calculate system analytics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAnalytics();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerContainer}>
        <Text style={styles.headerTitle}>System Analytics</Text>
        <Text style={styles.headerSubtitle}>Real-time metrics computed from application storage</Text>
      </View>

      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={THEME.colors.primary} size="large" />
          <Text style={styles.loadingText}>Computing analytics...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{error}</Text>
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
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>User Demographics</Text>
          </View>
          <View style={styles.metricsGrid}>
            <View style={styles.metricCard}>
              <Text style={styles.metricValue}>{analytics.totalUsers}</Text>
              <Text style={styles.metricLabel}>Total Registered Users</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={[styles.metricValue, styles.successText]}>{analytics.activeUsers}</Text>
              <Text style={styles.metricLabel}>Active Accounts</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={[styles.metricValue, styles.warningText]}>{analytics.inactiveUsers}</Text>
              <Text style={styles.metricLabel}>Inactive / Suspended</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={[styles.metricValue, styles.infoText]}>{analytics.adminCount}</Text>
              <Text style={styles.metricLabel}>Administrators</Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Task Performance & Completion</Text>
          </View>
          <View style={styles.metricsGrid}>
            <View style={styles.metricCard}>
              <Text style={styles.metricValue}>{analytics.totalTasks}</Text>
              <Text style={styles.metricLabel}>Total Tasks</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={[styles.metricValue, styles.successText]}>{analytics.completedTasks}</Text>
              <Text style={styles.metricLabel}>Completed Tasks</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={[styles.metricValue, styles.warningText]}>{analytics.pendingTasks}</Text>
              <Text style={styles.metricLabel}>Pending Tasks</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={[styles.metricValue, styles.errorText]}>{analytics.overdueTasks}</Text>
              <Text style={styles.metricLabel}>Overdue Tasks</Text>
            </View>
          </View>

          <View style={styles.rateCard}>
            <Text style={styles.rateTitle}>Task Completion Rate</Text>
            <Text style={styles.rateValue}>{analytics.completionRate}%</Text>
            <View style={styles.progressBarContainer}>
              <View style={[styles.progressBarFill, { width: `${analytics.completionRate}%` }]} />
            </View>
            <Text style={styles.rateDescription}>
              {analytics.totalTasks === 0
                ? 'No tasks recorded in storage yet.'
                : `${analytics.completedTasks} of ${analytics.totalTasks} tasks successfully completed.`}
            </Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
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
  content: {
    padding: 22,
    gap: 16,
    paddingBottom: 40,
  },
  sectionHeader: {
    marginTop: 6,
  },
  sectionTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexBasis: '47%',
    flexGrow: 1,
    padding: 16,
    ...THEME.shadows.card,
  },
  metricValue: {
    color: THEME.colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
  },
  successText: {
    color: THEME.colors.success,
  },
  warningText: {
    color: THEME.colors.warning,
  },
  infoText: {
    color: THEME.colors.info,
  },
  errorText: {
    color: THEME.colors.error,
  },
  metricLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  rateCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    marginTop: 10,
    ...THEME.shadows.card,
  },
  rateTitle: {
    color: THEME.colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  rateValue: {
    color: THEME.colors.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 12,
  },
  progressBarContainer: {
    backgroundColor: THEME.colors.border,
    borderRadius: 6,
    height: 10,
    overflow: 'hidden',
    width: '100%',
    marginBottom: 12,
  },
  progressBarFill: {
    backgroundColor: THEME.colors.success,
    height: '100%',
  },
  rateDescription: {
    color: THEME.colors.textSecondary,
    fontSize: 13,
  },
});
