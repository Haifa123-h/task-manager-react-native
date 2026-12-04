# TaskManagerRN Cryptographic Backend Evaluation

**Assessment date:** 2026-12-03
**Scope:** Technical evaluation only. No authentication, source code, dependency,
Expo/native configuration, or stored data was changed.

**Subsequent implementation status:** Following this evaluation, a separate MVP
implementation added the evaluated packages and shared authentication adapters
to the root app. The evidence and configuration table below describe the
evaluation snapshot, not the current dependency manifest. Root-app Android and
iOS native validation, production parameter approval, and legacy-data migration
remain outstanding; the spike-results report has not been changed.

## Executive recommendation

**Preferred candidate for a native authentication proof of concept:**
`react-native-quick-crypto@1.1.10` for PBKDF2-HMAC-SHA-256 and fixed-length
verifier comparison, with SDK-matched `expo-crypto`'s asynchronous secure random
API for salts. This is a **conditional recommendation, not an accepted production
backend**: the exact Quick Crypto Android spike has runtime evidence, but the
main app has no integration and iOS has not been built or tested.

`expo-crypto` alone is not a PBKDF2 backend. `@noble/hashes` implements PBKDF2
in JavaScript and is a viable reference implementation, but the workspace's
Expo Go/Hermes probe did not complete its 80,000-iteration test, and JavaScript
cannot provide a strong constant-time guarantee. It is not the preferred
production path for this mobile app.

Quick Crypto is native and **cannot run in Expo Go**. An Expo prebuild and
custom development/release binary are required. Expo Crypto and Expo SecureStore
are documented as Expo Go-compatible, but a Quick Crypto integration requires a
custom binary even if those Expo modules work in Expo Go.

## 1. Current workspace configuration

| Area | Workspace evidence | Assessment |
|---|---|---|
| Main app versions | [`package.json`](../package.json) declares Expo `^58.0.23`, React Native `0.88.1`, React `19.3.0`, and AsyncStorage `2.2.0`. | SDK 58's documented React Native version matches the declared RN version. |
| Main app crypto dependencies | No `react-native-quick-crypto`, `@noble/hashes`, `expo-crypto`, `expo-secure-store`, or `expo-dev-client` is declared in the main app manifest. | No crypto backend or SecureStore integration is installed in the main app. |
| Main app Expo config | [`app.json`](../app.json) lists only `expo-status-bar` as a plugin. The workspace root has no `android/`, `ios/`, or `eas.json`. | No native development-build setup is committed for the main app. |
| Current launch scripts | `start`, `android`, and `ios` run `expo start` (with the platform flag for the latter two); none invokes `expo prebuild`, `expo run:*`, or EAS. | The repository is configured for the standard Expo start workflow. With no `expo-dev-client`, this normally uses Expo Go; the repository alone cannot prove which binary a developer has actually launched. |
| Isolated spike | [`quick-crypto-spike/package.json`](../quick-crypto-spike/package.json) pins Expo `58.0.23`, RN `0.88.1`, Quick Crypto `1.1.10`, Nitro Modules `0.37.2`, Quick Base64 `3.0.3`, and Noble Hashes `2.4.0`. Its [`app.json`](../quick-crypto-spike/app.json) is Android-only; its generated native project contains Android but no iOS project. | The spike is separate from the main app and does not establish root-app or iOS integration. |
| Spike runtime evidence | [`M2B_QUICK_CRYPTO_SPIKE_RESULTS.md`](M2B_QUICK_CRYPTO_SPIKE_RESULTS.md) records an Android 17 x86_64 emulator release run: PBKDF2 checks, comparison checks, and five samples per iteration setting. | This is useful Android emulator evidence, not physical-device, iOS, or main-app acceptance. The report's later runtime-results section supplements its earlier blocked-build status. |
| Expo Go / Noble evidence | [`M2B_COMPATIBILITY_RESULTS.md`](M2B_COMPATIBILITY_RESULTS.md) records an SDK 58 Expo Go/Hermes Android probe in which the Noble 80,000-iteration case did not complete in repeated runs. | This is a warning from that emulator/harness, not proof Noble fails on every Android device. It is not an acceptable performance result for deployment. |

