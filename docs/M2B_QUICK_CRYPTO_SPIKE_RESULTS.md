# M2-B.1.3 Quick Crypto Native Spike Results

## Outcome

**Recommendation: require further investigation before accepting Quick Crypto for M2-B authentication.** The exact package and peer versions installed successfully, and Expo prebuild generated an isolated Android project without the Quick Crypto config plugin. However, this environment could not provision the required NDK or bring its Android emulator online. No Quick Crypto native binary was compiled or executed. Therefore none of the PBKDF2 vectors, comparison cases, Android timing results, or benchmarks below are claimed as Quick Crypto runtime passes.

The spike harness is ready for those checks once Android SDK provisioning/device availability is resolved. The existing compatibility harness and previous results were preserved. No registration/login, storage, session, navigation, or production credential code was added.

## Exact installed versions and peer tree

Root dependency install resolved:

| Package | Declared in root `package.json` | Installed/locked |
|---|---:|---:|
| `react-native-quick-crypto` | `1.1.10` | `1.1.10` |
| `react-native-nitro-modules` | `^0.37.2` | `0.37.2` |
| `react-native-quick-base64` | `^3.0.3` | `3.0.3` |
| Expo | `^58.0.23` | `58.0.23` |
| React Native | `0.88.1` | `0.88.1` |
| React | `19.3.0` | `19.3.0` |
| Noble Hashes (retained) | `^2.4.0` | `2.4.0` |

`npm ls react-native-quick-crypto react-native-nitro-modules react-native-quick-base64 --depth=1` showed one deduplicated tree: Quick Crypto 1.1.10 -> Nitro Modules 0.37.2 and Quick Base64 3.0.3. Quick Crypto 1.1.10 package metadata declares peers `react-native-nitro-modules >=0.31.2` and `react-native-quick-base64 >=3.0.0`; Expo is an optional peer. Quick Crypto's current installation guidance calls out Nitro >=0.36 for RN 0.88, so the resolved Nitro 0.37.2 satisfies that stated constraint. Exact package metadata is available from the installed package's `package.json` and the lockfile. The isolated test app pins the exact three crypto versions in `quick-crypto-spike/package.json`.

The Expo SDK 58 reference maps SDK 58 to React Native 0.88, matching this project. This is package/version evidence only; it is not native compatibility evidence. No `expo install --check` result is claimed for this install because its metadata request could not be completed offline.

## Native configuration and build outcomes

- `npx expo install react-native-quick-crypto@1.1.10` completed and automatically added the optional Quick Crypto config plugin to root `app.json`. That plugin entry was removed because the basic PBKDF2/timing comparison path does not use libsodium and no Xcode workaround was needed on this Android-only setup. Final root `app.json` matches its prior configuration.
- `npx expo prebuild quick-crypto-spike --platform android --no-install` completed successfully. It generated an isolated `quick-crypto-spike/android/` project. No explicit Quick Crypto config plugin, libsodium option, or unrelated native feature was added.
- Release compilation was attempted with `gradlew assembleRelease --no-daemon`. Gradle 9.4.1 started, configured the Expo/RN Android project (compile SDK 37, min SDK 24, target SDK 36, Kotlin 2.2.10), and stopped while provisioning Android NDK 27.1.12297006. The SDK tooling left a zero-byte NDK archive. A direct SDK Manager attempt downloaded/bootstrapped the new Android CLI but reported `Package ndk not found` / `Package 27.1.12297006 not found`. The native compile did not reach Quick Crypto C++ compilation. **Android build outcome: not completed.**
- The `Medium_Phone` Android 37 AVD exists, but after launch it never appeared in `adb devices`; the process stayed offline. **Android runtime outcome: not tested.** No Android measurements or functional results are reported.
- `xcodebuild` is unavailable on this Windows host. **iOS build/runtime outcome: unavailable and not tested.**
- Expo Go is unsuitable for this test because the custom Quick Crypto native module is not part of its prebuilt binary. A working custom development/release build is required.

## Isolated adapter and source inspection

Testing-only files are in [`quick-crypto-spike/`](../quick-crypto-spike/):

- `credentialCrypto.js`: encodes the password explicitly with `TextEncoder`, accepts salt bytes, calls callback-based asynchronous `pbkdf2(..., 32, 'sha256', callback)`, checks the 32-byte result, and wraps `timingSafeEqual` behind fixed 32-byte verifier checks.
- `App.js`: isolated RFC/custom-vector, comparison, benchmark, and 50 ms UI heartbeat probe. It uses fixed public/test-only inputs and contains no real user credentials.
- `android/`: generated Android project for the spike.

