import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PrimaryButton from '../components/PrimaryButton';
import { THEME } from '../constants/theme';
import { useAuth } from '../context/AuthProvider';
import { createUserRepository } from '../database/userRepository';
import { createActivityService } from '../services/activityService';

export default function AdministratorDashboardScreen({ navigation }) {
  const { error, isSubmitting, logout, user } = useAuth();
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0, admins: 0 });
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardError, setDashboardError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setDashboardError(null);
      const userRepo = createUserRepository();
      const activityService = createActivityService();

      const [usersResult, activitiesResult] = await Promise.all([
        userRepo.getAll(),
        activityService.getAllActivities(),
      ]);

      if (usersResult.ok) {
        const users = usersResult.data;
        const total = users.length;
        const active = users.filter((u) => u.accountStatus === 'active').length;
        const inactive = users.filter((u) => u.accountStatus !== 'active').length;
        const admins = users.filter((u) => u.role === 'ADMINISTRATOR').length;
        setStats({ total, active, inactive, admins });
      }

      if (activitiesResult.ok) {
        const sorted = [...activitiesResult.data].sort(
          (a, b) => new Date(b.timestamp || b.createdAt || 0) - new Date(a.timestamp || a.createdAt || 0),
        );
        setActivities(sorted.slice(0, 5));
      } else {
        setDashboardError(activitiesResult.error?.message || 'Failed to load activity records.');
      }
    } catch (err) {
      setDashboardError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const currentDateFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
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
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View>
              <View style={styles.adminBadge}>
                <Text style={styles.adminBadgeText}>ADMINISTRATOR</Text>
              </View>
              <Text style={styles.name}>{user ? user.fullName : 'Administrator'}</Text>
            </View>
            <View style={styles.dateBadge}>
              <Text style={styles.dateText}>{currentDateFormatted}</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>System monitoring and user management console</Text>
        </View>

        <View style={styles.quickActionsContainer}>
          <Text style={styles.sectionTitle}>Administration Shortcuts</Text>
          <View style={styles.actionButtonsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Users')}
              style={({ pressed }) => [styles.actionButton, pressed && styles.actionButtonPressed]}
            >
              <Text style={styles.actionButtonIcon}>👥</Text>
              <Text style={styles.actionButtonText}>Manage Users</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Profile')}
              style={({ pressed }) => [styles.actionButton, pressed && styles.actionButtonPressed]}
            >
              <Text style={styles.actionButtonIcon}>🛡️</Text>
              <Text style={styles.actionButtonText}>Admin Profile</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.metricsContainer}>
          <View style={styles.metricCard}>
            <Text style={styles.metricValue}>{stats.total}</Text>
            <Text style={styles.metricLabel}>Total Users</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={[styles.metricValue, styles.activeText]}>{stats.active}</Text>
            <Text style={styles.metricLabel}>Active Users</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={[styles.metricValue, styles.inactiveText]}>{stats.inactive}</Text>
            <Text style={styles.metricLabel}>Inactive Users</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={[styles.metricValue, styles.adminText]}>{stats.admins}</Text>
            <Text style={styles.metricLabel}>Admins</Text>
          </View>
        </View>

        <View style={styles.statusBox}>
          <View style={styles.statusRow}>
            <View style={[styles.statusIndicator, dashboardError && styles.statusIndicatorError]} />
            <Text style={styles.statusTitle}>
              {dashboardError ? 'System Status: Storage Warning' : 'System Status: Storage Foundation Online'}
            </Text>
          </View>
          <Text style={styles.statusDetail}>
            {dashboardError ? dashboardError : 'AsyncStorage and local persistence adapters active.'}
          </Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Activity Log</Text>
          <Pressable onPress={() => navigation.navigate('Activity')}>
            <Text style={styles.sectionAction}>View All ›</Text>
          </Pressable>
        </View>

        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color={THEME.colors.primary} size="small" />
            <Text style={styles.loadingText}>Loading activity records...</Text>
          </View>
        ) : activities.length === 0 ? (
          <View style={styles.emptyActivityCard}>
            <Text style={styles.emptyActivityText}>No recorded system activities yet.</Text>
          </View>
        ) : (
          <View style={styles.activityList}>
            {activities.map((item) => (
              <View key={item.id} style={styles.activityCard}>
                <View style={styles.activityDot} />
                <View style={styles.activityInfo}>
                  <Text style={styles.activityEvent}>{item.description}</Text>
                  <Text style={styles.activityTime}>
                    {item.timestamp ? new Date(item.timestamp).toLocaleString() : 'Just now'} • {item.type}
                  </Text>
                </View>
              </View>
            ))}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: THEME.colors.background,
    flex: 1,
  },
  content: {
    paddingHorizontal: 22,
    paddingVertical: 18,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 20,
  },
  headerTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  adminBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E0F2FE',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 6,
  },
  adminBadgeText: {
    color: '#0369A1',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  name: {
    color: '#0F172A',
    fontSize: 24,
    fontWeight: '800',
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
  },
  quickActionsContainer: {
    marginBottom: 20,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  actionButton: {
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 16,
    ...THEME.shadows.card,
  },
  actionButtonPressed: {
    backgroundColor: '#F1F5F9',
  },
  actionButtonIcon: {
    fontSize: 22,
    marginBottom: 6,
  },
  actionButtonText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  metricsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 22,
  },
  metricCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexBasis: '47%',
    flexGrow: 1,
    padding: 14,
    ...THEME.shadows.card,
  },
  metricValue: {
    color: '#0F172A',
    fontSize: 22,
    fontWeight: '800',
  },
  activeText: {
    color: '#16A34A',
  },
  inactiveText: {
    color: '#D97706',
  },
  adminText: {
    color: '#0284C7',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  statusBox: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginBottom: 22,
    ...THEME.shadows.card,
  },
  statusRow: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 4,
  },
  statusIndicator: {
    backgroundColor: '#16A34A',
    borderRadius: 5,
    height: 10,
    marginRight: 8,
    width: 10,
  },
  statusIndicatorError: {
    backgroundColor: '#DC2626',
  },
  statusTitle: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
  },
  statusDetail: {
    color: '#64748B',
    fontSize: 13,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '700',
  },
  sectionAction: {
    color: '#2563EB',
    fontSize: 13,
    fontWeight: '600',
  },
  loadingContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  loadingText: {
    color: '#64748B',
    fontSize: 13,
  },
  emptyActivityCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyActivityText: {
    color: '#64748B',
    fontSize: 14,
  },
  activityList: {
    gap: 10,
    marginBottom: 24,
  },
  activityCard: {
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    padding: 14,
    ...THEME.shadows.card,
  },
  activityDot: {
    backgroundColor: '#3983DB',
    borderRadius: 3,
    height: 6,
    marginRight: 12,
    width: 6,
  },
  activityInfo: {
    flex: 1,
  },
  activityEvent: {
    color: '#1E293B',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  activityTime: {
    color: '#64748B',
    fontSize: 11,
  },
  error: {
    color: '#B42318',
    fontSize: 13,
    marginBottom: 16,
    textAlign: 'center',
  },
  footer: {
    marginTop: 10,
  },
});
