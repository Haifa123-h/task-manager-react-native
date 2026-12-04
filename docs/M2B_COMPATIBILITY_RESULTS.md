# M2-B.1 Dependency and Cryptography Compatibility Results

## Summary

Installed the approved packages and created an isolated Expo Go probe at [`compatibility-harness/`](../compatibility-harness/). SDK 58 Expo Go loaded the probe on the Android emulator. The Expo Crypto random-byte test and the first RFC PBKDF2 vector passed on Hermes. Two published PBKDF2 vectors and a non-ASCII UTF-8 check passed in Node against independent Node crypto. The Expo install check did not pass because two pre-existing Expo packages are behind the CLI's current patch recommendations.

The most important unresolved result is performance: the 80,000-iteration, 64-byte RFC vector did not finish in repeated Expo Go/Hermes emulator runs, including a minified JS bundle. No 600,000-iteration Android result was obtained, and no Android latency conclusion should be inferred from the Node measurements. The compatibility workstream is therefore **partially validated, with the mobile KDF performance gate still open**.

## Installed package versions

| Package | `package.json` | `package-lock.json` | Result |
|---|---:|---:|---|
| Expo | `^58.0.23` | `58.0.23` | Existing; unchanged. |
| React Native | `0.88.1` | `0.88.1` | Existing; unchanged. |
| React | `19.3.0` | `19.3.0` | Existing; unchanged. |
| `@react-native-async-storage/async-storage` | `2.2.0` | `2.2.0` | Installed by Expo SDK-aware installer. |
| `expo-crypto` | `~58.0.9` | `58.0.9` | Installed by Expo SDK-aware installer. |
| `@noble/hashes` | `^2.4.0` | `2.4.0` | Installed from npm. |
| Expo Go used for Android probe | SDK 58 binary `58.0.6` | n/a | Downloaded from Expo's `expo-go` tool and installed on the existing AVD; removed the downloaded APK after the run. |

The SDK installer reported that it added two SDK 58 compatible native modules. No Quick Crypto or other cryptographic package was installed.

## Expo compatibility check

Ran the requested `npx expo install --check` with Expo's compatibility metadata available. It exited with status 1 and reported:

- `expo@58.0.23` should be `~58.1.0` according to the currently installed CLI metadata.
- `expo-status-bar@58.0.4` should be `~58.0.5`.
- It did not list AsyncStorage `2.2.0` or Expo Crypto `58.0.9` as incompatible.

