# M2-B Cross-Platform Cryptographic Proof of Concept Results

**Assessment date:** 2026-12-03
**Recommendation: NEEDS MORE TESTING**

## Summary

The isolated spike built and ran on an Android 17 / API 37 x86_64 emulator using
the main project's Expo SDK 58 / React Native 0.88.1 version set. The test binary
used `react-native-quick-crypto@1.1.10` for PBKDF2-HMAC-SHA-256 and
`timingSafeEqual`, plus `expo-crypto@58.0.9` `getRandomBytesAsync` for salt
generation.

All Android harness checks passed: two published PBKDF2-HMAC-SHA-256 vectors,
the approved 32-byte Unicode case, deterministic derivation, random salt calls,
fixed-length comparison and malformed-input handling, and login password
boundaries at 1, 128, and 129 Unicode code points. The 600,000-iteration
benchmark completed with a 324.7 ms median and 389.5 ms nearest-rank p95 over
five samples; JS timers and rendered heartbeat updates continued during the
operation.

**iOS was not built or tested.** This host is Windows, has no `xcodebuild`, and
Expo CLI explicitly skipped generating the iOS native project. Therefore there
is no cross-platform runtime output comparison. The recommendation remains
NEEDS MORE TESTING until this exact spike runs on an iOS build and its outputs
are compared byte-for-byte.

The 600,000 iteration count is only the requested calibration baseline. It is
not approved as a production parameter. No authentication was implemented or
integrated into TaskManagerRN.

## Scope and isolation

All code and dependency changes for the proof of concept are confined to
[`quick-crypto-spike/`](../quick-crypto-spike/). The main TaskManagerRN source,
root `package.json`, root `package-lock.json`, and root `app.json` were not
modified. No credentials or real user data were used.

The spike uses the same Expo and React Native versions recorded in the root
project; it does not prove that the main app has native integration configured.
The Android run used a custom release APK, not Expo Go.

## Exact versions and build configuration

### Package versions

| Component | Resolved version |
|---|---:|
| Expo | `58.0.23` |
| React Native | `0.88.1` |
| React | `19.3.0` |
| `react-native-quick-crypto` | `1.1.10` |
| `react-native-nitro-modules` | `0.37.2` |
| `react-native-quick-base64` | `3.0.3` |
| `expo-crypto` | `58.0.9` |
| `@noble/hashes` (test oracle) | `2.4.0` |
| Node.js / npm host | `24.15.0` / `12.2.3` |

These are installed and locked in the isolated spike only. `expo-crypto` was
added using `npx expo install expo-crypto`, which selected the SDK 58-compatible
`~58.0.9`.

### Android build and runtime

| Property | Result |
|---|---|
| Host | Windows; Android Emulator reported Windows `10.0.26200` |
| AVD | `Medium_Phone`, `sdk_gphone64_x86_64`, x86_64 |
| Android | Release `17`, API `37` |
| Build variant | `assembleRelease`, Hermes enabled, New Architecture enabled |
| Android SDK | compile SDK `37`, target SDK `36`, min SDK `24`, Build Tools `37.0.0` |
| Native toolchain | NDK `27.1.12297006`, CMake `3.31.6`, Kotlin `2.2.10`, Gradle `9.4.1` |
| Build result | `BUILD SUCCESSFUL` in 25m 4s; 409 tasks executed |
| Runtime result | APK installed and launched; app logged `COMPLETE platform=android; platformVersion=37; benchmarkRows=4` |

The build used all configured Android ABIs. Expo prebuild regenerated the
isolated Android native project after adding Expo Crypto; Expo autolinking
included `expo-crypto`, and the Quick Crypto/Nitro native components compiled.
No Quick Crypto config plugin was added to the spike. The successful Android
build shows this setup works for this Android project and tested API surface;
it does not decide whether iOS needs additional config.

The build emitted CMake/Gradle deprecation notices and Quick Crypto C++/Java
warnings, but no build failure. `npm install` in the spike reported three
moderate audit findings; they were not remediated as part of this test.

## Known-answer vectors and parity