Source inspection of the installed 1.1.10 release found:

- `pbkdf2()` validates positive integer iterations, accepts typed-array/buffer-like password and salt input, and calls the Nitro native object asynchronously. It uses a native async promise path; the app-level harness does not call `pbkdf2Sync`.
- `timingSafeEqual()` converts byte views to their byte-offset/length window, checks equal byte lengths, and then invokes the native Nitro method. The checked-in C++ implementation calls OpenSSL `CRYPTO_memcmp` for equal-length data.
- These are **source observations, not runtime verification**. The API wrapper's length check can be tested by the harness, but neither the native error/result behavior nor timing was executed here. Even `CRYPTO_memcmp` does not make the surrounding login flow constant-time or prove absence of all platform/compiler side channels.

## Test-vector results

| Case | Quick Crypto Android/iOS runtime | Independent Node / Noble check |
|---|---|---|
| RFC 7914 §11 vector 1 (`passwd`, `salt`, c=1, dkLen=64) | Not run: native build unavailable | Pass: Node crypto and Noble 2.4.0 both match RFC bytes. |
| RFC 7914 §11 vector 2 (`Password`, `NaCl`, c=80,000, dkLen=64) | Not run: native build unavailable | Pass: Node crypto and Noble 2.4.0 both match RFC bytes. |
| Approved-format 32-byte output, c=1,200, fixed byte salt | Not run: native build unavailable | Pass: Node crypto and Noble 2.4.0 match `d96f225f3856cf04e51c6c7793b5336125ccefcf2e6b763530e25367f569836d`. |
| Non-ASCII `päss🔐` UTF-8 password, same fixed salt, c=1,200, dkLen=32 | Not run: native build unavailable | Pass: same fixed case above; Node used explicit UTF-8 bytes and Noble output matched. |
| Quick Crypto vs independent Node and Noble output | Not run | Node/Noble parity is established for the test inputs only; this does not establish Quick Crypto parity. |

All host checks used fixed non-user values. Runtime verification remains mandatory before accepting the native adapter.

## Constant-time comparison results and limitations

The isolated harness is prepared to check equal 32-byte values, first/middle/last-byte differences, and the adapter's rejection of 31-byte values. **None of those Quick Crypto calls ran on Android or iOS**, because no native binary was available. The inspected source shows the adapter forwards same-size buffers to native `CRYPTO_memcmp`; the JS package wrapper checks length first. This is encouraging implementation evidence, not a measured timing guarantee or an end-to-end constant-time claim.

The web comparison route remains unverified. Do not claim that Quick Crypto provides browser `timingSafeEqual` or that the whole authentication comparison is constant-time on web.

## Benchmark results

The harness is configured for five asynchronous 32-byte derivations per iteration count, records individual times, median, nearest-rank p95, and 50 ms heartbeat ticks. Because the native build never completed, **all Quick Crypto measurements are unavailable**:

| Iterations | Runtime/device/build | Samples | Median | p95 | UI responsiveness |
|---:|---|---|---:|---:|---|
| 10,000 | Android Hermes/native: not run | — | N/A | N/A | N/A |
| 80,000 | Android Hermes/native: not run | — | N/A | N/A | N/A |
| 100,000 | Android Hermes/native: not run | — | N/A | N/A | N/A |
| 600,000 | Android Hermes/native: not run | — | N/A | N/A | N/A |

There are no iOS or web Quick Crypto timings. Previous Noble Windows Node medians (about 60 ms / 494 ms / 3,599 ms at 10k / 100k / 600k) are recorded in [M2-B.1 compatibility results](M2B_COMPATIBILITY_RESULTS.md), but they are host-only Noble results and are not comparable native measurements. Do not select a PBKDF2 work factor from them.

## Web bundling findings

The isolated app was exported offline for web. Expo stopped before bundling because the spike app lacks its web runtime dependencies `react-dom@19.3.0` and `react-native-web@~0.21.4`. They were not installed because they are outside the allowed Quick Crypto and required-peer dependency scope. Therefore this run neither proves successful web bundling nor demonstrates a Quick Crypto web-specific bundling failure.

Quick Crypto's documented installation and native implementation target React Native Android/iOS. Its package coverage includes APIs for the React Native runtime; that alone is not evidence of browser package compatibility. Since this app exposes a web script, a separate web-backend decision and actual web bundle/runtime tests remain required. Until then, treat Quick Crypto as native-only and do not claim web support.

