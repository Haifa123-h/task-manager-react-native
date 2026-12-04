# M2-B.1.6 Cross-Platform Crypto and Integration Readiness

**Assessment date:** 2026-11-30
**Branch:** `feature/m2b-persistence-auth`
**Decision:** Defer production integration and the final PBKDF2 iteration count.

**Subsequent implementation status:** Shared authentication code and the
Quick Crypto / Expo Crypto / SecureStore dependencies have since been added to
the root app under separate MVP authorization. This update does not supersede
the production deferral below: no PBKDF2 profile is approved, and root-app
Android/iOS native verification remains outstanding.

## Executive decision summary

`react-native-quick-crypto` 1.1.10 is a verified Android implementation candidate for the approved PBKDF2-HMAC-SHA-256 credential format. Its asynchronous callback API and 32-byte derivation passed the existing Android Hermes release-spike vectors. The native equal-length comparison also passed functional Android checks. This is Android evidence only, not a cross-platform acceptance.

Do not adopt Quick Crypto as the production credential adapter yet. No iOS build or runtime test has been performed. Quick Crypto's native package documentation does not establish a browser build, and the existing web path has neither run the same PBKDF2 vectors nor resolved a safe verifier comparison. Browser `SubtleCrypto` offers a plausible PBKDF2 implementation with the same algorithm and inputs, but that path is untested here.

Keep the approved credential design unchanged: PBKDF2-HMAC-SHA-256, exact UTF-8 password bytes, a unique random per-user salt of at least 16 bytes, a 32-byte verifier, and parameters stored with the credential. Treat 600,000 iterations as a candidate for further cross-platform measurement only. No final work factor is approved.

This decision concerns production acceptance of the cryptographic backend. It
does not authorize a PBKDF2 work factor or establish that the current root-app
integration works on either native platform. The later MVP implementation
preserves the approved AsyncStorage/SecureStore architecture and keeps
credential operations gated.

## Exact versions inspected

Versions below were read from installed package manifests and the project manifest. They were already present in the worktree before this report; no dependency was installed or changed for this assessment.

| Package | Installed version | Relevance |
|---|---:|---|
| `expo` | 58.0.23 | Expo SDK baseline |
| `react-native` | 0.88.1 | React Native baseline |
| `react` | 19.3.0 | React baseline |
| `react-native-quick-crypto` | 1.1.10 | Native crypto candidate |
| `react-native-nitro-modules` | 0.37.2 | Required Quick Crypto peer |
| `react-native-quick-base64` | 3.0.3 | Required Quick Crypto peer |
| `expo-crypto` | 58.0.9 | Approved cross-platform random-bytes provider candidate |
| `@noble/hashes` | 2.4.0 | Existing comparison/reference implementation |

Quick Crypto 1.1.10 declares peers `react` and `react-native` at any version, `react-native-nitro-modules >=0.31.2`, `react-native-quick-base64 >=3.0.0`, and optional `expo >=48.0.0`. Its upstream README states React Native 0.75 as the minimum for the 1.x line and identifies 1.x with the New Architecture/Nitro Modules. The installed peer versions satisfy those declared package ranges; the README and package metadata do not prove this application's iOS or web compatibility.

Expo SDK 58's versioned documentation and the repository's existing M2-B decision identify React Native 0.88 as the SDK baseline. The project is on 0.88.1. This is favorable version-level evidence, not an actual app build result.

## Platform support matrix

| Platform | Quick Crypto 1.1.10 evidence | PBKDF2 / comparison status | Decision |
|---|---|---|---|
| Android | Installed native module; release APK ran on Android 17/API 37 x86_64 emulator with Hermes. | Android spike passed RFC 7914 vectors, an approved-format UTF-8 32-byte derivation, equal/unequal comparison cases, and async benchmark probes. | **Candidate validated functionally on one emulator.** Physical Android coverage and representative latency remain open. |
| iOS | Package contains an iOS podspec and native sources. No iOS build or runtime test has been performed; this assessment host is Windows without Xcode. | No iOS vectors, comparison checks, or timings. | **Not verified.** Do not claim iOS compatibility for this project. |
| Web | Quick Crypto's installed package is built around Nitro native modules and provides no browser export/build in its package metadata. Its README and upstream coverage list React Native APIs; this does not establish browser runtime support. | No Quick Crypto web bundle or runtime test. Browser `SubtleCrypto` PBKDF2 is a standards-based candidate, but the project's web vector parity and a safe byte-comparison strategy are unverified. | **Not verified.** Use a separately validated browser implementation if web remains supported; do not silently fall back. |

### iOS native requirements

The inspected Quick Crypto podspec sets its iOS minimum through React Native's `min_ios_version_supported`. In the installed React Native 0.88.1 CocoaPods helper, that value is **iOS 15.1**; the same helper reports **Xcode 16.1** as its minimum supported Xcode version. Nitro Modules uses the same React Native minimum. These are source-inspected requirements, not proof the app builds at those minimums.

