import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BrandLogo from '../components/BrandLogo';
import PrimaryButton from '../components/PrimaryButton';
import WelcomeIllustration from '../components/WelcomeIllustration';
import { useAuth } from '../context/AuthProvider';

export default function WelcomeScreen({ navigation }) {
  const { height } = useWindowDimensions();
  const { error } = useAuth();
  const illustrationHeight = Math.min(250, Math.max(180, height * 0.28));

  const handleCreateAccount = () => {
    navigation.navigate('Register');
  };

  const handleLogIn = () => {
    navigation.navigate('Login');
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <WelcomeIllustration height={illustrationHeight} />

        <BrandLogo />

        <View style={styles.intro}>
          <Text style={styles.heading}>
            Achieve Your Goals.{'\n'}Effortlessly.
          </Text>
          <Text style={styles.description}>
            Your simple path to organized productivity and peace of mind.
          </Text>
        </View>
        {error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <View style={styles.footer}>
          <PrimaryButton
            title="Create Account"
            onPress={handleCreateAccount}
          />
          <View style={styles.loginRow}>
            <Text style={styles.loginPrompt}>Already have an account? </Text>
            <Pressable
              accessibilityLabel="Log in to your account"
              accessibilityRole="button"
              hitSlop={8}
              onPress={handleLogIn}
            >
              <Text style={styles.loginAction}>Log In</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#FFFFFF',
    flex: 1,
  },
  content: {
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingVertical: 14,
  },
  intro: {
    alignItems: 'center',
    marginTop: 8,
    maxWidth: 340,
  },
  heading: {
    color: '#102845',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 37,
    textAlign: 'center',
  },
  description: {
    color: '#65758B',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 12,
    maxWidth: 310,
    textAlign: 'center',
  },
  footer: {
    alignSelf: 'stretch',
    marginTop: 26,
  },
  loginRow: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 20,
  },
  loginPrompt: {
    color: '#65758B',
    fontSize: 14,
  },
  loginAction: {
    color: '#2876C7',
    fontSize: 14,
    fontWeight: '700',
  },
  error: {
    color: '#B42318',
    fontSize: 13,
    marginTop: 10,
    textAlign: 'center',
  },
});