## Failures and remaining risks

1. Native Android build blocked before native compilation by unavailable NDK provisioning; the emulator never registered with ADB.
2. No Quick Crypto PBKDF2 runtime output was compared to RFC vectors, Noble, or Node.
3. No native `timingSafeEqual` behavior was runtime-tested. Source uses `CRYPTO_memcmp`, but no broad constant-time assurance follows.
4. No Android benchmark, median, p95, or UI heartbeat result exists; all four requested work factors remain unmeasured.
5. iOS toolchain is absent on this host.
6. Web bundling stopped on missing web platform dependencies before Quick Crypto resolution; browser support remains unproven.
7. The package install reported four moderate npm audit findings, consistent with the previous install output. No audit remediation was attempted because it is outside the spike.
8. The isolated Android prebuild and package installation must be rerun/validated in an environment with SDK 58/RN 0.88-compatible Android NDK tooling and a functioning emulator or physical device.

## Recommendation

**Require further investigation.** Keep Quick Crypto 1.1.10 and its peer versions only as a spike candidate. Do not adopt it for authentication or choose the stored PBKDF2 work factor until the native Android build/runtime vectors, comparison tests, and 10k/80k/100k/600k benchmark table are completed. Run iOS and the separately selected web backend where those platforms remain supported.

## Files and Git state

Created for this spike:

- `quick-crypto-spike/package.json`
- `quick-crypto-spike/app.json`
- `quick-crypto-spike/index.js`
- `quick-crypto-spike/credentialCrypto.js`
- `quick-crypto-spike/App.js`
- generated `quick-crypto-spike/android/` native project files
- `docs/M2B_QUICK_CRYPTO_SPIKE_RESULTS.md`

The pre-existing compatibility harness, compatibility results, and `REACT_NATIVE_PROJECT_AUDIT.md` were not edited. `package.json` and `package-lock.json` remain modified with this spike's Quick Crypto dependencies plus the earlier approved M2-B dependencies. Nothing was staged or committed. See the final `git status --short` reported with this document review.

## References

