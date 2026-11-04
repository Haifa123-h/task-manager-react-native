import { StyleSheet, Text, View } from 'react-native';
import BrandLogo from './BrandLogo';

function LoginIllustration() {
  return (
    <View style={styles.artCanvas}>
      <View style={styles.artBackdrop} />
      <View style={styles.loginLockShackle} />
      <View style={styles.loginLock}>
        <View style={styles.loginKeyhole} />
      </View>
      <View style={styles.loginPerson}>
        <View style={styles.loginPersonHead} />
        <View style={styles.loginPersonBody} />
      </View>
      <View style={styles.loginLines}>
        <View style={styles.loginLine} />
        <View style={styles.loginLineShort} />
        <View style={styles.loginDots}>
          <View style={styles.loginDot} />
          <View style={styles.loginDot} />
          <View style={styles.loginDot} />
        </View>
      </View>
      <View style={styles.artGround} />
      <Text accessibilityElementsHidden style={styles.loginSpark}>
        ✦
      </Text>
    </View>
  );
}

function RegisterIllustration() {
  return (
    <View style={styles.artCanvas}>
      <View style={styles.artBackdrop} />
      <View style={styles.registerClipboard}>
        <View style={styles.clipboardClip} />
        <View style={styles.clipboardLine} />
        <View style={styles.clipboardLine} />
        <View style={styles.clipboardLine} />
        <View style={styles.clipboardCheck}>
          <Text style={styles.clipboardCheckText}>✓</Text>
        </View>
      </View>
      <View style={styles.registerPerson}>
        <View style={styles.registerHead} />
        <View style={styles.registerBody} />
        <View style={styles.registerArm} />
      </View>
      <View style={styles.registerSparkOne} />
      <View style={styles.registerSparkTwo} />
      <View style={styles.artGround} />
    </View>
  );
}

export default function AuthHeader({ variant, title, subtitle }) {
  return (
    <View style={styles.container}>
      <BrandLogo />
      <View
        accessible
        accessibilityLabel={
          variant === 'register'
            ? 'Illustration of a person creating an account'
            : 'Illustration of account security and a user profile'
        }
        style={styles.illustration}
      >
        {variant === 'register' ? <RegisterIllustration /> : <LoginIllustration />}
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  illustration: {
    height: 190,
    marginTop: 5,
    width: '100%',
  },
  artCanvas: {
    alignSelf: 'center',
    height: '100%',
    maxWidth: 330,
    position: 'relative',
    width: '100%',
  },
  artBackdrop: {
    backgroundColor: '#E8F3FF',
    borderRadius: 160,
    bottom: '8%',
    left: '12%',
    position: 'absolute',
    right: '10%',
    top: '9%',
  },
  artGround: {
    backgroundColor: '#91B3D7',
    borderRadius: 2,
    bottom: '11%',
    height: 2,
    left: '18%',
    position: 'absolute',
    right: '15%',
  },
  loginLockShackle: {
    borderColor: '#3983DB',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 8,
    height: 76,
    left: '33%',
    position: 'absolute',
    top: '17%',
    width: 76,
  },
  loginLock: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#3983DB',
    borderRadius: 13,
    borderWidth: 3,
    height: 83,
    justifyContent: 'center',
    left: '28%',
    position: 'absolute',
    top: '43%',
    width: 91,
  },
  loginKeyhole: {
    backgroundColor: '#19385E',
    borderRadius: 8,
    height: 17,
    width: 17,
  },
  loginPerson: {
    alignItems: 'center',
    position: 'absolute',
    right: '20%',
    top: '26%',
    width: 66,
  },
  loginPersonHead: {
    backgroundColor: '#75B2EC',
    borderColor: '#3983DB',
    borderRadius: 28,
    borderWidth: 2,
    height: 54,
    width: 54,
  },
  loginPersonBody: {
    backgroundColor: '#3983DB',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    height: 35,
    marginTop: -4,
    width: 65,
  },
  loginLines: {
    position: 'absolute',
    right: '14%',
    top: '57%',
    width: 77,
  },
  loginLine: {
    backgroundColor: '#FFFFFF',
    borderColor: '#6AA6DD',
    borderRadius: 6,
    borderWidth: 1,
    height: 13,
    marginBottom: 5,
  },
  loginLineShort: {
    backgroundColor: '#FFFFFF',
    borderColor: '#6AA6DD',
    borderRadius: 6,
    borderWidth: 1,
    height: 13,
    width: 57,
  },
  loginDots: {
    flexDirection: 'row',
    marginTop: 5,
  },
  loginDot: {
    backgroundColor: '#19385E',
    borderRadius: 3,
    height: 5,
    marginRight: 4,
    width: 5,
  },
  loginSpark: {
    color: '#3983DB',
    fontSize: 25,
    position: 'absolute',
    right: '20%',
    top: '10%',
  },
  registerClipboard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#3983DB',
    borderRadius: 13,
    borderWidth: 3,
    height: 132,
    left: '48%',
    paddingHorizontal: 17,
    paddingTop: 34,
    position: 'absolute',
    top: '16%',
    width: 91,
  },
  clipboardClip: {
    alignSelf: 'center',
    backgroundColor: '#81B8EC',
    borderColor: '#3983DB',
    borderRadius: 7,
    borderWidth: 2,
    height: 17,
    position: 'absolute',
    top: -8,
    width: 34,
  },
  clipboardLine: {
    backgroundColor: '#D8E9F8',
    borderRadius: 3,
    height: 7,
    marginBottom: 10,
    width: 47,
  },
  clipboardCheck: {
    alignItems: 'center',
    backgroundColor: '#4C97E8',
    borderRadius: 8,
    height: 16,
    justifyContent: 'center',
    position: 'absolute',
    right: 7,
    top: 31,
    width: 16,
  },
  clipboardCheckText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  registerPerson: {
    alignItems: 'center',
    left: '21%',
    position: 'absolute',
    top: '28%',
    width: 78,
  },
  registerHead: {
    backgroundColor: '#F3C89D',
    borderColor: '#19385E',
    borderRadius: 20,
    borderWidth: 2,
    height: 38,
    width: 38,
  },
  registerBody: {
    backgroundColor: '#3983DB',
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    height: 70,
    marginTop: -1,
    width: 72,
  },
  registerArm: {
    backgroundColor: '#F3C89D',
    borderRadius: 5,
    height: 10,
    position: 'absolute',
    right: -9,
    top: 56,
    transform: [{ rotate: '-34deg' }],
    width: 43,
  },
  registerSparkOne: {
    backgroundColor: '#75B2EC',
    borderRadius: 5,
    height: 10,
    position: 'absolute',
    right: '20%',
    top: '14%',
    width: 10,
  },
  registerSparkTwo: {
    backgroundColor: '#75B2EC',
    borderRadius: 4,
    height: 7,
    left: '17%',
    position: 'absolute',
    top: '34%',
    width: 7,
  },
  title: {
    color: '#102845',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 32,
    marginTop: 0,
    textAlign: 'center',
  },
  subtitle: {
    color: '#65758B',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
    textAlign: 'center',
  },
});