The upstream Quick Crypto 1.1.10 installation instructions require the native package and its Nitro/Quick Base64 peers, then CocoaPods installation (`pod install`). For an Expo-managed project, prebuild is required to generate native projects and autolink native modules; a custom development or release build is required because standard Expo Go cannot be extended with a native module absent from its fixed binary. Quick Crypto's podspec also downloads a checksum-pinned OpenSSL Apple XCFramework during podspec evaluation. Its optional libsodium path is not required for PBKDF2.

No iOS native project was built or run for this assessment. The Expo iOS deployment target is not explicitly set in the repository's `app.json`; generated-project configuration and pod installation still need validation on macOS/Xcode.

### Web path and parity

Expo SDK 58 documents `TextEncoder` on all platforms. The installed Expo Crypto 58.0.9 package implements async secure random bytes on native and web, and the SDK 58 docs list Android, iOS, Web, and Expo Go support. That makes it a suitable random-byte API candidate for a common adapter; its integration in the authentication app is not tested here.

For browser derivation, Web Crypto `SubtleCrypto` supports PBKDF2 and SHA-256. A parity implementation would import the exact `TextEncoder` UTF-8 bytes as PBKDF2 key material and call `deriveBits` with `{ name: "PBKDF2", hash: "SHA-256", salt: decodedSaltBytes, iterations }` for **256 bits**. Salt must be decoded from the stored encoding to its original bytes before derivation. This maps to the approved 32-byte PBKDF2 output without changing algorithm or parameters. It is a proposed mapping, not a test result.

The project has an Expo web script/configuration, but the browser backend has not been run against the same fixed input vectors. Quick Crypto's Android `timingSafeEqual` is a native Nitro primitive; neither that API nor its native timing behavior is available as an established browser contract. Web Crypto does not expose a general-purpose constant-time equality operation for arbitrary verifier bytes. A JS comparison must not be described as guaranteed constant-time. Do not enable web authentication until verifier comparison has an explicitly reviewed and tested approach or web authentication is expressly excluded.

## Verified facts and unverified assumptions

**Verified by installed source inspection**

- Quick Crypto 1.1.10 exports the Node-style `pbkdf2(password, salt, iterations, keylen, digest, callback)` API and `timingSafeEqual(a, b)`.
- PBKDF2 accepts byte-oriented `BinaryLike` values and converts inputs to `ArrayBuffer`; it validates integer iteration count and key length and normalizes the digest name.
- The callback API calls the Nitro `pbkdf2` promise and returns derived bytes through the callback. Its native source routes work through Nitro's async promise path. The sync API also exists but is not appropriate for authentication derivation on the JS thread.
- The Quick Crypto JS comparison slices typed-array views to their byte offset/length and rejects unequal lengths with `RangeError`. The C++ implementation calls OpenSSL `CRYPTO_memcmp` for equal-length inputs.
- Quick Crypto and Nitro podspecs compile native C++/Apple sources and defer the iOS deployment target to the installed React Native setting.
- The installed Expo Crypto API declares `getRandomBytesAsync(byteCount): Promise<Uint8Array>`; its source validates a 0–1024-byte request. The app design requires at least 16 salt bytes.

**Verified by reported runtime evidence**

- The Android release-spike report records successful Quick Crypto 1.1.10 derivations for RFC 7914 section 11 vectors 1 and 2, plus a fixed non-ASCII UTF-8 case yielding the expected 32-byte result.
- On the Android emulator, equal 32-byte verifier buffers compared equal; different equal-length values compared unequal; mismatched lengths were rejected. These are functional observations, not a measured timing guarantee.
- The benchmark report records asynchronous calls and JavaScript/UI heartbeats during the higher-iteration operations. It does not report frame-rate/jank measurements.
- The Android evidence is from one Android 17/API 37 x86_64 emulator and the results in `docs/M2B_QUICK_CRYPTO_SPIKE_RESULTS.md`. No physical Android device result is recorded there.

**Not verified**

- Quick Crypto iOS build, CocoaPods integration, runtime vectors, comparison behavior, or performance.
- A production-shaped 32-byte test vector on iOS and web, or the same vector on all three platforms.
- Browser web bundling/runtime with either Quick Crypto or `SubtleCrypto`; the prior spike report says web export stopped because web runtime dependencies were missing, before Quick Crypto web compatibility could be established.
- Expo Crypto salt generation in the production app runtime on each platform.
- A timing guarantee for `CRYPTO_memcmp` on all builds/platforms or for the overall login flow. The C++ source and functional result alone do not prove the surrounding flow is constant-time.
- Production performance on slower physical Android devices, iOS devices, or browsers.