- [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/)
- [Quick Crypto 1.1.10 npm metadata](https://www.npmjs.com/package/react-native-quick-crypto/v/1.1.10)
- [Quick Crypto repository installation and architecture](https://github.com/margelo/react-native-quick-crypto)
- [Quick Crypto implementation coverage](https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md)
- [Node.js `timingSafeEqual` limitations](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b)
- [RFC 7914 §11 PBKDF2 test vectors](https://www.rfc-editor.org/rfc/rfc7914.html#section-11)
- [Expo development builds FAQ](https://docs.expo.dev/develop/development-builds/faq/)

## Android React Native runtime validation (M2-B.1.5)

This section records the native Android run and supplements the earlier pre-build results above. The previous host-only results and test vectors remain unchanged.

### Runtime and execution details

- **API:** Quick Crypto `pbkdf2(passwordBytes, saltBytes, iterations, keyLength, 'sha256', callback)`, wrapped in a Promise by `quick-crypto-spike/credentialCrypto.js`. No synchronous PBKDF2 API was called.
- **Runtime:** Android React Native with Hermes (`hermesEnabled=true`), APK variant `release`.
- **Device:** `Medium_Phone` Android emulator, Android release 17 / API 37, x86_64 (`sdk_gphone64_x86_64`). This is an emulator result, not a physical-device measurement.
- **Package versions:** Quick Crypto 1.1.10, Nitro Modules 0.37.2, Quick Base64 3.0.3, Noble Hashes 2.4.0.
- **Native logs:** The app emitted a `COMPLETE platform=android; android=17; benchmarkRows=4` line. All checks and samples were logged under `[quick-crypto-spike]`; no Quick Crypto exception, `FAIL` line, or Android `FATAL EXCEPTION` was observed in the final run.

### PBKDF2 vectors and behavior

All outputs below were produced inside the Android React Native runtime using the asynchronous Quick Crypto API.

| Case | Input and parameters | Expected / actual result |
|---|---|---|
| RFC 7914 §11 vector 1 | Password ASCII `passwd` (`706173737764`); salt ASCII `salt` (`73616c74`); c=1; dkLen=64 | **Pass.** Actual 64-byte output equals RFC vector: `55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783` |
| RFC 7914 §11 vector 2 | Password ASCII `Password` (`50617373776f7264`); salt ASCII `NaCl` (`4e61436c`); c=80,000; dkLen=64 | **Pass.** Actual 64-byte output equals RFC vector: `4ddcd8f60b98be21830cee5ef22701f9641a4418d04c0414aeff08876b34ab56a1d425a1225833549adb841b51c9b3176a272bdebba1d078478f62b397f33c8d` |
| Approved UTF-8 case | Password `päss🔐`; explicit UTF-8 bytes `70c3a47373f09f9490`; salt `000102fdfeff`; c=1,200; dkLen=32 | **Pass.** Output is exactly 32 bytes and equals the fixed Node/Noble value: `d96f225f3856cf04e51c6c7793b5336125ccefcf2e6b763530e25367f569836d` |

Two derivations with identical password, salt, iteration count, digest, and output length matched. Changing the password and changing one salt byte each changed the derived output. Both results were 32 bytes. The approved UTF-8 output also matched Noble 2.4.0 in the same app run.

The harness called Quick Crypto's asynchronous `randomBytes(16)` twice. Both results were 16 bytes and their values differed. Salt values were not logged. This validates the installed Quick Crypto random API calls used by the spike; it does not replace the approved production salt-generation decision to use Expo Crypto.

### `timingSafeEqual` results

- Equal 32-byte buffers returned `true`.
- Different equal-length 32-byte buffers returned `false`; the adapter also checked differences at byte positions 0, 15, and 31, all returning `false`.
- Direct `timingSafeEqual` with lengths 32 and 31 threw `RangeError: Input buffers must have the same byte length`.
- The adapter rejected the 31-byte verifier with `RangeError` before invoking the comparison primitive.

These are functional results for the tested Android build. They do not establish a measured constant-time property for the primitive, surrounding authentication flow, or other platforms.

### Android release benchmark

Each iteration count had one unmeasured warm-up followed by five measured asynchronous 32-byte derivations. Times use `performance.now()` around the Promise call, including native dispatch and callback completion. Median is the middle sample; nearest-rank p95 for five samples is the maximum sample. Heartbeat counts span the warm-up and five measurements: one JS interval at 50 ms and a React-rendered state update every 100 ms.

| Iterations | Samples (ms) | Median (ms) | p95 (ms) | 50 ms JS ticks | Rendered 100 ms UI heartbeat ticks |
|---:|---|---:|---:|---:|---:|
| 10,000 | 6.6, 4.9, 6.3, 17.4, 15.9 | 6.6 | 17.4 | 0 | 0 |
| 80,000 | 51.1, 60.3, 100.7, 61.3, 211.5 | 61.3 | 211.5 | 4 | 3 |
| 100,000 | 173.3, 31.7, 75.3, 49.3, 45.8 | 49.3 | 173.3 | 8 | 5 |
| 600,000 | 230.3, 267.2, 343.8, 281.7, 390.4 | 281.7 | 390.4 | 29 | 17 |

The timer and rendered heartbeat advanced during the 80,000-, 100,000-, and 600,000-iteration work. The 10,000-iteration sequence completed before a 50 ms timer tick. This supports that the async operation allowed JS timers and React state updates to run during longer work. It is not a frame-rate/jank measurement. The emulator results show substantial run-to-run variation, especially at 80,000 and 100,000 iterations; use a physical-device benchmark with more repetitions before selecting an account work factor. No Node timing has been used as a substitute for these Android measurements.

### Errors, limitations, and recommendation

The initial inspection of the already-running emulator instance displayed a **System UI isn't responding** dialog. This was an emulator/system responsiveness issue; it did not present a Quick Crypto exception. The AVD was rebooted, reached `sys.boot_completed=1`, and the fresh release run completed all vectors and benchmarks without a crypto failure or app crash. After completion, UI Automator could not obtain an idle state because the test screen intentionally kept updating its 100 ms heartbeat; the heartbeat count and app logs were captured instead.

This validation covers one Android 17 x86_64 emulator and five samples per iteration count. It does not validate iOS, web bundling, physical Android devices, or a security timing guarantee. Random salt testing here used Quick Crypto's RNG; Expo Crypto runtime integration remains separately unvalidated by this isolated spike.

**Final recommendation: investigate further.** Accept Quick Crypto 1.1.10 as a functioning Android native PBKDF2 and comparison candidate: the Android Hermes release runtime passed both RFC vectors, the 32-byte UTF-8 case, random-call and input-change checks, and comparison behavior. Do not yet adopt it as the cross-platform production authentication implementation or choose the persistent PBKDF2 work factor. First repeat measurements on target physical Android hardware, validate iOS, resolve the web path if web authentication remains in scope, and separately validate the approved Expo Crypto salt API in the application runtime.
