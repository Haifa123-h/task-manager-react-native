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

export default function RegisterScreen({ navigation }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState({});
  const { clearError, error, isSubmitting, register } = useAuth();
  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const confirmationInputRef = useRef(null);

  const updateField = (field, setValue) => (value) => {
    setValue(value);
    clearError();
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleTermsToggle = () => {
    setAcceptedTerms((current) => !current);
    setErrors((current) => ({ ...current, terms: undefined }));
  };

  const handleCreateAccount = async () => {
    setErrors({});
    try {
      const result = await register({
        fullName,
        email,
        password,
        confirmation,
        termsAccepted: acceptedTerms,
      });
      if (!result.ok && result.error.fieldErrors) {
        setErrors(result.error.fieldErrors);
      }
    } finally {
      setPassword('');
      setConfirmation('');
    }
  };

  const handleSocialPress = (provider) => {
    Alert.alert(
      `${provider} sign-in unavailable`,
      `${provider} integration has not been implemented.`,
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
            subtitle="Sign up to start effortlessly managing tasks."
            title="Create Your Account"
            variant="register"
          />

          <View style={styles.form}>
            <FormInput
              autoCapitalize="words"
              error={errors.fullName}
              label="Full Name"
              onChangeText={updateField('fullName', setFullName)}
              onSubmitEditing={() => emailInputRef.current?.focus()}
              placeholder="Enter your full name"
              returnKeyType="next"
              value={fullName}
            />
            <FormInput
              error={errors.email}
              keyboardType="email-address"
              label="Email"
              onChangeText={updateField('email', setEmail)}
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              placeholder="Enter your email address"
              returnKeyType="next"
              ref={emailInputRef}
              value={email}
            />
            <PasswordInput
              error={errors.password}
              ref={passwordInputRef}
              onChangeText={updateField('password', setPassword)}
              onSubmitEditing={() => confirmationInputRef.current?.focus()}
              returnKeyType="next"
              value={password}
            />
            <PasswordInput
              error={errors.confirmation}
              label="Confirm Password"
              ref={confirmationInputRef}
              onChangeText={updateField('confirmation', setConfirmation)}
              onSubmitEditing={handleCreateAccount}
              returnKeyType="done"
              value={confirmation}
            />

            <View style={styles.termsContainer}>
              <Pressable
                accessibilityLabel="Accept Terms of Service"
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedTerms }}
                hitSlop={8}
                onPress={handleTermsToggle}
                style={[
                  styles.checkbox,
                  acceptedTerms && styles.checkboxChecked,
                  errors.terms && styles.checkboxError,
                ]}
              >
                {acceptedTerms ? (
                  <Text style={styles.checkboxCheck}>✓</Text>
                ) : null}
              </Pressable>
              <Text style={styles.termsText}>
                I agree to the <Text style={styles.termsEmphasis}>Terms of Service</Text>
              </Text>
            </View>
            {errors.terms ? (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {errors.terms}
              </Text>
            ) : null}

            {error ? (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {error}
              </Text>
            ) : null}
            <PrimaryButton
              disabled={isSubmitting}
              title={isSubmitting ? 'Creating Account...' : 'Create Account'}
              onPress={handleCreateAccount}
            />
          </View>

          <View style={styles.separator}>
            <View style={styles.separatorLine} />
            <Text style={styles.separatorLabel}>Or continue with</Text>
            <View style={styles.separatorLine} />
          </View>

          <View style={styles.socialButtons}>
            <Pressable
              accessibilityLabel="Continue with Google (not implemented)"
              accessibilityRole="button"
              onPress={() => handleSocialPress('Google')}
              style={({ pressed }) => [
                styles.socialButton,
                pressed && styles.socialButtonPressed,
              ]}
            >
              <Text style={styles.googleMark}>G</Text>
              <Text style={styles.socialLabel}>Google</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Continue with Apple (not implemented)"
              accessibilityRole="button"
              onPress={() => handleSocialPress('Apple')}
              style={({ pressed }) => [
                styles.socialButton,
                pressed && styles.socialButtonPressed,
              ]}
            >
              <Text style={styles.socialLabel}>Apple</Text>
            </Pressable>
          </View>

          <View style={styles.accountPrompt}>
            <Text style={styles.promptText}>Already have an account? </Text>
            <Pressable
              accessibilityLabel="Log in to your Taskly account"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => navigation.navigate('Login')}
            >
              <Text style={styles.link}>Log In</Text>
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
    paddingVertical: 14,
  },
  form: {
    marginTop: 12,
  },
  termsContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 7,
    marginTop: 1,
  },
  checkbox: {
    alignItems: 'center',
    borderColor: '#AAB8C8',
    borderRadius: 4,
    borderWidth: 1.5,
    height: 21,
    justifyContent: 'center',
    marginRight: 9,
    width: 21,
  },
  checkboxChecked: {
    backgroundColor: '#3983DB',
    borderColor: '#3983DB',
  },
  checkboxError: {
    borderColor: '#C94040',
  },
  checkboxCheck: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 18,
  },
  termsText: {
    color: '#52657A',
    flex: 1,
    fontSize: 13,
  },
  termsEmphasis: {
    color: '#2876C7',
    fontWeight: '600',
  },
  error: {
    color: '#B42318',
    fontSize: 12,
    marginBottom: 10,
  },
  separator: {
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: 19,
  },
  separatorLine: {
    backgroundColor: '#DDE4EB',
    flex: 1,
    height: 1,
  },
  separatorLabel: {
    color: '#65758B',
    fontSize: 12,
    marginHorizontal: 12,
  },
  socialButtons: {
    flexDirection: 'row',
    marginTop: 12,
  },
  socialButton: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#DDE4EB',
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    height: 48,
    justifyContent: 'center',
  },
  socialButtonPressed: {
    backgroundColor: '#F3F7FB',
  },
  googleMark: {
    color: '#4285F4',
    fontSize: 17,
    fontWeight: '800',
    marginRight: 8,
  },
  socialLabel: {
    color: '#253B55',
    fontSize: 14,
    fontWeight: '600',
  },
  accountPrompt: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 17,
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
});
