# M2-B.1 Dependency and Cryptography Compatibility Report

## Purpose and scope

This report investigates SDK 58 package compatibility and candidate password derivation implementations for M2-B. It does not install packages or implement application code. The approved architecture remains Expo SDK 58, React Native JavaScript, AsyncStorage JSON collections, PBKDF2-HMAC-SHA-256, and cryptographically secure random per-user salts.

## Existing versions

Read-only inspection of `package.json` and `package-lock.json` found:

| Package | Declared / locked version | Status |
|---|---:|---|
| `expo` | `^58.0.23` / `58.0.23` | Installed project SDK major is 58. |
| `react-native` | `0.88.1` / `0.88.1` | Matches the SDK 58 target line (0.88). |
| `react` | `19.3.0` | Matches SDK 58 reference. |
| `@react-native-async-storage/async-storage` | absent | Not installed. |
| `expo-crypto` | absent | Not installed directly in this project's dependencies. |
| `@noble/hashes` | absent | Candidate pure JavaScript KDF dependency; not installed. |
| `react-native-quick-crypto` | absent | Candidate native crypto alternative; not installed. |

The SDK 58 reference maps SDK `58.0.0` to React Native `0.88` and React `19.3.0`; the lockfile's RN patch version is `0.88.1`. SDK 58 documentation lists AsyncStorage `2.2.0` and Expo Crypto `~58.0.9` as recommended versions. Use Expo's installer at implementation time instead of pinning by hand, then check `npx expo install --check` and the resulting lockfile.

## Compatibility matrix

| Candidate | Android | iOS | Web | Expo Go | Development build / native config |
|---|---|---|---|---|---|
| `@react-native-async-storage/async-storage` 2.2.0 (SDK 58 recommended) | Supported | Supported | Supported | Included in Expo Go | Not required for normal Expo Go use; verify installed version and platform build. |
| `expo-crypto` `~58.0.9` for random bytes / UUID | Supported | Supported | Supported | Included in Expo Go | Not required for APIs used here. |
| `@noble/hashes` asynchronous JavaScript PBKDF2 | JavaScript package; expected to run in RN/Hermes, verify in target build | Same | Supported JavaScript/WebCrypto wrapper available | No native module; smoke test the actual Expo Go/Hermes runtime | No native config or prebuild expected. It is a candidate pending on-device smoke tests and performance results. |
| `react-native-quick-crypto` | Native implementation documented | Native implementation documented | No same package web implementation established in reviewed docs | Requires native code; not suitable for standard Expo Go without a custom native client | Requires `expo prebuild` and a development/production native build. Its current installation guidance calls for Nitro Modules; React Native 0.88 requires Nitro Modules 0.36 or newer. |

AsyncStorage SDK 58 docs identify its API as asynchronous, persistent, unencrypted key-value storage, list Android, iOS, web and Expo Go support, and recommend version `2.2.0`. Expo Crypto SDK 58 docs list Android, iOS, web and Expo Go and recommend `~58.0.9`. Its `getRandomBytesAsync(byteCount)` returns a `Promise<Uint8Array>` of random bytes, accepts 0–1024 bytes, and does not document the development `Math.random` fallback listed for the synchronous API. Use the asynchronous function for salts.

## PBKDF2 implementation recommendation

### Recommended first implementation: `@noble/hashes` `pbkdf2Async`

Use `pbkdf2Async` from `@noble/hashes/pbkdf2.js` with `sha256` from `@noble/hashes/sha2.js` as the initial cross-platform implementation candidate. The upstream package documents asynchronous PBKDF2-HMAC and explicit `c` (iteration count) and `dkLen` (derived byte length) options. It accepts byte arrays; its source documents that string inputs are UTF-8 encoded. The async implementation has an `asyncTick` scheduler-yield option, which can limit how long individual JavaScript work periods block the event loop. The project documentation says it supports major platforms/runtimes and may need a `getRandomValues` polyfill for React Native; this app should use Expo Crypto's documented secure RNG directly for salt generation and should not use a library RNG unless separately verified.

This is the best first candidate for this project's supported targets because it is JavaScript-only: one implementation can serve Android, iOS, Expo Go, and web without a native module, prebuild, or per-platform KDF fork. Upstream publishes the PBKDF2 API and RFC 8018 reference, and the package is actively maintained. Its repository reports an independent Cure53 audit at v1.0.0 with exclusions and subsequent self-audit/testing practices; that is useful evidence, not a claim that the currently installed candidate version or this app's integration is independently certified.

The plan remains conditional on the implementation spike. Validate the exact installed version, Expo Go/Hermes module loading, test vectors, input encoding, output bytes, and release-build performance before storing credentials. Do not assume that JavaScript source support alone proves behavior on this app's full device matrix.

