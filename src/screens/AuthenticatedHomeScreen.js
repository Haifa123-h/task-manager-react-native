import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PrimaryButton from '../components/PrimaryButton';
import { useAuth } from '../context/AuthProvider';

export default function AuthenticatedHomeScreen({ administrator = false }) {
  const { error, isSubmitting, logout, user } = useAuth();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <Text style={styles.heading}>
          {administrator ? 'Administrator Overview' : 'Your Tasks'}
        </Text>
        <Text style={styles.body}>
          {administrator
            ? 'Administrator monitoring features are not part of this milestone.'
            : 'Task-management workflows are coming in the next milestone.'}
        </Text>
        <Text style={styles.identity}>
          Signed in as {user ? user.fullName : 'unknown user'}
        </Text>
        {error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <PrimaryButton
          disabled={isSubmitting}
          onPress={logout}
          title={isSubmitting ? 'Signing Out...' : 'Sign Out'}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#FFFFFF',
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  heading: {
    color: '#102845',
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 12,
  },
  body: {
    color: '#65758B',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  identity: {
    color: '#33445A',
    fontSize: 14,
    marginBottom: 20,
  },
  error: {
    color: '#B42318',
    fontSize: 13,
    marginBottom: 12,
  },
});
