import { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AuthHeader from '../components/AuthHeader';
import FormInput from '../components/FormInput';
import PasswordInput from '../components/PasswordInput';
import PrimaryButton from '../components/PrimaryButton';
import { useAuth } from '../context/AuthProvider';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const { clearError, error, isSubmitting, login } = useAuth();
  const passwordInputRef = useRef(null);

  const handleEmailChange = (value) => {
    setEmail(value);
    clearError();
    setErrors((current) => ({ ...current, email: undefined }));
  };

  const handlePasswordChange = (value) => {
    setPassword(value);
    clearError();
    setErrors((current) => ({ ...current, password: undefined }));
  };

  const handleSignIn = async () => {
    setErrors({});
    const result = await login({ email, password });
    setPassword('');
    if (!result.ok && result.error.fieldErrors) {
      setErrors(result.error.fieldErrors);
    }
  };

  const handleForgotPassword = () => {
    Alert.alert(
      'Password recovery',
      'Password recovery is not available in this release.',
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardAvoidingView}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <AuthHeader
            subtitle="Manage your task flows effortlessly."
            title="Sign In to Your Account"
            variant="login"
          />

          <View style={styles.form}>
            <FormInput
              autoCapitalize="none"
              error={errors.email}
              keyboardType="email-address"
              label="Email"
              onChangeText={handleEmailChange}
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              placeholder="Enter your email address"
              returnKeyType="next"
              value={email}
            />
            <PasswordInput
              error={errors.password}
              ref={passwordInputRef}
              onChangeText={handlePasswordChange}
              onSubmitEditing={() => handleSignIn()}
              returnKeyType="go"
              value={password}
            />
            {error ? (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {error}
              </Text>
            ) : null}
            <Pressable
              accessibilityLabel="Forgot password"
              accessibilityRole="button"
              hitSlop={8}
              onPress={handleForgotPassword}
              style={styles.forgotPassword}
            >
              <Text style={styles.link}>Forgot Password?</Text>
            </Pressable>
            <PrimaryButton
              disabled={isSubmitting}
              title={isSubmitting ? 'Signing In…' : 'Sign In'}
              onPress={handleSignIn}
            />
          </View>

          <View style={styles.accountPrompt}>
            <Text style={styles.promptText}>Don&apos;t have an account? </Text>
            <Pressable
              accessibilityLabel="Sign up for a Taskly account"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => navigation.navigate('Register')}
            >
              <Text style={styles.link}>Sign Up</Text>
            </Pressable>
          </View>
          <Pressable
            accessibilityLabel="Return to Welcome"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => navigation.popTo('Welcome')}
            style={styles.welcomeLink}
          >
            <Text style={styles.link}>Back to Welcome</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#FFFFFF',
    flex: 1,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 26,
    paddingVertical: 18,
  },
  form: {
    marginTop: 20,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginBottom: 15,
    marginTop: -4,
    paddingVertical: 4,
  },
  accountPrompt: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  welcomeLink: {
    alignSelf: 'center',
    marginTop: 14,
    paddingVertical: 4,
  },
  promptText: {
    color: '#52657A',
    fontSize: 14,
  },
  link: {
    color: '#2876C7',
    fontSize: 14,
    fontWeight: '700',
  },
  error: {
    color: '#B42318',
    fontSize: 13,
    marginBottom: 10,
  },
});
