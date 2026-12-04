# M2-B.1.2 Native Cryptography Compatibility Decision

## Decision summary

Proceed with `react-native-quick-crypto` only as a **native implementation candidate for an isolated custom-build spike**. Do not switch production authentication to it yet. The current upstream project documents Node-compatible asynchronous PBKDF2 and `timingSafeEqual`, and its C/C++ JSI/Nitro design is a plausible way to address the incomplete high-iteration Noble/Hermes run. However, neither the library nor this app has yet been built and exercised against this repository's exact Expo SDK 58 / React Native 0.88.1 dependency graph, on Android and iOS, or benchmarked at the approved work factor.

Keep PBKDF2-HMAC-SHA-256, per-user cryptographically random salts, UTF-8 password bytes, and the approved 32-byte verifier unchanged. Keep `@noble/hashes` installed and preserve the existing compatibility harness/results until a separately reviewed implementation decision.

The current upstream documentation lists minimum React Native 0.75 for Quick Crypto 1.x, and Expo SDK 58's compatibility table targets React Native 0.88. This is a favorable version-level signal, not proof of package compatibility with this project's exact SDK patch or native toolchain. The report's upstream review was performed on 2026-11-30; verify the release and peer requirements selected at implementation time.

## Project baseline

The repository currently declares Expo `^58.0.23` (lockfile `58.0.23`), React Native `0.88.1`, and React `19.3.0`. It already has the approved AsyncStorage, Expo Crypto, and Noble Hashes dependencies. Quick Crypto has **not** been installed or runtime-tested.

The prior compatibility results report that Noble passed RFC vectors and a non-ASCII check in Node, and that a 16-byte Expo Crypto random probe plus the short PBKDF2 vector worked in Android Expo Go/Hermes. The 80,000-iteration RFC vector remained pending in repeated Android emulator runs, and there is no Android measurement at 600,000 iterations. These results establish the reason to evaluate a native candidate; they do not quantify a Quick Crypto speedup.

## Compatibility evidence

| Area | Evidence and assessment | Status for this project |
|---|---|---|
| Expo / React Native | Expo SDK 58's official version table targets RN 0.88. Quick Crypto 1.x upstream states minimum RN 0.75. Upstream installation instructions include an Expo path using `expo install` and `expo prebuild`. | Plausible version compatibility; exact resolved package, Nitro peer versions and native build remain unverified. |
| Architecture | Quick Crypto 1.x uses Nitro Modules and C++/JSI. The library README says 1.x is for the New Architecture. Its RN 0.88 guidance says Nitro Modules must be at least 0.36; Nitro 0.35 has a native binding installation failure. | Verify the resolved Nitro Modules version and generated Android/iOS projects. Do not assume a JS-only upgrade suffices. |
| Android / iOS | The package is a native React Native module and documents both Android and iOS native installation paths; iOS uses CocoaPods, Android uses native autolinking/Gradle. | Both are intended targets, but neither project build has been verified here. Validate on actual custom builds. |
| Expo Go | Expo Go contains a fixed set of native modules. A library with native code absent from that binary cannot be added by loading only its JavaScript. Expo's development-build guidance says new native libraries require a project-specific app build. | **Not available in standard Expo Go.** Use a custom development build after prebuild. |
| Web | Quick Crypto's documented package installation is React Native native-module oriented. Its coverage file documents APIs implemented for the React Native package, including WebCrypto `subtle` PBKDF2; that does not establish browser bundler/runtime support. It does not document a browser build or browser `timingSafeEqual` contract. | Treat Quick Crypto as Android/iOS only unless a browser build is separately proven. Maintain a separately tested web backend if web remains in scope. |
| Async PBKDF2 | Current upstream implementation coverage marks Node-style `crypto.pbkdf2(password, salt, iterations, keylen, digest, callback)` implemented. The callback form can be wrapped as a Promise by the credential adapter. | API appears suitable; prove the chosen import, byte handling and completion behavior in Hermes/native runtime. |
| Constant-time comparison | Current upstream implementation coverage marks `crypto.timingSafeEqual(a, b)` implemented. Node documents equal-length input as required and warns the function alone does not make surrounding code timing-safe. | A documented native primitive is available as a candidate; inspect exact release implementation and test equal/mismatched lengths. Do not claim the whole authentication flow is constant-time. |
| Config plugin | The upstream Expo installation path calls `expo prebuild`. An upstream maintainer discussion says the config plugin is optional for basic crypto and handles an Xcode build workaround and optional libsodium enablement. | No plugin or libsodium setting appears necessary for PBKDF2/timing comparison. Add the plugin only if the selected release's build requires its Xcode workaround. |

