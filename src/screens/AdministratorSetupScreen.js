import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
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

export default function AdministratorSetupScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState({});
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const confirmationRef = useRef(null);
  const { clearError, createAdministrator, error, isSubmitting } = useAuth();

  const submit = async () => {
    setErrors({});
    try {
      const result = await createAdministrator({
        fullName,
        email,
        password,
        confirmation,
      });
      if (!result.ok && result.error.fieldErrors) {
        setErrors(result.error.fieldErrors);
      }
    } finally {
      setPassword('');
      setConfirmation('');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <AuthHeader
            subtitle="Create the single administrator account for this device."
            title="Administrator Setup"
            variant="register"
          />
          <View style={styles.form}>
            <FormInput
              autoCapitalize="words"
              error={errors.fullName}
              label="Full Name"
              onChangeText={(value) => {
                setFullName(value);
                clearError();
              }}
              onSubmitEditing={() => emailRef.current?.focus()}
              placeholder="Enter your full name"
              returnKeyType="next"
              value={fullName}
            />
            <FormInput
              error={errors.email}
              keyboardType="email-address"
              label="Email"
              onChangeText={(value) => {
                setEmail(value);
                clearError();
              }}
              onSubmitEditing={() => passwordRef.current?.focus()}
              placeholder="Enter your email address"
              ref={emailRef}
              returnKeyType="next"
              value={email}
            />
            <PasswordInput
              error={errors.password}
              onChangeText={(value) => {
                setPassword(value);
                clearError();
              }}
              onSubmitEditing={() => confirmationRef.current?.focus()}
              ref={passwordRef}
              returnKeyType="next"
              value={password}
            />
            <PasswordInput
              error={errors.confirmation}
              label="Confirm Password"
              onChangeText={(value) => {
                setConfirmation(value);
                clearError();
              }}
              onSubmitEditing={submit}
              ref={confirmationRef}
              returnKeyType="done"
              value={confirmation}
            />
            {error ? (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {error}
              </Text>
            ) : null}
            <PrimaryButton
              disabled={isSubmitting}
              onPress={submit}
              title={isSubmitting ? 'Setting Up...' : 'Create Administrator'}
            />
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
  flex: {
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
  error: {
    color: '#B42318',
    fontSize: 13,
    marginBottom: 10,
  },
});