The approved design documents require PBKDF2-HMAC-SHA-256, at least 16 salt
bytes, a 32-byte verifier, exact UTF-8 password bytes, and SecureStore for
credential records. They also require login passwords of 1–128 Unicode code
points and registration passwords of 8–128. This evaluation preserves those
requirements and does not choose an iteration count.

## 2. Candidate comparison

| Criterion | `react-native-quick-crypto@1.1.10` | Expo Crypto SDK 58 | Other candidate: `@noble/hashes@2.4.0` |
|---|---|---|---|
| PBKDF2-HMAC-SHA-256 | Yes. Node-compatible `pbkdf2(..., 'sha256', callback)` is listed in the version's implementation coverage. | No documented PBKDF2 API. Digest and AES APIs do not themselves implement PBKDF2. | Yes. `pbkdf2` and `pbkdf2Async` accept SHA-256, password bytes, salt bytes, iteration count, and output length. |
| Secure random | Yes. Node-style `randomBytes` is implemented; the spike calls its asynchronous callback API. | Yes. `getRandomBytesAsync` returns native-generated bytes on Android and iOS. Avoid the synchronous development fallback. | Not a dedicated native RNG. Uses the platform's `crypto.getRandomValues`; React Native may need a secure polyfill. Pairing it with Expo Crypto is possible. |
| Android | Native Android implementation. Spike reports a successful Android Hermes release runtime for its test cases. | SDK 58 documents Android support; the Expo Go probe also exercised `getRandomBytesAsync` on an Android emulator. | JavaScript should be portable, but the workspace probe did not finish the high-work-factor case in Expo Go/Hermes. |
| iOS | Package documentation and native source target iOS, and its setup instructions include CocoaPods. **No iOS app build/runtime evidence exists in this workspace.** | SDK 58 documents iOS support. No root-app iOS RNG test is recorded. | No native module is required, but no iOS/Hermes/Expo test exists in this workspace. |
| Expo/RN compatibility | v1.x uses Nitro Modules and the New Architecture. Its README lists RN 0.75+; its current setup guide requires Nitro Modules 0.36+ for RN 0.88. The spike's RN 0.88.1/Nitro 0.37.2 Android runtime is direct compatibility evidence. | SDK-matched `~58.0.9`; Expo documents it for SDK 58 and includes it in Expo Go. It is a random/digest utility, not the KDF. | Pure JavaScript, no native module. RN/Metro/Expo compatibility is plausible and the package documents React Native use, but package resolution and runtime performance still need root-app tests. |
| Expo Go | **No.** Native Quick Crypto code is absent from the prebuilt Expo Go binary. | Yes, per SDK 58 package documentation. | Expected to bundle in Expo Go because it is JavaScript-only; the current Android high-iteration probe did not complete. |
| Development build | Required, with native project generation/prebuild and app binary. | Not required for the documented APIs by themselves. | Not inherently required by the library; actual Expo/RN integration must still be verified. |
| New Architecture | Required for 1.x. RN 0.88 runs only the New Architecture; this matches the root version. Nitro Modules must be installed. | Expo module supported by the SDK's native module system. | Architecture-independent JavaScript. |
| Constant-time comparison | Exposes `timingSafeEqual`; the spike wrapper checks both inputs are exactly 32 bytes first. The spike results report native `CRYPTO_memcmp` in the inspected implementation and successful functional equality/mismatch checks on Android. This is not an end-to-end constant-time guarantee. | No documented fixed-length constant-time byte comparison API. | Its maintainers target algorithmic constant time, but explicitly warn that JavaScript JIT/GC prevents a strong constant-time guarantee. Do not rely on a handwritten JS equality loop for this security contract. |
| Maintenance / release evidence | Active repository. v1.1.10 was released 2026-11-17; v2.0.0-alpha.0 appeared 2026-11-30. Prefer the pinned stable v1.1.10 for evaluation; do not adopt the alpha without a separate stability review. | Maintained as part of Expo SDK; SDK 58 recommends `~58.0.9`. | Active repository; 2.4.0 was released 2026-08-27. Upstream describes it as audited and publishes tests/releases; that is not an audit of this app or a JS timing guarantee. |
| Performance / memory | Native asynchronous API. In the spike's Android 17 x86_64 emulator, 600,000 iterations / 32-byte result had median 281.7 ms and nearest-rank p95 390.4 ms over only five measured runs. No iOS or physical-device performance result. Memory for the small output is modest; native/JS buffer copies and key lifetime still need review. | Not applicable for PBKDF2. | PBKDF2 is CPU work in JS. Its async variant yields to the scheduler, but does not move the computation to a native worker. The workspace's Expo Go/Hermes 80k test remained busy; Node host timings are not mobile evidence. |
| Recommendation | **Preferred conditional native KDF/comparison candidate.** | **Use for salt generation, not password derivation.** | Useful independent implementation for test parity; not preferred for production mobile KDF without successful target-device benchmarking and a reviewed comparison strategy. |