The two vectors below are PBKDF2-HMAC-SHA-256 test cases 1 and 3 from the
published [PBKDF2 HMAC-SHA2 test-vector set](https://github.com/brycx/Test-Vector-Generation/blob/master/PBKDF2/pbkdf2-hmac-sha2-test-vectors.md).
That document says the vectors were generated using Python `cryptography`.
The app and this report do not attribute these PBKDF2 vectors to RFC 7914
(which specifies scrypt).

| Vector | Input | Expected output | Android Quick Crypto |
|---|---|---|---|
| Test case 1 | Password UTF-8 `password`; salt bytes `73616c74`; c=1; dkLen=20 | `120fb6cffcf8b32c43e7225256c4f837a86548c9` | **PASS**, exact match |
| Test case 3 | Password UTF-8 `password`; salt bytes `73616c74`; c=4,096; dkLen=20 | `c5e478d59288c841aa530db6845c4c8d962893a0` | **PASS**, exact match |

Both expected outputs were also independently checked on the host using Node
`crypto.pbkdf2Sync` and Noble Hashes 2.4.0; both matched the published values.
The same fixed-vector code is used for Android and iOS, but the code ran only on
Android. No actual Android-vs-iOS output comparison was possible.

Additional Android PBKDF2 checks:

| Check | Result |
|---|---|
| UTF-8 password `päss🔐` (`70c3a47373f09f9490`), salt `000102fdfeff`, c=1,200, dkLen=32 | **PASS**; output `d96f225f3856cf04e51c6c7793b5336125ccefcf2e6b763530e25367f569836d`, matching the fixed expected value and Noble output |
| Identical password/salt/parameters repeated | **PASS**; output identical |
| Changed password, same salt and parameters | **PASS**; output changed |
| Same password, one salt byte changed | **PASS**; output changed |
| Derived verifier length | **PASS**; 32 bytes |

The known-answer vectors use shorter salts and a 20-byte output because they
are generic KDF vectors. The credential-specific adapter separately enforces a
minimum 16-byte salt and a 32-byte verifier.

## Expo Crypto random salt

The Android app called `expo-crypto.getRandomBytesAsync(16)` twice. **PASS:**
both calls resolved to 16-byte values and the two outputs differed. Values were
not logged.

This verifies the Expo Crypto native API in this Android release APK, not its
behavior on iOS. Two distinct outputs are a functional check, not a statistical
entropy assessment.

## Comparison, malformed inputs, and password limits

| Case | Android result |
|---|---|
| Equal 32-byte verifier buffers | **PASS**, `true` |
| Unequal 32-byte values | **PASS**, `false` |
| Differences at first, middle, and last bytes | **PASS**, all `false` |
| Direct native comparison of 32 and 31 bytes | **PASS**, throws `RangeError: Input buffers must have the same byte length` |
| Adapter comparison with a 31-byte verifier | **PASS**, rejects before calling the primitive |
| Non-byte comparison input | **PASS**, rejected with `TypeError` |
| Credential salt shorter than 16 bytes | **PASS**, rejected with `RangeError` |
| Zero or unsafe iteration value | **PASS**, rejected before native derivation |
| Output length greater than 64 bytes | **PASS**, rejected before native derivation |
| One Unicode code point (`🔐`) | **PASS**, accepts and derives 32 bytes |
| 128 code points (`127 × "a"` plus `🔐`) | **PASS**, accepts and derives 32 bytes |
| Empty password / 129 code points | **PASS**, both rejected |

The spike counts code points with JavaScript `Array.from`; it does not perform
Unicode normalization. These checks are functional behavior, not proof that the
whole login operation or all failure paths are constant-time. The output-length
limit of 64 bytes belongs only to this test adapter; the approved credential
verifier remains exactly 32 bytes.

## Performance and responsiveness

The release harness performed one warm-up followed by five measured asynchronous
32-byte derivations per iteration count. Each time includes JS/native dispatch
through promise completion. Median is the middle sample. Nearest-rank p95 for
five samples is the maximum sample. The 50 ms timer and 100 ms React-rendered
heartbeat were counted across the warm-up and five samples.

| Iterations | Samples (ms) | Median (ms) | p95 (ms) | 50 ms JS timer ticks | Rendered 100 ms heartbeat ticks |
|---:|---|---:|---:|---:|---:|
| 10,000 | 104.9, 50.2, 14.6, 39.1, 3.9 | 39.1 | 104.9 | 1 | 1 |
| 80,000 | 52.6, 53.2, 45.2, 82.1, 41.7 | 52.6 | 82.1 | 5 | 3 |
| 100,000 | 102.8, 202.5, 47.1, 34.9, 50.3 | 50.3 | 202.5 | 7 | 4 |
| 600,000 | 324.7, 275.8, 389.5, 305.4, 366.4 | 324.7 | 389.5 | 28 | 17 |

Timer and React heartbeat updates continued during the 600,000-iteration
operation. The values varied substantially, and five emulator samples do not
establish low-end physical-device performance. The timer is not a frame-rate or
jank measurement. Do not select or approve a production work factor from these
results.

## iOS attempt and unrun tests

The Expo config resolves both `android` and `ios`, with an iOS bundle identifier
configured in the isolated spike. However:

- `xcodebuild` is unavailable because this host is Windows.
- `npx expo prebuild --platform ios --no-install` explicitly skipped iOS native
  project generation on Windows and returned `CommandError: At least one
  platform must be enabled when syncing`.
- No iOS native project was generated, no iOS binary was built or installed,
  and no iOS API calls, vectors, comparisons, or performance tests ran.
- Therefore, no cross-platform output equality result exists.

An iOS build and runtime run on macOS/Xcode remains a mandatory gate. Verify the
same Quick Crypto vectors, Expo Crypto random API, Unicode boundaries,
comparison/malformed-input behavior, and 600,000-iteration responsiveness on
iOS, then compare the exact output bytes with Android and the independent
oracle.

## Native build requirements and compatibility conclusion

- Quick Crypto is a custom native module; Expo Go was not used and is not
  sufficient. Build a custom app binary after Expo prebuild.
- The Android SDK 58 / RN 0.88.1 spike compiled Quick Crypto, Nitro Modules,
  Expo Crypto, and the JS harness together successfully on Android.
- The version pairing is now **Android-build and runtime verified** for this
  isolated spike. It is **not iOS verified**, and the main application remains
  unchanged and unintegrated.
- No production iteration parameter is approved. The 600,000 setting is a
  benchmark baseline only.
- Remaining concerns include iOS integration/performance, physical low-end
  device performance, the small benchmark sample, native warning review, and
  the three moderate npm audit findings in the spike dependency tree.

**Final recommendation: NEEDS MORE TESTING.** Proceed to a macOS iOS build and
repeat the same tests before accepting the backend for cross-platform use.
Do not proceed to authentication implementation without explicit approval.

## Files changed for this proof of concept

- Created this report: `docs/M2B_CROSS_PLATFORM_CRYPTO_SPIKE_RESULTS.md`.
- Updated isolated harness: `quick-crypto-spike/App.js` and
  `quick-crypto-spike/credentialCrypto.js`.
- Added the iOS bundle identifier to `quick-crypto-spike/app.json`.
- Added `expo-crypto@58.0.9` to `quick-crypto-spike/package.json` and created
  the isolated `quick-crypto-spike/package-lock.json`.
- Regenerated the isolated Android native project and its release build output.
- Installed dependencies only under `quick-crypto-spike/node_modules/`.

No TaskManagerRN application source, root package manifest/lockfile, root Expo
configuration, or stored data was modified.

## References

- [Expo SDK 58 Crypto documentation](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)
- [PBKDF2 HMAC-SHA2 test vectors](https://github.com/brycx/Test-Vector-Generation/blob/master/PBKDF2/pbkdf2-hmac-sha2-test-vectors.md)
- [Quick Crypto v1.1.10](https://github.com/margelo/react-native-quick-crypto/tree/v1.1.10)
- [Node.js `timingSafeEqual`](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b)
