import { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import FormInput from './FormInput';

const PasswordInput = forwardRef(function PasswordInput(
  {
    label = 'Password',
    value,
    onChangeText,
    error,
    returnKeyType,
    onSubmitEditing,
  },
  ref,
) {
  const [visible, setVisible] = useState(false);

  const visibilityControl = (
    <Pressable
      accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => setVisible((current) => !current)}
    >
      <Text style={styles.visibilityLabel}>{visible ? 'Hide' : 'Show'}</Text>
    </Pressable>
  );

  return (
    <FormInput
      ref={ref}
      autoCapitalize="none"
      error={error}
      label={label}
      onChangeText={onChangeText}
      onSubmitEditing={onSubmitEditing}
      placeholder="Enter your password"
      returnKeyType={returnKeyType}
      rightAccessory={visibilityControl}
      secureTextEntry={!visible}
      value={value}
    />
  );
});

export default PasswordInput;

const styles = StyleSheet.create({
  visibilityLabel: {
    color: '#397DBE',
    fontSize: 13,
    fontWeight: '600',
    paddingLeft: 8,
  },
});