The two warnings concern pre-existing packages and were not changed in this dependency-only workstream. Re-run the check after an explicit decision to align those pre-existing versions. Expo SDK 58 docs list AsyncStorage `2.2.0` and Expo Crypto `~58.0.9` as their recommendations ([SDK 58 AsyncStorage](https://docs.expo.dev/versions/v58.0.0/sdk/async-storage/), [SDK 58 Crypto](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)).

`npm install` reported four moderate audit findings after each install. No `npm audit fix` was run because changing unrelated transitive dependencies was outside the approved scope.

## Secure random results

The Expo Go/Hermes probe called `Crypto.getRandomBytesAsync(16)` twice. Both calls returned `Uint8Array` values of exactly 16 bytes, and their byte encodings differed. **Result: pass in Expo Go on the Android emulator.** This is a functional API check, not a statistical entropy test.

The probe used only random salts and fixed public test inputs. It did not create or store a real user credential. Expo's SDK 58 API documents `getRandomBytesAsync` on Android, iOS, and web, returning a promise of random bytes; use this async API rather than the synchronous API that documents a debugger fallback.

## PBKDF2 known-answer and UTF-8 results

### Independent Node execution

Used installed `@noble/hashes` 2.4.0 `pbkdf2Async(sha256, ...)` with `node:assert` and compared the published RFC 7914 PBKDF2-HMAC-SHA-256 vectors. Both passed:

| Published vector | Parameters | Result |
|---|---|---|
| RFC 7914 §11 vector 1 | Password `passwd`, salt `salt`, `c=1`, `dkLen=64` | Pass; output matched all 64 expected bytes. |
| RFC 7914 §11 vector 2 | Password `Password`, salt `NaCl`, `c=80,000`, `dkLen=64` | Pass; output matched all 64 expected bytes. |

RFC 7914 specifies the vectors as ASCII octet sequences and publishes the expected values in §11 ([RFC 7914](https://www.rfc-editor.org/rfc/rfc7914.html#section-11)).

For a non-ASCII password `päss🔐`, an explicit six-byte-array salt, `c=1,200`, and `dkLen=32`, Noble's UTF-8 string input matched Node's independent `crypto.pbkdf2Sync` result byte-for-byte. Output length was exactly 32 bytes. The resulting test-only output was `925102b45577113a1d13645e05779aaa90a246a6777fb003fb2cd841bdaa99ca`.

Also verified a 32-byte Noble output length in the Node cross-check. These tests use fixed, public, non-user data only.

### Expo Go / Hermes execution

The SDK 58 Expo Go app loaded `compatibility-harness` on the `Medium_Phone` Android AVD (`sdk_gphone64_x86_64`, Android 17). The probe reported:

- Two secure random values had the expected 16-byte lengths and differed.
- RFC 7914 §11 vector 1 (`c=1`, `dkLen=64`) passed in Hermes.

The probe did **not** report the `c=80,000` vector, the UTF-8 vector, the explicit 32-byte Android output check, or the AsyncStorage runtime read/write test. In both development and minified bundle runs it remained busy after the `c=1` result while working on the high-iteration operation. The process was stopped without marking those cases as passes. The harness source was then trimmed to run the short `c=1` published vector in the final probe, but the final attempt also remained busy after that result; no high-iteration Android operation completed. Treat Expo Go/Hermes execution for the installed Noble release as **not validated for the complete test set**.

## Android runtime and performance

The compatibility probe ran through SDK 58 Expo Go `58.0.6` on the `Medium_Phone` AVD: emulator model `sdk_gphone64_x86_64`, Android release `17`, 64-bit x86 runtime. Expo CLI reported SDK version `58.0.0` and bundled the harness for Android; this confirms the probe bundle loaded in Expo Go/Hermes.

The in-app benchmark sequence was not reached because the high-iteration vector remained pending. No Android measurement for 10,000, 100,000, or 600,000 iterations was captured. No physical Android handset was attached. **Do not substitute a projection from Node results for the requested Android benchmark.**

### Host-only timing (not Android evidence)

For diagnostic context only, repeated Noble `pbkdf2Async` on the Windows host with Node `v24.15.0`, `sha256`, 32-byte output, fixed benchmark-only password/salt, and `asyncTick: 8`. Three samples per setting:

| Iterations | Samples (ms) | Median (ms) |
|---:|---:|---:|
| 10,000 | 70.41, 60.35, 50.38 | 60.35 |
| 100,000 | 494.14, 454.83, 499.58 | 494.14 |
| 600,000 | 3,268.18, 3,646.78, 3,598.50 | 3,598.50 |

These values are measurements of Node on the development host only. Host CPU/model identification via Windows CIM was denied, so it is not recorded. They are not Expo, Hermes, or mobile measurements and must not be used to select the persisted work factor. OWASP currently lists 600,000 iterations for PBKDF2-HMAC-SHA-256 as a reference recommendation; the app still needs an Android release-build benchmark against the actual supported device floor ([OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)).

## Async behavior and AsyncStorage

Noble's asynchronous API works in Node and returns a promise; its source uses scheduler yields with `asyncTick`. The Android harness initiated the async API in Expo Go, but the high-work-factor call did not complete during the runs. The harness includes a heartbeat check during its iteration benchmarks, but those benchmarks were never reached; therefore no positive Android UI-responsiveness result is claimed.

The harness includes an AsyncStorage write/read/remove probe using a unique temporary key, but it executes only after the KDF checks. The Android run did not get far enough to report it. AsyncStorage package installation and bundling succeeded; **native AsyncStorage read/write behavior remains unverified in this run**.

## Constant-time comparison findings

- `expo-crypto` documents randomness, digest and encryption APIs, but no fixed-length constant-time byte comparator.
- `@noble/hashes` documents constant-time goals for its own cryptographic internals, while its current README explicitly warns that JIT compilation and garbage collection make constant-time resistance extremely difficult or unattainable as a guarantee in JavaScript. The package has no supported verifier-comparison API for this use case.
- A fixed-length XOR-accumulator loop with no early return can avoid obvious prefix-dependent exits, but Hermes/JIT/runtime behavior means it cannot honestly be called constant-time.
- Web Crypto `SubtleCrypto.verify()` verifies signatures/MACs with key objects; it is not a general byte-array equality function for PBKDF2 outputs. It does not by itself solve this design's cross-platform verifier comparison requirement.
- Quick Crypto was not installed, as instructed. Its current API coverage now lists both `crypto.pbkdf2` and `crypto.timingSafeEqual`; this makes it a possible Android/iOS comparison provider in a custom native build, but it was not installed or validated in this workstream. The package's WebCrypto coverage is separate from its Node-style API; a browser comparison path and parity/security story still need verification.

**Finding:** strict constant-time verifier comparison is unresolved across Android, iOS, and web. Do not claim constant-time authentication based on Noble or a handwritten JavaScript loop. This remains a security/design implementation blocker to resolve before authentication is described as complete.

## Remaining blockers

1. The high-iteration Noble KDF did not complete in the Android Expo Go/Hermes probe, even in a minified bundle. Determine whether the delay comes from emulator performance, the 100 ms scheduler tick, or Noble's RN/Hermes implementation. Benchmark on a representative physical Android release build and tune scheduler yield settings before accepting this KDF for registration/login.
2. No Android measurement at 600,000 iterations exists. The approved security reference is 600,000; obtain and record an actual Android release-build result before choosing parameters.
3. AsyncStorage read/write/remove, non-ASCII derivation, and exact 32-byte output have not passed in the Android runtime harness, though UTF-8 and 32-byte output passed against Node crypto.
4. Strict constant-time comparison is unsupported/unproven in JavaScript across the target platforms. Resolve implementation strategy without claiming a guarantee the runtime cannot provide.
5. Expo `install --check` still flags pre-existing `expo` and `expo-status-bar` patch versions. Align them only in an explicitly authorized dependency adjustment.
6. The install output reported four moderate npm audit findings; inspect and triage separately before release.

## Files changed and Git status

Files created for the allowed isolated probe and results:

- `compatibility-harness/App.js`
- `compatibility-harness/app.json`
- `compatibility-harness/index.js`
- `compatibility-harness/package.json`
- `docs/M2B_COMPATIBILITY_RESULTS.md`

Dependency installation modified `package.json` and `package-lock.json`. `REACT_NATIVE_PROJECT_AUDIT.md` was not modified. The downloaded Expo Go APK was removed after emulator installation. No application screen, App.js, authentication code, data model, or M2-A design document was changed. Nothing was staged or committed.

At report creation, Git status should retain pre-existing untracked project docs from the readiness audit plus the compatibility harness/results, and show only the two package files as modified. Re-check with `git status --short` after this report is saved.

## References

- [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/)
- [Expo SDK 58 AsyncStorage reference](https://docs.expo.dev/versions/v58.0.0/sdk/async-storage/)
- [Expo SDK 58 Crypto reference](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)
- [Expo Go SDK 58 installation and compatibility](https://expo.dev/go?device=false&platform=android&sdkVersion=58)
- [RFC 7914 §11, PBKDF2-HMAC-SHA-256 vectors](https://www.rfc-editor.org/rfc/rfc7914.html#section-11)
- [Noble Hashes PBKDF2 implementation](https://github.com/paulmillr/noble-hashes/blob/main/src/pbkdf2.ts)
- [Noble Hashes security and constant-time caveat](https://github.com/paulmillr/noble-hashes#security)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [MDN SubtleCrypto `verify()`](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/verify)
- [Quick Crypto current API implementation coverage](https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md)
- [Quick Crypto `timingSafeEqual` history](https://github.com/margelo/react-native-quick-crypto/issues/737)
