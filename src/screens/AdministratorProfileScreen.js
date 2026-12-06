import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PrimaryButton from '../components/PrimaryButton';
import { THEME } from '../constants/theme';
import { useAuth } from '../context/AuthProvider';

export default function AdministratorProfileScreen({ navigation }) {
  const { error, isSubmitting, logout, user } = useAuth();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerContainer}>
        <Text style={styles.headerTitle}>Administrator Profile</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileCard}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitial}>
              {user && user.fullName ? user.fullName.charAt(0).toUpperCase() : 'A'}
            </Text>
          </View>
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeText}>ADMINISTRATOR</Text>
          </View>
          <Text style={styles.fullName}>{user ? user.fullName : 'Administrator'}</Text>
          <Text style={styles.email}>{user ? user.emailNormalized : 'admin@taskmanager.local'}</Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Account Details</Text>
        </View>

        <View style={styles.detailsContainer}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Account Role</Text>
            <Text style={styles.detailValue}>ADMINISTRATOR</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Account Status</Text>
            <View style={styles.statusValueRow}>
              <View style={styles.statusDot} />
              <Text style={styles.detailValue}>active</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>User Identifier</Text>
            <Text style={styles.detailValueMono} numberOfLines={1} ellipsizeMode="middle">
              {user ? user.id : 'N/A'}
            </Text>
          </View>

          <View style={[styles.detailRow, styles.lastRow]}>
            <Text style={styles.detailLabel}>Auth Version</Text>
            <Text style={styles.detailValue}>{user ? user.authVersion : 1}</Text>
          </View>
        </View>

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
  },
  content: {
    padding: 22,
    paddingBottom: 40,
  },
  profileCard: {
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 20,
    padding: 24,
    ...THEME.shadows.card,
  },
  avatarCircle: {
    alignItems: 'center',
    backgroundColor: THEME.colors.primary,
    borderRadius: 36,
    height: 72,
    justifyContent: 'center',
    marginBottom: 12,
    width: 72,
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
  },
  adminBadge: {
    backgroundColor: '#E0F2FE',
    borderRadius: 6,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  adminBadgeText: {
    color: '#0369A1',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  fullName: {
    color: THEME.colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 2,
    textAlign: 'center',
  },
  email: {
    color: THEME.colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  detailsContainer: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 24,
    overflow: 'hidden',
    ...THEME.shadows.card,
  },
  detailRow: {
    borderBottomColor: THEME.colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  detailLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
  detailValue: {
    color: THEME.colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
  },
  detailValueMono: {
    color: THEME.colors.textPrimary,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 180,
    textAlign: 'right',
  },
  statusValueRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  statusDot: {
    backgroundColor: '#16A34A',
    borderRadius: 4,
    height: 8,
    marginRight: 6,
    width: 8,
  },
  error: {
    color: THEME.colors.error,
    fontSize: 13,
    marginBottom: 16,
    textAlign: 'center',
  },
  footer: {
    marginTop: 10,
  },
});
