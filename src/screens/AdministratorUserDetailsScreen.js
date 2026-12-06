import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { THEME } from '../constants/theme';
import { createUserRepository } from '../database/userRepository';

export default function AdministratorUserDetailsScreen({ route, navigation }) {
  const { userId } = route.params || {};
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function loadUser() {
      if (!userId) {
        setError('No user identifier provided.');
        setLoading(false);
        return;
      }
      try {
        const repo = createUserRepository();
        const result = await repo.getById(userId);
        if (result.ok) {
          setUser(result.data);
        } else {
          setError(result.error?.message || 'User account not found.');
        }
      } catch (err) {
        setError(err.message || 'Failed to retrieve user details.');
      } finally {
        setLoading(false);
      }
    }
    loadUser();
  }, [userId]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerContainer}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>User Account Details</Text>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={THEME.colors.info} size="large" />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      ) : error || !user ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{error || 'User record not found.'}</Text>
          <Pressable onPress={() => navigation.goBack()} style={styles.backActionBtn}>
            <Text style={styles.backActionBtnText}>Return to Manage Users</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.profileCard}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitial}>
                {user.fullName ? user.fullName.charAt(0).toUpperCase() : 'U'}
              </Text>
            </View>
            <Text style={styles.fullName}>{user.fullName}</Text>
            <Text style={styles.email}>{user.emailNormalized}</Text>
            <View
              style={[
                styles.roleBadge,
                user.role === 'ADMINISTRATOR' ? styles.adminBadge : styles.userBadge,
              ]}
            >
              <Text
                style={[
                  styles.roleBadgeText,
                  user.role === 'ADMINISTRATOR' ? styles.adminBadgeText : styles.userBadgeText,
                ]}
              >
                {user.role}
              </Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Account Information</Text>
          </View>

          <View style={styles.detailsContainer}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Account Status</Text>
              <View style={styles.statusValueRow}>
                <View
                  style={[
                    styles.statusDot,
                    user.accountStatus === 'active' ? styles.activeDot : styles.inactiveDot,
                  ]}
                />
                <Text style={styles.detailValue}>{user.accountStatus}</Text>
              </View>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>User Identifier</Text>
              <Text style={styles.detailValueMono} numberOfLines={1} ellipsizeMode="middle">
                {user.id}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Auth Version</Text>
              <Text style={styles.detailValue}>{user.authVersion}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Registered At</Text>
              <Text style={styles.detailValue}>
                {user.createdAt ? new Date(user.createdAt).toLocaleString() : 'N/A'}
              </Text>
            </View>

            <View style={[styles.detailRow, styles.lastRow]}>
              <Text style={styles.detailLabel}>Last Updated</Text>
              <Text style={styles.detailValue}>
                {user.updatedAt ? new Date(user.updatedAt).toLocaleString() : 'N/A'}
              </Text>
            </View>
          </View>

          <View style={styles.securityNotice}>
            <Text style={styles.securityNoticeText}>
              🔒 Authentication secrets (passwords, salts, hashes) are securely stored and never exposed in profile records.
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
    alignItems: 'center',
    borderBottomColor: THEME.colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: THEME.spacing.xl,
    paddingVertical: THEME.spacing.md,
  },
  backButton: {
    marginRight: THEME.spacing.md,
    paddingVertical: 4,
  },
  backButtonText: {
    color: THEME.colors.info,
    fontSize: THEME.typography.fontSizes.md,
    fontWeight: '600',
  },
  headerTitle: {
    color: THEME.colors.textPrimary,
    fontSize: THEME.typography.fontSizes.xl,
    fontWeight: '800',
  },
  centerContainer: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: THEME.spacing.xxxl,
  },
  loadingText: {
    color: THEME.colors.textSecondary,
    fontSize: THEME.typography.fontSizes.md,
    marginTop: THEME.spacing.md,
  },
  errorText: {
    color: THEME.colors.error,
    fontSize: THEME.typography.fontSizes.md,
    textAlign: 'center',
    marginBottom: THEME.spacing.lg,
  },
  backActionBtn: {
    backgroundColor: THEME.colors.primary,
    borderRadius: THEME.borderRadius.md,
    paddingHorizontal: THEME.spacing.xl,
    paddingVertical: THEME.spacing.sm,
  },
  backActionBtnText: {
    color: THEME.colors.textPrimary,
    fontSize: THEME.typography.fontSizes.md,
    fontWeight: '700',
  },
  content: {
    padding: THEME.spacing.xl,
  },
  profileCard: {
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: THEME.borderRadius.lg,
    borderWidth: 1,
    marginBottom: THEME.spacing.xl,
    padding: THEME.spacing.xxl,
    ...THEME.shadows.card,
  },
  avatarCircle: {
    alignItems: 'center',
    backgroundColor: THEME.colors.primary,
    borderRadius: 36,
    height: 72,
    justifyContent: 'center',
    marginBottom: THEME.spacing.md,
    width: 72,
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
  },
  fullName: {
    color: THEME.colors.textPrimary,
    fontSize: THEME.typography.fontSizes.xxl,
    fontWeight: '800',
    marginBottom: 2,
    textAlign: 'center',
  },
  email: {
    color: THEME.colors.textSecondary,
    fontSize: THEME.typography.fontSizes.md,
    marginBottom: THEME.spacing.md,
    textAlign: 'center',
  },
  roleBadge: {
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  adminBadge: {
    backgroundColor: '#0369A1',
  },
  userBadge: {
    backgroundColor: '#334155',
  },
  roleBadgeText: {
    color: '#E0F2FE',
    fontSize: 11,
    fontWeight: '800',
  },
  sectionHeader: {
    marginBottom: THEME.spacing.md,
  },
  sectionTitle: {
    color: THEME.colors.textPrimary,
    fontSize: THEME.typography.fontSizes.lg,
    fontWeight: '700',
  },
  detailsContainer: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: THEME.borderRadius.lg,
    borderWidth: 1,
    marginBottom: THEME.spacing.xl,
    overflow: 'hidden',
    ...THEME.shadows.card,
  },
  detailRow: {
    borderBottomColor: THEME.colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: THEME.spacing.lg,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  detailLabel: {
    color: THEME.colors.textSecondary,
    fontSize: THEME.typography.fontSizes.md,
    fontWeight: '500',
  },
  detailValue: {
    color: THEME.colors.textPrimary,
    fontSize: THEME.typography.fontSizes.md,
    fontWeight: '600',
    textAlign: 'right',
  },
  detailValueMono: {
    color: THEME.colors.textPrimary,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: THEME.typography.fontSizes.sm,
    fontWeight: '600',
    maxWidth: 180,
    textAlign: 'right',
  },
  statusValueRow: {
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
    backgroundColor: THEME.colors.success,
  },
  inactiveDot: {
    backgroundColor: THEME.colors.warning,
  },
  securityNotice: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderRadius: THEME.borderRadius.md,
    borderWidth: 1,
    padding: THEME.spacing.md,
  },
  securityNoticeText: {
    color: THEME.colors.textSecondary,
    fontSize: THEME.typography.fontSizes.xs,
    lineHeight: 18,
    textAlign: 'center',
  },
});
