import { StyleSheet, Text, View } from 'react-native';

function Checkmark({ highlighted = false, style }) {
  return (
    <View
      style={[
        styles.checkmark,
        highlighted ? styles.highlightedCheckmark : styles.regularCheckmark,
        style,
      ]}
    >
      <Text
        accessibilityElementsHidden
        style={[
          styles.check,
          highlighted ? styles.highlightedCheck : styles.regularCheck,
        ]}
      >
        ✓
      </Text>
    </View>
  );
}

export default function WelcomeIllustration({ height }) {
  return (
    <View
      accessible
      accessibilityLabel="Illustration of a person completing a stack of tasks"
      style={[styles.canvas, { height }]}
    >
      <View style={styles.backdrop} />
      <Text accessibilityElementsHidden style={styles.sparkle}>
        ✦
      </Text>

      <Checkmark highlighted style={styles.checkOne} />
      <Checkmark style={styles.checkTwo} />
      <Checkmark style={styles.checkThree} />
      <Checkmark highlighted style={styles.checkFour} />
      <Checkmark style={styles.checkFive} />
      <Checkmark highlighted style={styles.checkSix} />

      <View style={styles.person}>
        <View style={styles.head} />
        <View style={styles.hair} />
        <View style={styles.body} />
        <View style={styles.arm} />
        <View style={styles.legBack} />
        <View style={styles.legFront} />
      </View>

      <View style={styles.ground} />
      <View style={styles.floatingDot} />
      <View style={styles.floatingDotSmall} />
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    alignSelf: 'center',
    maxWidth: 360,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  backdrop: {
    backgroundColor: '#E8F3FF',
    borderRadius: 180,
    bottom: '8%',
    left: '12%',
    position: 'absolute',
    right: '8%',
    top: '11%',
    transform: [{ rotate: '-5deg' }],
  },
  sparkle: {
    color: '#3983DB',
    fontSize: 30,
    position: 'absolute',
    right: '16%',
    top: '13%',
  },
  checkmark: {
    alignItems: 'center',
    borderRadius: 25,
    height: 42,
    justifyContent: 'center',
    position: 'absolute',
    width: 42,
  },
  highlightedCheckmark: {
    backgroundColor: '#4C97E8',
    borderColor: '#2476CB',
    borderWidth: 1.5,
  },
  regularCheckmark: {
    backgroundColor: '#FFFFFF',
    borderColor: '#85B8EA',
    borderWidth: 1.5,
  },
  check: {
    fontSize: 22,
    fontWeight: '700',
  },
  highlightedCheck: {
    color: '#FFFFFF',
  },
  regularCheck: {
    color: '#3983DB',
  },
  checkOne: {
    left: '52%',
    top: '27%',
  },
  checkTwo: {
    left: '68%',
    top: '31%',
  },
  checkThree: {
    left: '53%',
    top: '47%',
  },
  checkFour: {
    left: '69%',
    top: '50%',
  },
  checkFive: {
    left: '54%',
    top: '67%',
  },
  checkSix: {
    left: '70%',
    top: '68%',
  },
  person: {
    height: 132,
    left: '22%',
    position: 'absolute',
    top: '27%',
    width: 82,
  },
  head: {
    backgroundColor: '#F3C89D',
    borderRadius: 10,
    height: 19,
    left: 34,
    position: 'absolute',
    top: 0,
    width: 19,
  },
  hair: {
    backgroundColor: '#19385E',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    height: 7,
    left: 33,
    position: 'absolute',
    top: -1,
    transform: [{ rotate: '-14deg' }],
    width: 18,
  },
  body: {
    backgroundColor: '#3983DB',
    borderRadius: 10,
    height: 42,
    left: 24,
    position: 'absolute',
    top: 18,
    transform: [{ rotate: '14deg' }],
    width: 23,
  },
  arm: {
    backgroundColor: '#F3C89D',
    borderRadius: 5,
    height: 9,
    left: 41,
    position: 'absolute',
    top: 26,
    transform: [{ rotate: '-25deg' }],
    width: 32,
  },
  legBack: {
    backgroundColor: '#19385E',
    borderRadius: 5,
    height: 42,
    left: 22,
    position: 'absolute',
    top: 51,
    transform: [{ rotate: '24deg' }],
    width: 11,
  },
  legFront: {
    backgroundColor: '#19385E',
    borderRadius: 5,
    height: 40,
    left: 38,
    position: 'absolute',
    top: 51,
    transform: [{ rotate: '-8deg' }],
    width: 11,
  },
  ground: {
    backgroundColor: '#739CC5',
    borderRadius: 2,
    bottom: '16%',
    height: 2,
    left: '18%',
    position: 'absolute',
    right: '15%',
  },
  floatingDot: {
    backgroundColor: '#A8D0F5',
    borderRadius: 5,
    height: 9,
    left: '15%',
    position: 'absolute',
    top: '24%',
    width: 9,
  },
  floatingDotSmall: {
    backgroundColor: '#A8D0F5',
    borderRadius: 3,
    height: 6,
    left: '44%',
    position: 'absolute',
    top: '17%',
    width: 6,
  },
});
