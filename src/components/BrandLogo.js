import { StyleSheet, Text, View } from 'react-native';

export default function BrandLogo() {
  return (
    <View
      accessible
      accessibilityLabel="Taskly"
      style={styles.container}
    >
      <Text accessibilityElementsHidden style={styles.mark}>
        ↗
      </Text>
      <Text accessibilityElementsHidden style={styles.name}>
        Taskly
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  mark: {
    color: '#3182CE',
    fontSize: 33,
    fontWeight: '800',
    lineHeight: 38,
    marginRight: 5,
  },
  name: {
    color: '#142C50',
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
});