### Native alternative: `react-native-quick-crypto`

Quick Crypto is a maintained C++/JSI implementation of Node crypto APIs. Its project documents an Expo installation followed by `expo prebuild`, and documents that RN 0.88 requires Nitro Modules 0.36 or newer. Its current implementation coverage lists PBKDF2 in its WebCrypto implementation. This could improve mobile KDF throughput and provide a native `crypto.subtle` path, but it introduces native build requirements and is not available in the standard Expo Go binary. The reviewed package references do not establish a single `react-native-quick-crypto` implementation for browser web builds, so web would need a separate browser WebCrypto backend or another supported library. That creates more dependency and cross-backend parity work than the JavaScript-first candidate.

Use Quick Crypto only if Noble's measured runtime fails the agreed latency budget, and only after confirming Expo SDK 58/RN 0.88 support for the exact releases and build environment. Do not rely on `expo-crypto` digest APIs as a PBKDF2 replacement: the SDK 58 Crypto reference documents digest and random functions but no PBKDF2 API.

## Input, salt, output, parameter, and comparison requirements

These constraints follow the approved M2-A credential design:

- Treat the entered password as an exact JavaScript string, encode once as UTF-8 bytes, and derive from those exact bytes. Do not trim, lowercase, or Unicode-normalize passwords. Include tests with non-ASCII and supplementary code points to catch UTF-16/UTF-8 mistakes.
- Generate at least 16 bytes of fresh salt for every user with `Crypto.getRandomBytesAsync(16)` (or a larger reviewed value), never a constant, timestamp, `Math.random`, email-derived salt, or shared salt. The salt is public metadata and may be stored beside the verifier.
- Use PBKDF2 with HMAC-SHA-256 and store the algorithm identifier, parameter/encoding version, integer iteration count, output length, unpadded base64url salt, and 32-byte derived verifier as specified by the approved data model. Confirm the returned result is a `Uint8Array` of exactly the expected length before encoding or comparing.
- Persist and reuse the exact stored versioned parameters during login. Validate parameter types and safe bounds before running a stored KDF so malformed/tampered records cannot request unbounded work. Unknown algorithms/versions fail closed; do not silently fall back to a weaker digest or a new iteration count.
- Compare equal-length verifier bytes with a full-length, non-short-circuit comparison and reject length mismatch before comparison. JavaScript source-level comparison cannot by itself promise constant-time execution across Hermes/JIT/web engines. The approved design requests constant-time comparison, so the implementation spike must resolve how this requirement is met on each supported runtime. If strict constant-time assurance is required, a vetted native comparison primitive or crypto API/backend is needed; document any remaining platform limitation rather than claiming a guarantee from an ordinary byte loop.
- Do not log password text, salt-derived candidates, verifier values, or KDF exceptions containing credential material. Clear screen password state and avoid retaining byte buffers longer than needed; JavaScript garbage collection does not guarantee secure erasure of every copy.

## Secure random API recommendation

Use Expo SDK 58's `expo-crypto` `getRandomBytesAsync(16)` for each per-user salt. It is available across Android, iOS, and web and is included in Expo Go. The synchronous `getRandomBytes` API explicitly documents a `Math.random` development fallback for React Native Debugger, so it is not suitable for credential salts. `Crypto.randomUUID()` is also documented as using cryptographically secure random values and can be considered for IDs, but the storage plan's ID behavior should be implemented separately from password salt generation.

## Native build and configuration requirements

For the recommended initial set (AsyncStorage + Expo Crypto + Noble Hashes), SDK documentation lists the Expo packages in Expo Go and Noble requires no native module. No config plugin, prebuild, or custom development client is indicated by the reviewed documentation for these APIs. Confirm that the actual SDK 58 Expo Go client and target platforms load and run them before implementation sign-off.

Quick Crypto is different: its Expo instructions explicitly include `expo prebuild`; its native modules must be compiled into a custom development/production build, so standard Expo Go is insufficient. For RN 0.88 its README calls out Nitro Modules 0.36+ as required. Treat switching to it as an implementation choice that needs the mobile and web matrix resolved first.

## Benchmark method for iteration selection

OWASP's current Password Storage Cheat Sheet lists 600,000 iterations for PBKDF2-HMAC-SHA-256 as its recommended work factor. Use this as the security reference point, not as a performance claim for this app. Because the planned Noble path runs in JavaScript, benchmark the exact candidate build and devices before fixing versioned account parameters.

