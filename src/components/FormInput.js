import { forwardRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

const FormInput = forwardRef(function FormInput(
  {
    label,
    value,
    onChangeText,
    placeholder,
    keyboardType = 'default',
    autoCapitalize = 'none',
    secureTextEntry = false,
    error,
    rightAccessory,
    returnKeyType = 'done',
    onSubmitEditing,
  },
  ref,
) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputContainer, error && styles.inputError]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          keyboardType={keyboardType}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmitEditing}
          placeholder={placeholder}
          placeholderTextColor="#8793A3"
          returnKeyType={returnKeyType}
          secureTextEntry={secureTextEntry}
          style={styles.input}
          value={value}
        />
        {rightAccessory}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
});

export default FormInput;

const styles = StyleSheet.create({
  container: {
    marginBottom: 13,
  },
  label: {
    color: '#33445A',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputContainer: {
    alignItems: 'center',
    backgroundColor: '#F0F3F6',
    borderColor: '#DDE4EB',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 50,
    paddingHorizontal: 15,
  },
  input: {
    color: '#172B45',
    flex: 1,
    fontSize: 15,
    minHeight: 48,
    paddingVertical: 10,
  },
  inputError: {
    borderColor: '#C94040',
  },
  error: {
    color: '#B42318',
    fontSize: 12,
    marginTop: 5,
  },
});