## PBKDF2 API and parameter mapping

The approved mapping remains:

| Contract item | Required value |
|---|---|
| Algorithm | PBKDF2-HMAC-SHA-256 |
| Password input | Exact password string encoded once as UTF-8 bytes; no trimming or Unicode normalization |
| Salt | Unique CSPRNG-generated byte array, at least 16 bytes; pass decoded bytes, not its base64url text |
| Iteration count | Positive integer from the credential's versioned parameter policy; final value is deferred |
| Quick Crypto digest argument | `'sha256'` |
| Derived-key length | `32` bytes (`keylen=32`) |
| Web Crypto derive length | `256` bits |
| Persisted encoding | Keep the approved unpadded base64url encoding for salt and verifier; encode/decode only at the storage boundary |

Quick Crypto's async API is callback-based, not a Promise-returning public method: `pbkdf2(passwordBytes, saltBytes, iterations, 32, 'sha256', callback)`. The adapter may wrap that callback as a Promise and must reject native errors, validate that the result is exactly 32 bytes, and never call `pbkdf2Sync` in the UI execution path. The previous Android test vectors include 64-byte RFC outputs as test vectors; those RFC cases do not change the approved production verifier length of 32 bytes.

For comparison, Quick Crypto requires equal byte lengths; the adapter must validate both verifier values as exactly 32 bytes before invoking the primitive. A valid same-length difference returns `false`; malformed inputs produce a safe structured error instead of reaching native code. Node's documentation likewise requires equal-length inputs and cautions that `timingSafeEqual` does not make surrounding code timing-safe.

## Production credential adapter contract

This is a contract only; no adapter or authentication code is implemented by this decision.

The authentication service should call one platform-independent adapter through the service/integration boundary in `src/services/`. It must not import Quick Crypto, Web Crypto, or platform-native details directly into authentication screens or persistence modules.

The adapter contract should provide:

1. **`generateSalt()`** — asynchronously return at least 16 cryptographically secure random bytes. Prefer the already-approved Expo Crypto random-bytes API where supported; verify it at runtime on each target platform. Never use `Math.random`.
2. **`deriveVerifier(password, saltBytes, parameters)`** — asynchronously encode the exact password as UTF-8, derive PBKDF2-HMAC-SHA-256 using the recorded positive iteration count and 32-byte output length, and return exactly 32 verifier bytes. Accept salt bytes, not salt text. Algorithm and output length are fixed by the approved design; do not silently switch either by platform.
3. **`compareVerifiers(left, right)`** — accept only two exactly 32-byte values and return a boolean for valid inputs using a platform-appropriate safe comparison primitive. Return a structured invalid-input error for malformed lengths. Native Quick Crypto behavior is functionally tested on Android; a defensible web implementation and iOS verification remain gates.
4. **Structured errors** — expose stable, non-secret error codes and safe messages for invalid parameters/input, random-source unavailability, derivation failure, and malformed verifier. Do not expose native exception text, passwords, salt bytes, verifier bytes, or library-specific error types. Map errors into the existing `{ ok, data, error }` result envelope expected by authentication services.
5. **Encapsulation** — hide platform selection, imports, callbacks, buffers, Web Crypto objects, and native errors from the authentication service and all screens. Do not add a silent fallback that changes algorithms or parameters when a backend fails.

Credential persistence continues to follow `docs/AUTHENTICATION_DESIGN.md` and `docs/STORAGE_DESIGN.md`: versioned parameters, unique salt and derived verifier encoded as unpadded base64url, and no plaintext password, session secret, or verifier logging. This contract does not authorize changes to the User model or AsyncStorage design.

## Iteration-count assessment

The Android release-spike report records five measured samples per count after one warm-up. It reports the median and nearest-rank p95; with only five measurements, the p95 is the maximum sample, not a stable tail-latency estimate.

| Iterations | Android emulator median | Reported p95 | Relevant observation |
|---:|---:|---:|---|
| 10,000 | 6.6 ms | 17.4 ms | Completed before a 50 ms timer tick |
| 80,000 | 61.3 ms | 211.5 ms | Timer and rendered heartbeat advanced |
| 100,000 | 49.3 ms | 173.3 ms | High variation; median below the 80,000 run illustrates sample noise |
| 600,000 | 281.7 ms | 390.4 ms | Timer and rendered heartbeat advanced during derivations |

The data supports **600,000 as a candidate for the next physical-device and cross-platform benchmark**, not as a production selection. It was responsive enough for JavaScript timers and React updates in this single emulator run, but the observed 390.4 ms maximum of five samples, emulator scheduling/thermal behavior, and lack of frame/jank measurement limit the conclusion. Emulator x86_64 performance does not substitute for slower physical Android devices; iOS and web latency are unknown. Five samples per count are insufficient for a reliable p95 policy.

