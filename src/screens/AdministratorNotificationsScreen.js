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
import { THEME } from '../constants/theme';
import { createNotificationRepository } from '../database/notificationRepository';

export default function AdministratorNotificationsScreen() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchNotifications = useCallback(async () => {
    try {
      setError(null);
      const repo = createNotificationRepository();
      const result = await repo.getAll();
      if (result.ok) {
        const sorted = [...result.data].sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
        );
        setNotifications(sorted);
      } else {
        setError(result.error?.message || 'Failed to load notifications.');
      }
    } catch (err) {
      setError(err.message || 'Failed to load notifications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchNotifications();
  };

  const handleMarkAsRead = async (id) => {
    try {
      const repo = createNotificationRepository();
      const result = await repo.markAsRead(id);
      if (result.ok) {
        setNotifications((current) =>
          current.map((n) => (n.id === id ? { ...n, read: true } : n)),
        );
      }
    } catch (_err) {
      // Ignore
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const repo = createNotificationRepository();
      const result = await repo.markAllAsRead();
      if (result.ok) {
        setNotifications((current) => current.map((n) => ({ ...n, read: true })));
      }
    } catch (_err) {
      // Ignore
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerContainer}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>Notifications</Text>
            <Text style={styles.headerSubtitle}>
              {unreadCount > 0 ? `${unreadCount} unread notification(s)` : 'All caught up'}
            </Text>
          </View>
          {unreadCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={handleMarkAllAsRead}
              style={styles.markAllButton}
            >
              <Text style={styles.markAllButtonText}>Mark all read</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={THEME.colors.primary} size="large" />
          <Text style={styles.loadingText}>Loading notifications...</Text>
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
          {notifications.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No notifications</Text>
              <Text style={styles.emptySubtitle}>
                System alerts and real event notifications will appear here.
              </Text>
            </View>
          ) : (
            notifications.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => !item.read && handleMarkAsRead(item.id)}
                style={[styles.notificationCard, !item.read && styles.unreadCard]}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.titleRow}>
                    {!item.read ? <View style={styles.unreadDot} /> : null}
                    <Text style={[styles.cardTitle, !item.read && styles.unreadTitle]}>
                      {item.title}
                    </Text>
                  </View>
                  <Text style={styles.timestamp}>
                    {item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                  </Text>
                </View>
                <Text style={styles.cardDescription}>{item.description}</Text>
              </Pressable>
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
  headerTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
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
  markAllButton: {
    backgroundColor: THEME.colors.background,
    borderColor: THEME.colors.border,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  markAllButtonText: {
    color: THEME.colors.primary,
    fontSize: 13,
    fontWeight: '600',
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
  notificationCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    ...THEME.shadows.card,
  },
  unreadCard: {
    borderColor: THEME.colors.primary,
    backgroundColor: '#F0F9FF',
  },
  cardHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flex: 1,
    marginRight: 8,
  },
  unreadDot: {
    backgroundColor: THEME.colors.primary,
    borderRadius: 4,
    height: 8,
    marginRight: 8,
    width: 8,
  },
  cardTitle: {
    color: THEME.colors.textSecondary,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  unreadTitle: {
    color: THEME.colors.textPrimary,
  },
  timestamp: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
  },
  cardDescription: {
    color: THEME.colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
});