References: [Expo SDK 58 version matrix](https://docs.expo.dev/versions/v58.0.0/), [Quick Crypto repository and installation](https://github.com/margelo/react-native-quick-crypto), [Quick Crypto API implementation coverage](https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md), [Expo development build FAQ](https://docs.expo.dev/develop/development-builds/faq/), and [Quick Crypto config plugin discussion](https://github.com/margelo/react-native-quick-crypto/discussions/1061).

The upstream coverage is self-maintained project documentation, not independent certification. The config-plugin detail comes from a maintainer response in a discussion rather than a formal guarantee; confirm against the exact package source and generated native build when implementing.

## Native build requirements and Expo Go

Quick Crypto includes native C++/JSI/Nitro code. A standard Expo Go binary does not contain this project-specific native module, so installing the JavaScript package alone cannot make it callable in Expo Go. The expected Expo workflow is to install the selected compatible package and peer modules, run `npx expo prebuild`, and compile a custom development client or EAS development build. After adding or changing native modules, rebuild and reinstall that client; Metro reload alone does not update native code.

The upstream React Native install lists `react-native-nitro-modules` and `react-native-quick-base64` alongside Quick Crypto. The Expo install path may resolve peer dependencies automatically, but the implementation spike must inspect `npm ls` and package peer metadata and ensure both required peers are present at versions accepted by Quick Crypto. Specifically verify Nitro >=0.36 for RN 0.88. Do not install anything as part of this evaluation.

The package exposes an Expo config plugin (`app.plugin.js`) according to the upstream maintainer discussion. That source says the plugin is not required for basic crypto; its stated functions are an Xcode build workaround and enabling libsodium when requested. PBKDF2 does not require libsodium. For the first spike, omit explicit plugin configuration unless the exact selected release or an observed iOS build failure requires it. Record any plugin/config change separately and preserve prebuild-generated files according to repository policy.

Official reference: [Expo development builds FAQ](https://docs.expo.dev/develop/development-builds/faq/). Quick Crypto install reference: [upstream README](https://github.com/margelo/react-native-quick-crypto#installation).

## PBKDF2 API and parameter mapping

Use the asynchronous Node-style API, conceptually:

```js
pbkdf2(passwordUtf8Bytes, saltBytes, iterations, 32, 'sha256', callback)
```

The callback API takes password and salt inputs, an integer iteration count, derived-key length in bytes, a digest identifier, and a completion callback. Wrap it in a Promise at the cryptography adapter boundary; do not invoke `pbkdf2Sync` on the React Native JavaScript thread. Confirm exact import/export names against the pinned package version.

For parity with the approved credential format:

- Encode the entered password exactly once as UTF-8 bytes. Do not trim or normalize it. Pass bytes rather than relying on implicit string encoding.
- Decode the stored salt into its exact original bytes and pass those bytes to PBKDF2; salt is not a UTF-8 string after decoding.
- Pass the versioned positive integer work factor read from the credential record, after strict type and upper-bound validation.
- Specify digest `sha256` (HMAC-SHA-256), derived length `32` bytes, and verify the returned output is exactly 32 bytes.
- Persist/compare the same byte representation across implementations; serialization (such as base64url) happens only at the storage boundary.

Node's API documentation specifies UTF-8 as the default encoding for string password inputs, but explicit byte encoding avoids ambiguity across the Node-compatible native shim, Noble, and WebCrypto. Quick Crypto's current API coverage confirms method presence, not all input coercion corner cases; explicit byte-array vectors are required.

## Constant-time comparison

Quick Crypto's current coverage marks `timingSafeEqual(a, b)` implemented. Node documents it as a byte-buffer comparison that requires equal lengths and explicitly warns that it does not guarantee that surrounding code is timing-safe. The adapter must reject malformed verifier lengths before invoking it, use fixed-length 32-byte derived verifiers, and avoid leaking different error paths or timing behavior that reveals more than the authentication result.

The function's API name and upstream coverage are not proof that every supported Quick Crypto release/platform has identical timing behavior. Inspect the exact pinned implementation and native code path, exercise it in Android and iOS builds, and phrase the security claim narrowly: use of the native comparison primitive; no claim that the entire login flow is constant-time. For web, there is no documented Quick Crypto Node-style comparison path; a JavaScript comparison or `SubtleCrypto` does not directly solve arbitrary verifier-byte equality. The previous report correctly leaves strict web comparison unresolved.

References: [Node.js `crypto.timingSafeEqual`](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b), [Quick Crypto coverage](https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md).

## Web compatibility

The project has a web script, so the native module choice must not silently break web bundling. The current evidence supports Quick Crypto as a React Native native package, but does not prove browser compatibility for its Node-style `pbkdf2` or `timingSafeEqual` APIs. Its documented WebCrypto coverage refers to its own React Native implementation and is not evidence that its package runs in a browser.

If web remains supported, place cryptographic operations behind a small platform adapter. Use Quick Crypto only on native platforms after build validation. Use a separately reviewed browser backend (for example, browser `SubtleCrypto` PBKDF2) for derivation, and explicitly document that constant-time byte comparison remains unresolved there. Do not claim platform-wide constant-time comparison until a supported web strategy is evidenced and tested. Another option is to hold web authentication out of scope, but that requires an explicit product/architecture decision because the existing project exposes a web script.

## Performance comparison and benchmark gate

Quick Crypto describes its C/C++ JSI implementation as much faster than JavaScript implementations and includes an example benchmark suite. This is a reason to test it, not a Quick Crypto measurement for this app: the upstream claim is broad, and the example suite does not establish this application's PBKDF2 latency, Expo SDK, exact build mode, or minimum device behavior.

Noble's recorded Windows Node host medians were about 60 ms at 10,000 iterations, 494 ms at 100,000, and 3,599 ms at 600,000, with a 32-byte output. These are **host-only Node measurements**. The Android Expo Go/Hermes 80,000-iteration vector did not complete in the prior run, and no Android 600,000 result exists. Do not compare native estimates to the Windows Node measurements as though they were equivalent.

The spike should benchmark the exact 32-byte output, password-byte conversion, salt bytes, async API, and iteration settings in release-like custom Android and iOS builds. Use the same hardware/runtime conditions and fixed non-secret benchmark inputs for both Noble and Quick Crypto. Warm up, run repeated samples, and record median/p95, cold start, UI heartbeat/frame responsiveness, build mode, OS/device, package versions, and thermal conditions. Include at least 10,000, 80,000, 100,000, and the design's 600,000 reference point. Select and version the iteration count only after measurements meet an agreed interactive latency budget; do not weaken the approved algorithm to make a benchmark pass.

## Same-vector validation plan

Run tests through the credential adapter in each supported runtime, using only published/fixed public test inputs (never real credentials):

1. RFC 7914 section 11 PBKDF2-HMAC-SHA-256 vector 1: ASCII password `passwd`, salt `salt`, 1 iteration, 64-byte output. Check all 64 bytes against the published value.
2. RFC 7914 section 11 vector 2: ASCII password `Password`, salt `NaCl`, 80,000 iterations, 64-byte output. Check all 64 bytes. This is a parity/performance case, not a recommended account output length.
3. Approved-format case: 32-byte output using a fixed salt and the chosen test iteration count. Compare Quick Crypto bytes to the installed Noble implementation and an independent Node `crypto.pbkdf2` result.
4. UTF-8 case: use a fixed non-ASCII password including a supplementary code point and a fixed byte-array salt. Explicitly encode the expected UTF-8 bytes, derive with the same fixed parameters in Quick Crypto, Noble and Node, and require byte-for-byte equality and length 32.
5. Comparison cases: equal 32-byte values return true; a difference in the first, middle, and last byte returns false; unequal lengths are rejected before calling `timingSafeEqual`. Confirm no accidental string/hex lexicographic comparison.
6. Run the vectors on Android and iOS custom builds and separately on web's selected backend. Keep Expo Go only for the existing baseline because it cannot load Quick Crypto's native implementation.

Use [RFC 7914 section 11](https://www.rfc-editor.org/rfc/rfc7914.html#section-11) for published vectors. The current baseline result document records prior Noble/Node results for comparison.

## Recommended implementation architecture

Keep PBKDF2 and comparison behind an infrastructure-facing credential crypto adapter called by the authentication service. It should accept a password string and validated credential parameters, explicitly UTF-8 encode the string, return a 32-byte derived verifier, and expose a verifier comparison operation that checks fixed lengths. It must not read/write storage or navigate screens.

Use platform resolution or an equivalent explicit dependency boundary:

- Native Android/iOS adapter: Quick Crypto async PBKDF2 plus `timingSafeEqual`, after custom-build/vector/performance validation.
- Web adapter (if retained): separately tested browser-compatible PBKDF2 backend; clearly mark comparison security as unresolved unless a defensible primitive is demonstrated.
- Noble remains installed as the existing baseline and may serve as a test oracle/fallback only after its mobile performance and comparison limitations are understood. Do not silently switch runtime algorithms based on catch blocks or unsupported platform detection.

Keep random salt generation through the already-approved Expo Crypto API unless a separate investigation changes that choice. Keep account parameters versioned in stored credential records. Do not make PBKDF2 algorithm changes or silently alter work factors in this adapter.

## Security considerations

- Native code improves the opportunity for predictable performance and a native comparison primitive but does not make local authentication server-enforced or protect editable AsyncStorage data.
- PBKDF2 verifiers remain subject to offline guessing if local records are extracted; use the selected work factor and strong user passwords. Avoid logging passwords, salt/verifier bytes, or derived outputs.
- `timingSafeEqual` has a fixed-length precondition; reject malformed lengths safely before comparison. It does not make password parsing, account lookup, error handling, or the whole login flow constant-time.
- Clear transient UI password state after use where practical. JavaScript/native copies and garbage collection mean reliable secret erasure cannot be promised.
- Native dependency and OpenSSL/platform updates become part of the security maintenance surface. Pin and review the exact release, peer dependency tree, advisories and platform builds.
- Local role/ownership checks remain defense-in-depth for a local-first app, not a substitute for server authorization.

## Remaining risks and gates

1. Exact Quick Crypto version and peer compatibility for Expo `58.0.23`, RN `0.88.1`, and Nitro >=0.36 has not been resolved in this repo; package installation and native compilation are intentionally not part of this evaluation.
2. Neither Android nor iOS custom builds have been compiled or run with Quick Crypto; native autolinking, Nitro codegen, iOS deployment settings, and Xcode compatibility remain unverified.
3. Expo Go cannot validate Quick Crypto. A custom development build and access to Android/iOS toolchains/devices are required for the spike.
4. No Quick Crypto KAT or UTF-8 runtime result exists yet. Node compatibility claims and coverage docs are not substitutes for same-runtime tests.
5. No apples-to-apples Quick Crypto performance measurement exists. The Noble Android high-work-factor baseline is also incomplete.
6. Browser support and constant-time verifier comparison remain unresolved if web authentication remains a supported target.
7. The exact behavior and implementation of `timingSafeEqual` must be reviewed in the pinned release; no whole-flow constant-time guarantee is justified.
8. The SDK install check previously reported pre-existing Expo patch-version recommendations; resolve those only in an authorized dependency step, then repeat native build compatibility checks.

## References

- [Expo SDK 58 version matrix](https://docs.expo.dev/versions/v58.0.0/)
- [Expo SDK 58 development-build FAQ](https://docs.expo.dev/develop/development-builds/faq/)
- [React Native Quick Crypto repository, versions, benchmarks, and install](https://github.com/margelo/react-native-quick-crypto)
- [Quick Crypto 1.x API implementation coverage](https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md)
- [Quick Crypto Expo config plugin discussion](https://github.com/margelo/react-native-quick-crypto/discussions/1061)
- [Node.js PBKDF2 and `timingSafeEqual` documentation](https://nodejs.org/api/crypto.html)
- [RFC 7914 section 11 test vectors](https://www.rfc-editor.org/rfc/rfc7914.html#section-11)
- [Prior M2-B.1 compatibility results](M2B_COMPATIBILITY_RESULTS.md)
