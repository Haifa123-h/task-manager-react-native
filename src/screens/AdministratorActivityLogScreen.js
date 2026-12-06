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
import { createActivityService } from '../services/activityService';

export default function AdministratorActivityLogScreen() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchActivities = useCallback(async () => {
    try {
      setError(null);
      const activityService = createActivityService();
      const result = await activityService.getAllActivities();
      if (result.ok) {
        const sorted = [...result.data].sort(
          (a, b) => new Date(b.timestamp || b.createdAt || 0) - new Date(a.timestamp || a.createdAt || 0),
        );
        setActivities(sorted);
      } else {
        setError(result.error?.message || 'Failed to load activity log from storage.');
        setActivities([]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load activity log.');
      setActivities([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchActivities();
  };

  const filteredActivities = activities.filter((act) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const descMatch = act.description && act.description.toLowerCase().includes(q);
    const typeMatch = act.type && act.type.toLowerCase().includes(q);
    const actorMatch = act.actorName && act.actorName.toLowerCase().includes(q);
    return descMatch || typeMatch || actorMatch;
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerContainer}>
        <Text style={styles.headerTitle}>Activity Log</Text>
        <Text style={styles.headerSubtitle}>Persistent chronological record of system events</Text>

        <View style={styles.searchContainer}>
          <TextInput
            autoCapitalize="none"
            onChangeText={setSearchQuery}
            placeholder="Search activity by type or description..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            value={searchQuery}
          />
        </View>
      </View>

      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={THEME.colors.primary} size="large" />
          <Text style={styles.loadingText}>Loading activity records...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>Error: {error}</Text>
          <Pressable onPress={fetchActivities} style={styles.retryButton}>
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
          {filteredActivities.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No activity records found</Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery
                  ? 'No activities match your search query.'
                  : 'System and authentication events will appear here as they occur.'}
              </Text>
            </View>
          ) : (
            filteredActivities.map((item) => (
              <View key={item.id} style={styles.activityCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.typeBadge}>
                    <Text style={styles.typeBadgeText}>{item.type || 'EVENT'}</Text>
                  </View>
                  <Text style={styles.timestamp}>
                    {item.timestamp ? new Date(item.timestamp).toLocaleString() : 'Just now'}
                  </Text>
                </View>
                <Text style={styles.description}>{item.description}</Text>
                {item.actorName ? (
                  <Text style={styles.actorText}>Actor: {item.actorName}</Text>
                ) : null}
              </View>
            ))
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
    marginTop: 4,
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
  activityCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    ...THEME.shadows.card,
  },
  cardHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  typeBadge: {
    backgroundColor: '#E0F2FE',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  typeBadgeText: {
    color: '#0369A1',
    fontSize: 10,
    fontWeight: '800',
  },
  timestamp: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
  },
  description: {
    color: THEME.colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  actorText: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
  },
});