Do not select a lower count simply to improve latency. Do not assign different unrecorded counts by platform. Before choosing a final versioned work factor, benchmark the same 32-byte output, UTF-8 conversion, salt bytes, and operation path on representative lower-end physical Android, iOS, and web targets, with sufficient repeated samples, median/p95, build/runtime details, and responsiveness observations. If the common policy does not meet the agreed interaction budget everywhere, resolve the platform/product scope explicitly rather than silently weakening or varying parameters.

## Local-only credential security limitations

PBKDF2 protects against direct password recovery from stored records; it does not make local authentication a server security boundary. A person controlling the device, app process, or backups may inspect or edit AsyncStorage, alter local roles or sessions, replace the app, or bypass application-level checks. A stolen salt/verifier pair enables offline password guessing, and the chosen work factor only raises its cost. Local role and ownership checks remain defense-in-depth, not server-enforced authorization.

The adapter cannot promise complete erasure of password bytes from JavaScript/native memory or garbage-collected copies. Passwords and credential bytes must not enter logs, analytics, exception messages, crash metadata, or operation IDs. Do not describe this local-only design as production-grade identity or authentication security.

## Risks and unresolved questions

- Will Quick Crypto 1.1.10 and Nitro 0.37.2 build and run with this project's exact Expo 58.0.23 / React Native 0.88.1 iOS prebuild, CocoaPods setup, and Xcode toolchain?
- Will iOS PBKDF2 outputs and equal-length comparison behavior match Android and the reference vectors?
- Is web authentication in scope? If it is, can browser `SubtleCrypto` reproduce the exact fixed vectors and parameter policy in the supported browser set, and what reviewed method satisfies the adapter's safe-comparison contract?
- Does Expo Crypto 58.0.9 generate suitable unique salt bytes in the app on Android, iOS, and web? The API and documentation are present, but the integration has not been tested end-to-end.
- What latency and responsiveness are acceptable on the slowest supported physical Android/iOS device and web target? Existing Android p95 values use five emulator samples only.
- What final iteration count satisfies that budget consistently without reducing the approved security target?
- Native package/toolchain upgrades, the RN-derived iOS deployment target, CocoaPods downloads, and browser support need ongoing compatibility review.

## Final recommendation

**Defer production enablement.** Quick Crypto 1.1.10 remains an unverified root-app
candidate despite its Android spike evidence. Complete root-app Android and iOS
build/runtime/vector checks, validate SecureStore and Expo Crypto behavior,
gather representative performance data, and approve a parameter profile before
enabling credential operations. Web remains out of scope. Shared
authentication-development work was authorized separately; this decision still
does not approve a production iteration count.

## Evidence and references

Repository evidence:

- `docs/AUTHENTICATION_DESIGN.md` — approved local credential representation, UTF-8 handling, errors, and security limits.
- `docs/STORAGE_DESIGN.md` — approved AsyncStorage architecture.
- `docs/M2B_CRYPTO_IMPLEMENTATION_DECISION.md` — earlier candidate and compatibility rationale.
- `docs/M2B_ANDROID_ENVIRONMENT_RESULTS.md` — Android build environment validation.
- `docs/M2B_QUICK_CRYPTO_SPIKE_RESULTS.md` — exact installed versions and Android vectors, comparison cases, and benchmark samples.
- Installed source: `node_modules/react-native-quick-crypto/src/pbkdf2.ts`, `src/utils/timingSafeEqual.ts`, `cpp/pbkdf2/HybridPbkdf2.cpp`, `cpp/utils/HybridUtils.cpp`, and `QuickCrypto.podspec`.
- Installed source: `node_modules/react-native-nitro-modules/NitroModules.podspec`, `node_modules/react-native-quick-base64/react-native-quick-base64.podspec`, and `node_modules/react-native/scripts/cocoapods/helpers.rb`.
- Installed random API source: `node_modules/expo-crypto/src/Crypto.ts` and `src/ExpoCrypto.web.ts`.

Official documentation:

- [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/)
- [Expo SDK 58 Crypto API](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)
- [Expo SDK 58 common APIs and TextEncoder](https://docs.expo.dev/versions/v58.0.0/sdk/expo/)
- [Expo development builds FAQ](https://docs.expo.dev/develop/development-builds/faq/)
- [Quick Crypto 1.1.10 README](https://github.com/margelo/react-native-quick-crypto/blob/v1.1.10/README.md)
- [Quick Crypto 1.1.10 API coverage](https://github.com/margelo/react-native-quick-crypto/blob/v1.1.10/.docs/implementation-coverage.md)
- [Web Crypto `SubtleCrypto.deriveBits`](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveBits)
- [Node.js `crypto.timingSafeEqual`](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b)
- [RFC 7914 section 11](https://www.rfc-editor.org/rfc/rfc7914.html#section-11)
