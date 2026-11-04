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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen({ navigation }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const passwordInputRef = useRef(null);

  const handleIdentifierChange = (value) => {
    setIdentifier(value);
    setErrors((current) => ({ ...current, identifier: undefined }));
  };

  const handlePasswordChange = (value) => {
    setPassword(value);
    setErrors((current) => ({ ...current, password: undefined }));
  };

  const handleSignIn = () => {
    const nextErrors = {};
    const trimmedIdentifier = identifier.trim();

    if (!trimmedIdentifier) {
      nextErrors.identifier = 'Enter your email or username.';
    } else if (trimmedIdentifier.includes('@') && !EMAIL_PATTERN.test(trimmedIdentifier)) {
      nextErrors.identifier = 'Enter a valid email address or username.';
    }

    if (!password) {
      nextErrors.password = 'Enter your password.';
    } else if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    Alert.alert(
      'Sign in unavailable',
      'Authentication will be connected to SQLite later.',
    );
  };

  const handleForgotPassword = () => {
    Alert.alert(
      'Password recovery',
      'Password recovery will be available when authentication is implemented.',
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
              error={errors.identifier}
              keyboardType="email-address"
              label="Email or Username"
              onChangeText={handleIdentifierChange}
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              placeholder="Enter your email or username"
              returnKeyType="next"
              value={identifier}
            />
            <PasswordInput
              error={errors.password}
              ref={passwordInputRef}
              onChangeText={handlePasswordChange}
              onSubmitEditing={handleSignIn}
              returnKeyType="go"
              value={password}
            />
            <Pressable
              accessibilityLabel="Forgot password"
              accessibilityRole="button"
              hitSlop={8}
              onPress={handleForgotPassword}
              style={styles.forgotPassword}
            >
              <Text style={styles.link}>Forgot Password?</Text>
            </Pressable>
            <PrimaryButton title="Sign In" onPress={handleSignIn} />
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
  promptText: {
    color: '#52657A',
    fontSize: 14,
  },
  link: {
    color: '#2876C7',
    fontSize: 14,
    fontWeight: '700',
  },
});