1. Build a small isolated benchmark harness around the exact production credential adapter and a fixed non-secret test password/salt. Confirm output against published PBKDF2-HMAC-SHA-256 known-answer test vectors before timing.
2. Test the candidate OWASP work factor and nearby values on the lowest-spec supported Android device and a representative supported iPhone, plus the supported web browser if web remains in scope. Use a release or release-like Hermes/native build, not remote JS debugging or a development-mode timing as the final result.
3. Warm up first, run enough repeated derivations to report median and p95, and separately measure cold-start behavior, UI responsiveness/frame drops, and device thermal effects. Repeat on each target and backend (Expo Go for initial compatibility, then the actual build used for release).
4. Confirm `pbkdf2Async` yields often enough to keep the interface responsive; benchmark `asyncTick` settings as well as iteration counts. A yielding function still consumes CPU and can take longer overall.
5. Choose the highest iteration count that meets a product-approved interactive login latency budget on the slowest supported device while satisfying the security baseline. If the baseline cannot meet the agreed budget, evaluate the native alternative or revisit the product budget through an explicit decision; do not silently pick an under-strength value. Record the iteration count, output length, library version, runtime/build, devices, and benchmark date in the credential parameters/version.
6. Re-run the benchmark after major runtime/library upgrades and use a future parameter-version migration strategy for records created with earlier values.

## Recommended dependencies and next authorized installation commands

Subject to human approval for the implementation step:

```powershell
npx expo install @react-native-async-storage/async-storage expo-crypto
npm install @noble/hashes
npx expo install --check
```

The first command lets the installed Expo SDK select compatible AsyncStorage and Expo Crypto versions. The second adds the pure JavaScript PBKDF2 candidate. The third checks Expo package compatibility after installation. No command above was run for this investigation.

If the compatibility/benchmark spike selects Quick Crypto instead of Noble, do not install both by default. Review its current Expo/RN 0.88 peer requirements, then use SDK-compatible Expo installation for the package and required Nitro dependencies, run `npx expo prebuild`, and use a custom development build. The need for a separate web backend remains unresolved for that alternative.

## Security limitations

AsyncStorage is unencrypted local key-value storage. Salted PBKDF2 verifiers prevent direct password recovery but do not prevent offline guessing after local data extraction; strength depends on password quality and work factor. Local session and role data remain editable by a device owner. PBKDF2 does not encrypt the task data, and local role checks are not server authorization. Random salt plus PBKDF2 is not production-grade authentication against a compromised device. A pure JavaScript KDF also exposes runtime timing/performance variability; constant-time comparison assurance is unresolved per platform.

## Remaining uncertainties and implementation gate

- Expo SDK documentation gives version recommendations, but the proposed packages have not been installed or exercised against the repo's actual Expo Go client, Hermes runtime, native targets, or web bundler.
- Confirm `@noble/hashes` release version/engine support and `pbkdf2Async` import behavior with the current Metro/Expo toolchain at implementation time.
- Validate `TextEncoder` availability for Hermes if using string API inputs; safer integration is to encode explicitly with a verified UTF-8 implementation and pass byte arrays so the approved exact-byte contract is unambiguous.
- Run PBKDF2 known-answer vectors on Noble and, if Quick Crypto is considered, its WebCrypto/native backends to prove identical HMAC-SHA-256 bytes for the same parameters.
- Resolve an implementable constant-time verifier comparison approach on iOS, Android, and web before calling authentication complete.
- Agree latency budget and final iteration count only after representative release-build measurements. OWASP's 600,000 iteration recommendation may be expensive in pure JavaScript on lower-end phones.
- Decide whether web is a supported release target. `package.json` currently includes `npm run web`, so the investigation treats web as retained unless the project explicitly changes that scope.
- No dependencies were installed, no application code or package files were changed, and no M1/M2-A design document was modified.

## References

- [Expo SDK 58 reference and version matrix](https://docs.expo.dev/versions/v58.0.0/)
- [Expo SDK 58 AsyncStorage reference](https://docs.expo.dev/versions/v58.0.0/sdk/async-storage/)
- [Expo SDK 58 Crypto reference](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)
- [AsyncStorage upstream repository](https://github.com/react-native-async-storage/async-storage)
- [Noble Hashes upstream repository and PBKDF2 usage](https://github.com/paulmillr/noble-hashes)
- [Noble Hashes PBKDF2 implementation](https://github.com/paulmillr/noble-hashes/blob/main/src/pbkdf2.ts)
- [Noble Hashes package metadata](https://github.com/paulmillr/noble-hashes/blob/main/package.json)
- [React Native Quick Crypto upstream repository and Expo installation](https://github.com/margelo/react-native-quick-crypto)
- [React Native Quick Crypto API implementation coverage](https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)
