import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { createUserRepository } from '../database/userRepository';
import { createActivityService } from '../services/activityService';
import { useAuth } from '../context/AuthProvider';

export default function AdministratorManageUsersScreen({ navigation }) {
  const { user: currentAdmin } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState('all'); // 'all', 'active', 'inactive'

  const fetchUsers = useCallback(async () => {
    try {
      setError(null);
      const repo = createUserRepository();
      const result = await repo.getAll();
      if (result.ok) {
        setUsers(result.data);
      } else {
        setError(result.error?.message || 'Failed to load user accounts.');
      }
    } catch (err) {
      setError(err.message || 'Failed to load user accounts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchUsers();
  };

  const handleToggleStatus = async (targetUser) => {
    const newStatus = targetUser.accountStatus === 'active' ? 'suspended' : 'active';

    if (targetUser.role === 'ADMINISTRATOR' && newStatus !== 'active') {
      const activeAdmins = users.filter(
        (u) => u.role === 'ADMINISTRATOR' && u.accountStatus === 'active',
      );
      if (activeAdmins.length <= 1) {
        Alert.alert(
          'Action Restricted',
          'Cannot deactivate or suspend the last active administrator account.',
        );
        return;
      }
    }

    try {
      const repo = createUserRepository();
      const patch = {
        accountStatus: newStatus,
        updatedAt: new Date().toISOString(),
      };
      const result = await repo.update(targetUser.id, patch);
      if (result.ok) {
        setUsers((current) =>
          current.map((u) => (u.id === targetUser.id ? { ...u, accountStatus: newStatus } : u)),
        );
        const activityService = createActivityService();
        await activityService.record(
          'USER_STATUS_CHANGE',
          `Administrator ${currentAdmin?.fullName || 'Admin'} changed account status for ${targetUser.fullName} to ${newStatus}`,
          currentAdmin?.id,
          currentAdmin?.fullName,
          targetUser.id,
          { newStatus },
        );
      } else {
        Alert.alert('Error', result.error?.message || 'Failed to update account status.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to update account status.');
    }
  };

  const filteredUsers = users.filter((user) => {
    if (filter === 'active' && user.accountStatus !== 'active') return false;
    if (filter === 'inactive' && user.accountStatus === 'active') return false;

    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const nameMatch = user.fullName && user.fullName.toLowerCase().includes(q);
      const emailMatch = user.emailNormalized && user.emailNormalized.toLowerCase().includes(q);
      if (!nameMatch && !emailMatch) return false;
    }

    return true;
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerContainer}>
        <Text style={styles.headerTitle}>User Management</Text>
        <Text style={styles.headerSubtitle}>View, search, and manage registered accounts</Text>

        <View style={styles.searchContainer}>
          <TextInput
            autoCapitalize="none"
            onChangeText={setSearchQuery}
            placeholder="Search by name or email..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            value={searchQuery}
          />
        </View>

        <View style={styles.filterRow}>
          {['all', 'active', 'inactive'].map((tab) => (
            <Pressable
              key={tab}
              accessibilityRole="button"
              onPress={() => setFilter(tab)}
              style={[styles.filterTab, filter === tab && styles.filterTabActive]}
            >
              <Text
                style={[styles.filterTabText, filter === tab && styles.filterTabTextActive]}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={THEME.colors.primary} size="large" />
          <Text style={styles.loadingText}>Loading user records...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={fetchUsers} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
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
          {filteredUsers.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No users found</Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery || filter !== 'all'
                  ? 'Try adjusting your search query or status filter.'
                  : 'There are no registered accounts in the database yet.'}
              </Text>
            </View>
          ) : (
            filteredUsers.map((item) => {
              const isActive = item.accountStatus === 'active';
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => navigation.navigate('AdminUserDetails', { userId: item.id })}
                  style={({ pressed }) => [styles.userCard, pressed && styles.cardPressed]}
                >
                  <View style={styles.userInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.userName}>{item.fullName}</Text>
                      <View
                        style={[
                          styles.roleBadge,
                          item.role === 'ADMINISTRATOR' ? styles.adminBadge : styles.userBadge,
                        ]}
                      >
                        <Text
                          style={[
                            styles.roleBadgeText,
                            item.role === 'ADMINISTRATOR' ? styles.adminBadgeText : styles.userBadgeText,
                          ]}
                        >
                          {item.role}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.userEmail}>{item.emailNormalized}</Text>
                    <View style={styles.statusRow}>
                      <View
                        style={[
                          styles.statusDot,
                          isActive ? styles.activeDot : styles.inactiveDot,
                        ]}
                      />
                      <Text style={styles.statusText}>Status: {item.accountStatus}</Text>
                    </View>
                  </View>
                  <View style={styles.cardActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={(e) => {
                        e.stopPropagation();
                        handleToggleStatus(item);
                      }}
                      style={[
                        styles.toggleButton,
                        isActive ? styles.suspendButton : styles.activateButton,
                      ]}
                    >
                      <Text style={styles.toggleButtonText}>
                        {isActive ? 'Suspend' : 'Activate'}
                      </Text>
                    </Pressable>
                  </View>
                </Pressable>
              );
            })
          )}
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
    marginBottom: 12,
  },
  retryButton: {
    backgroundColor: THEME.colors.primary,
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryButtonText: {
    color: THEME.colors.surface,
    fontSize: 14,
    fontWeight: '700',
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
  userCard: {
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    ...THEME.shadows.card,
  },
  cardPressed: {
    backgroundColor: '#F1F5F9',
  },
  userInfo: {
    flex: 1,
    marginRight: 12,
  },
  nameRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  userName: {
    color: THEME.colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  roleBadge: {
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  adminBadge: {
    backgroundColor: '#E0F2FE',
  },
  userBadge: {
    backgroundColor: '#E2E8F0',
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0369A1',
  },
  userEmail: {
    color: THEME.colors.textSecondary,
    fontSize: 13,
    marginBottom: 8,
  },
  statusRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  statusDot: {
    borderRadius: 4,
    height: 8,
    marginRight: 6,
    width: 8,
  },
  activeDot: {
    backgroundColor: '#16A34A',
  },
  inactiveDot: {
    backgroundColor: '#D97706',
  },
  statusText: {
    color: THEME.colors.textSecondary,
    fontSize: 12,
  },
  cardActions: {
    justifyContent: 'center',
  },
  toggleButton: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  suspendButton: {
    backgroundColor: '#FEE2E2',
  },
  activateButton: {
    backgroundColor: '#DCFCE7',
  },
  toggleButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