### Quick Crypto spike result qualifications

The later Android runtime section of the spike report says the Quick Crypto
adapter passed its two hard-coded 64-byte outputs, an explicit UTF-8 32-byte
case, random-byte functional checks, and fixed-length comparison behavior.
Its 600,000-iteration result is an emulator benchmark with five samples; it is
not representative-device acceptance and does not establish iOS performance.

The spike and compatibility reports label the first two outputs “RFC 7914
PBKDF2” vectors. That citation is incorrect: RFC 7914 specifies scrypt, not
PBKDF2. The output strings do match PBKDF2-HMAC-SHA-256 when independently
recomputed (including this evaluation's Python `hashlib.pbkdf2_hmac` check),
and the spike report records Node/Noble parity, but the test suite should replace
the RFC 7914 labels with an appropriate PBKDF2-HMAC-SHA-256 known-answer source
or clearly label these as independently cross-checked vectors. Do not treat the
incorrect RFC citation as proof of standards-based vector coverage.

The Quick Crypto spike's prototype validates a positive iteration count but does
not itself impose the production maximum or a parameter-version allowlist.
Production code must validate a bounded, approved parameter profile before
calling the native method.

## 3. Security and compatibility assessment

### Quick Crypto

- The v1.1.10 release is a C/C++ JSI/Nitro implementation of Node's crypto
  surface, with PBKDF2, random bytes, and `timingSafeEqual` listed in its
  implementation coverage. The Node API's callback PBKDF2 operation is the
  asynchronous form; do not use `pbkdf2Sync` for login or registration.
- This offers one common API backed by native implementations on Android/iOS
  and a native constant-time comparison primitive for fixed 32-byte values.
  Equal-length validation must occur before comparison; native constant-time
  comparison does not make email lookup, error paths, or all login processing
  constant-time.
- The project reports an Android release emulator run for the exact spike
  package set. iOS source/documentation support is not the same as an iOS build
  or runtime verification. Root-app autolinking, app-config generation,
  binary-size impact, and iOS deployment compatibility remain unverified.
- v1.x requires New Architecture/Nitro. RN 0.88.1 satisfies the architecture
  direction, but the main app still needs native generation and a custom binary.
  The current Quick Crypto setup guide includes a config-plugin/prebuild path;
  the isolated v1.1.10 Android spike ran without its plugin for this basic
  PBKDF2/comparison path. Confirm the pinned release's required plugin behavior
  in both generated native projects rather than treating the Android omission
  as proof that all configuration is optional.
- Quick Crypto is not evidence of FIPS validation. No review here establishes
  compliance certification, resistance to every native side channel, secure
  zeroization of all JS/Hermes copies, or a security audit of the full app.

### Expo Crypto

SDK 58 documents Android/iOS and Expo Go support for `getRandomBytesAsync`.
That is a good shared salt-generation API, but the documented API surface has
no PBKDF2-HMAC-SHA-256 function and no constant-time byte-comparison operation.
Do not implement PBKDF2 manually by repeatedly calling Expo's digest API: that
would add a custom KDF implementation, make performance unpredictable, and still
leave comparison unresolved. Use Expo Crypto for randomness only if the
SDK-matched package is added and the app-runtime RNG check passes.

### Noble Hashes

Noble provides a readable, dependency-light, cross-runtime JavaScript PBKDF2
implementation with an async scheduler-yielding API and can serve as an
independent parity oracle. The upstream project documents its audit history and
also explicitly cautions that JS JIT and garbage collection make strong
constant-time guarantees difficult. The local Expo Go/Hermes probe's stalled
80k operation is a material performance warning. Do not promote Noble to the
production KDF without a successful Android/iOS device benchmark and a
security-reviewed fixed-length comparison implementation.

## 4. Proposed shared interface

Keep all validation and business decisions in a shared service. Hide package
imports behind one adapter contract:

```text
CryptoBackend
  randomBytesAsync(length: 16..1024) -> Promise<Uint8Array>
  pbkdf2HmacSha256Async(
    passwordUtf8: Uint8Array,
    salt: Uint8Array,
    iterations: ApprovedIterationCount,
    outputLength: 32
  ) -> Promise<Uint8Array>
  timingSafeEqual32(a: Uint8Array, b: Uint8Array) -> boolean
```

For the recommended composition, route `randomBytesAsync` to
`expo-crypto.getRandomBytesAsync` and the PBKDF2/comparison methods to
`react-native-quick-crypto`. A single shared JS adapter can expose this
interface; the native package supplies platform-specific Android/iOS code.
Screens must not import either native package or decide parameter values.

Shared service responsibilities:

1. Count Unicode code points and enforce login `1–128`, registration
   `8–128`; never normalize or trim password input.
2. Encode the exact password string to UTF-8 once and pass bytes to the backend.
3. Generate at least 16 random salt bytes; encode stored salt and verifier as
   unpadded base64url and validate canonical decoding/lengths.
4. Accept only the fixed `PBKDF2-HMAC-SHA-256` algorithm and an explicitly
   supported `parametersVersion`. Enforce an allowlisted iteration profile and
   exactly 32 output bytes before invoking the backend.
5. Compare only two validated 32-byte verifier buffers using the native
   constant-time primitive. Return one generic login failure for unknown user
   and wrong password; never include credential data in errors/logs.
6. Store the credential only in Expo SecureStore. AsyncStorage remains for
   ordinary app data and session metadata, with the approved journal protocol
   coordinating cross-store writes.

There is no reason to create separate business logic for Android and iOS. Native
builds, native module autolinking, SecureStore backing behavior, app lifecycle,
and error mapping must nevertheless be tested separately on both platforms.

## 5. PBKDF2 parameter calibration and versioning

PBKDF2 is CPU-hard rather than memory-hard; OWASP prefers Argon2id for new
password-storage systems, but changing algorithms is outside this evaluation
and the approved contract remains PBKDF2-HMAC-SHA-256. OWASP currently cites
600,000 iterations for PBKDF2-HMAC-SHA-256 in its password-storage guidance,
including as the FIPS-oriented recommendation. Treat 600,000 as an
evidence-based **benchmark baseline**, not an approved value or a statement that
this local app is FIPS-compliant. NIST's verifier guidance is to set the cost as
high as practical without unacceptable verifier performance and to increase it
over time.

The isolated Quick Crypto Android emulator report measured 600,000 iterations
at 281.7 ms median and 390.4 ms p95 (five samples, Android 17 x86_64 emulator,
Hermes release APK). This is promising for a baseline but has too few samples,
is not a physical low-end phone, and says nothing about iOS. Do not extrapolate
from the 10k/80k/100k results; those samples were noisy and non-monotonic.

Recommended calibration procedure:

1. Before testing, product/security owners set the supported Android/iOS
   version and device floor, an interactive latency target, and whether a
   FIPS policy is actually required.
2. On low-end supported physical Android and iPhone devices, benchmark the
   exact production build, Hermes/native path, 32-byte output, same random
   salt/password byte lengths, and the proposed KDF adapter. Warm up, collect
   at least 30–50 runs per configuration, and record p50/p95/p99, cold/warm
   behavior, CPU load, UI frame/timer responsiveness, memory, and thermal
   throttling.
3. Use 600k as the first benchmark point and test upward (for example 800k,
   1M, then higher until the approved latency ceiling is reached). These are
   calibration points, **not approved stored work factors**. A suggested
   interactive target is p95 below 500 ms with a hard product ceiling of
   1 second; owners must approve or replace those targets before implementation.
4. Select one supported profile that meets the device-floor latency and
   security requirements. Never reduce iterations dynamically on slower
   devices; that would create weaker accounts. Reject stored iteration values
   outside the allowlisted profile before any expensive derivation.
5. Record `algorithm`, `parametersVersion`, `iterations`, and output length with
   each credential. Version the contract when encoding, derivation parameters,
   or supported profiles change. A successful login may be the opportunity to
   re-derive at a newer profile, but the approved initial CredentialStore is
   create-only. Any future credential replacement needs its own journaled,
   recoverable, versioned write protocol before such upgrades are enabled.

The final iteration count, allowed profile range, and whether slower devices
may be excluded from the supported floor remain approval decisions.

## 6. Required verification strategy

- **Authoritative vectors:** Use PBKDF2-HMAC-SHA-256 vectors with explicit byte
  inputs, digest, iteration count, and output length. The existing reports'
  RFC 7914 citations must be corrected because that RFC covers scrypt. Check
  every expected value against two independent implementations (for example
  OpenSSL/Node and Noble) before freezing it as a test fixture; include
  multi-block output and the approved 32-byte output.
- **Android/iOS parity:** Run identical fixtures on actual Quick Crypto
  Android and iOS release/development binaries. Compare byte-for-byte result
  hashes/bytes to the independent oracle; report platform, OS, architecture,
  build type, package versions, and parameters. Do not infer iOS from Android.
- **Unicode and boundaries:** Verify exact UTF-8 bytes for ASCII, non-ASCII,
  supplementary characters, and composed/decomposed input. Check 1, 128, and
  129 code points for login; 7, 8, 128, and 129 for registration. Preserve the
  approved no-normalization behavior for passwords.
- **Randomness:** Verify `getRandomBytesAsync(16)` returns 16 bytes on both
  platforms, salt encoding round-trips exactly, independent salts differ in
  repeated test calls, and all production code uses the async native API rather
  than Expo Crypto's synchronous development fallback. A small sample is a
  functional test, not proof of entropy.
- **Parameter guards:** Test zero, negative, fractional, over-limit, unknown
  `parametersVersion`, invalid output length, malformed base64url, short salt,
  and long/tampered fields. Spy/assert that invalid inputs are rejected before
  calling PBKDF2.
- **Verification/comparison:** Test wrong password, exact match, mismatch at
  first/middle/last bytes, and unequal/malformed lengths. Require exactly
  32-byte inputs before `timingSafeEqual`. Functional tests cannot prove timing
  behavior; inspect the native implementation and avoid claiming the entire
  login flow is constant-time.
- **Usability/performance:** Re-run the approved iteration profile on the
  lowest supported physical Android and iOS devices with at least 30–50
  samples, UI-heartbeat/frame checks, and cold/warm runs. Do not use host Node
  timing as a mobile substitute.
- **Integration:** Verify install/prebuild/autolinking in the main Expo app,
  `expo-secure-store` and Expo Crypto behavior on each OS, restart/reinstall and
  backup policies, and fail-closed behavior when the native module is absent.

No new vector or test was executed in the main app as part of this evaluation.
The Android spike results are evidence from the separate spike, not a passing
main-app or iOS suite.

## 7. SecureStore remains a separate dependency

Expo SDK 58 documents `expo-secure-store ~58.0.3` for Android, iOS, and Expo Go.
Android uses encrypted SharedPreferences backed by Android Keystore; iOS uses
Keychain. Android credentials are lost on uninstall; iOS Keychain entries may
survive reinstall with the same bundle ID. Handle SecureStore read/write errors
explicitly and never fall back to AsyncStorage.

The root app does not currently declare SecureStore, and `app.json` has no
SecureStore plugin. Add the SDK-matched package with `npx expo install` only
after implementation is authorized. Review the SDK config plugin for Android
Auto Backup exclusions (especially if custom backup rules are used) and the
approved iOS Keychain accessibility setting. The existing cross-store journal
must remain free of passwords, salts, verifiers, and derived keys.

## 8. Required additions/configuration if the recommendation is approved

1. Add SDK-matched `expo-secure-store ~58.0.3` and, for salt generation,
   `expo-crypto ~58.0.9` with `npx expo install`.
2. Add `react-native-quick-crypto@1.1.10`, `react-native-nitro-modules` at a
   version satisfying the RN 0.88 requirement (at least 0.36; the spike used
   0.37.2), and `react-native-quick-base64` (the package peer requires at least
   3.0; the spike used 3.0.3). Pin a verified compatible set; do not blindly
   copy spike ranges.
3. Add the Quick Crypto Expo config plugin and run Expo prebuild as required by
   the selected release's setup instructions. Build and install custom Android
   and iOS development binaries; Expo Go cannot load Quick Crypto's native
   module. Confirm the exact plugin effect against the release. The v1.1.10
   spike's basic Android PBKDF2/comparison run without the plugin is useful
   evidence but does not validate iOS or the main app's CNG configuration.
4. Review SecureStore's config plugin and generated native backup/accessibility
   behavior. Do not add a biometric requirement without a separate decision.
5. No web backend is selected. If web authentication remains in scope, select
   and validate a separate WebCrypto/native-or-JS implementation rather than
   assuming Quick Crypto's React Native APIs work in browsers.

## 9. Remaining risks and decisions

- iOS Quick Crypto PBKDF2, timing-safe comparison, random source, build, and
  performance are not verified in this workspace.
- The main app has no Quick Crypto or SecureStore integration; Android spike
  results do not prove root-app compatibility.
- Physical low-end Android and iOS performance data are missing; current
  emulator p95 is based on five samples.
- The Quick Crypto spike's current protocol-vector citation is wrong; replace
  it with correctly sourced PBKDF2-HMAC-SHA-256 vectors before sign-off.
- Work factor, parameter-version numbering, permitted range, latency target,
  supported OS/device floor, and future credential replacement/migration
  protocol require approval.
- Quick Crypto uses native cryptographic code but is not thereby FIPS validated
  or guaranteed free of side channels. SecureStore protects storage, not the
  whole local-only authentication system from a device owner.
- Noble's Expo Go high-iteration probe did not complete; no Noble production
  KDF or constant-time comparison is recommended on present evidence.

## References

### Workspace evidence

- [Main `package.json`](../package.json)
- [Main `app.json`](../app.json)
- [Authentication design](AUTHENTICATION_DESIGN.md)
- [Data model](DATA_MODEL.md)
- [Storage design](STORAGE_DESIGN.md)
- [Authentication implementation plan](M2B_AUTHENTICATION_IMPLEMENTATION_PLAN.md)
- [Quick Crypto spike package](../quick-crypto-spike/package.json)
- [Quick Crypto spike app configuration](../quick-crypto-spike/app.json)
- [Quick Crypto spike adapter](../quick-crypto-spike/credentialCrypto.js)
- [Quick Crypto spike results](M2B_QUICK_CRYPTO_SPIKE_RESULTS.md)
- [Expo Go/Noble compatibility results](M2B_COMPATIBILITY_RESULTS.md)

### Upstream and standards documentation

- [Expo SDK 58 Crypto](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)
- [Expo SDK 58 SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/)
- [Quick Crypto v1.1.10 README](https://github.com/margelo/react-native-quick-crypto/blob/v1.1.10/README.md)
- [Quick Crypto v1.1.10 implementation coverage](https://github.com/margelo/react-native-quick-crypto/blob/v1.1.10/.docs/implementation-coverage.md)
- [Quick Crypto setup guide](https://margelo.github.io/react-native-quick-crypto/docs/introduction/complete-setup)
- [Quick Crypto releases](https://github.com/margelo/react-native-quick-crypto/releases)
- [Node.js `timingSafeEqual`](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b)
- [Noble Hashes 2.4.0](https://github.com/paulmillr/noble-hashes/tree/2.4.0)
- [Noble Hashes PBKDF2 implementation](https://github.com/paulmillr/noble-hashes/blob/2.4.0/src/pbkdf2.ts)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [NIST SP 800-63B (current password-verifier guidance)](https://pages.nist.gov/800-63-4/sp800-63b.html)
- [NIST ACVP PBKDF specification](https://pages.nist.gov/ACVP/draft-celi-acvp-pbkdf.html)
- [RFC 8018: PBKDF2 specification](https://www.rfc-editor.org/rfc/rfc8018.html)
- [RFC 7914: scrypt specification](https://www.rfc-editor.org/rfc/rfc7914.html)
- [React Native 0.82: New Architecture only](https://reactnative.dev/blog/2025/10/08/react-native-0.82)
