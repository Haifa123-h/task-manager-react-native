import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';
import PrimaryButton from '../components/PrimaryButton';
import { useAuth } from '../context/AuthProvider';
import AdministratorNavigator from './AdministratorNavigator';
import AdministratorSetupScreen from '../screens/AdministratorSetupScreen';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import UserDashboardScreen from '../screens/UserDashboardScreen';
import WelcomeScreen from '../screens/WelcomeScreen';

const Stack = createNativeStackNavigator();

function StartupScreen({ error, onRetry }) {
  return (
    <View style={styles.startup}>
      <Text style={styles.title}>TaskManager</Text>
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {error || 'Preparing your account...'}
      </Text>
      {error ? <PrimaryButton onPress={onRetry} title="Retry" /> : null}
    </View>
  );
}

export default function RootNavigator() {
  const { error, initialize, logout, status, user } = useAuth();

  if (status === 'loading' || status === 'error') {
    return <StartupScreen error={status === 'error' ? error : null} onRetry={initialize} />;
  }
  if (status === 'authenticated') {
    if (user && user.role === 'ADMINISTRATOR') {
      return <AdministratorNavigator />;
    }
    if (user && user.role === 'USER') {
      return <UserDashboardScreen />;
    }
    return (
      <View style={styles.startup}>
        <Text style={styles.title}>Role Verification Failed</Text>
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          Unexpected or missing account role. Access is restricted. Please sign out and log in again.
        </Text>
        <PrimaryButton onPress={logout} title="Sign Out" />
      </View>
    );
  }

  return (
    <Stack.Navigator
      initialRouteName="Welcome"
      screenOptions={{ headerShown: false }}
    >
      <Stack.Screen name="Welcome" component={WelcomeScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="AdministratorSetup" component={AdministratorSetupScreen} />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  startup: {
    backgroundColor: '#FFFFFF',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  title: {
    color: '#102845',
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 12,
  },
  message: {
    color: '#65758B',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
});
