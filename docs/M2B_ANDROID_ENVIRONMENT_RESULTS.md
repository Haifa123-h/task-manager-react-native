# M2-B.1.4 Android Environment Results

**Date:** 2026-11-30

**Branch:** `feature/m2b-persistence-auth`

## Outcome

The Android SDK and emulator environment were repaired. The existing `quick-crypto-spike` release APK built successfully, installed on the `Medium_Phone` AVD, and launched. No app source, authentication logic, dependency manifest, or compatibility result files were changed in this workstream.

## Installed Android components

| Component | Installed version / state |
| --- | --- |
| Android SDK platform | API 37 (`android-37.0`; package metadata reports revision 2) |
| Android build tools | 36.0.0 and 37.0.0 |
| Android command-line tools | `cmdline-tools/latest` (23.0 legacy wrapper forwarding to the current `android` CLI) |
| NDK | 27.1.12297006 (r27b), as required by the generated Gradle project |
| CMake | 3.31.6 |
| Ninja bundled with CMake | 1.12.1 |
| Emulator | 37.2.12; API 37 x86_64 Google Play system image |
| SDK licenses | `android-sdk-license` file present; SDK package installation completed successfully |

The NDK installation was verified from `source.properties` (`Pkg.Revision=27.1.12297006`) and the presence of `toolchains/llvm/prebuilt/windows-x86_64/bin/clang.exe` and `ndk-build.cmd`.

## NDK provisioning failure and repair

The previous Gradle-triggered provisioning attempt left a zero-byte `android-ndk-r27b-windows.zip` and an incomplete NDK installer stub. This was a partial download/interrupted provisioning, not an invalid NDK version. A separate SDK-manager command also failed with `Package ndk not found` because the installed legacy wrapper forwarded the semicolon-form package ID to the newer Android CLI, which expects slash-form package paths.

The available package was confirmed using the Android SDK CLI and installed through the supported SDK manager:

```powershell
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\android.exe" sdk install ndk/27.1.12297006
```

The SDK manager downloaded and extracted the full NDK archive (reported as 745.3 MB downloaded and 2.2 GB extracted). The compiler and NDK build scripts are now present.

## Windows native build path repair

After NDK installation, the release build first failed in Ninja 1.10.2 while creating a deeply nested C++ object path under `node_modules`. Windows long-path support was enabled at the OS level, but the SDK's older Ninja did not support the generated path length. A temporary `R:` workspace mapping did not resolve it because Gradle
autolinking canonicalized native module paths back to the original workspace
path.

Following Expo's Windows long-path guidance, CMake 3.31.6 (which bundles Ninja 1.12.1) was installed and the user-level Gradle configuration was set to:

```properties
android.cmakeVersion=3.31.6
```

This setting is in `%USERPROFILE%\.gradle\gradle.properties`, outside the repository. The temporary `R:` drive mapping was removed. The successful build log confirmed Expo selected CMake 3.31.6. CMake and Quick Crypto emitted deprecation warnings, but no blocking compilation errors.

Expo reference: [Windows long path troubleshooting](https://docs.expo.dev/troubleshooting/windows-long-paths/). Android SDK references: [Install and configure the NDK](https://developer.android.com/studio/projects/install-ndk) and [sdkmanager](https://developer.android.com/tools/sdkmanager).

## Emulator and ADB

The existing `Medium_Phone` AVD (Android API 37, x86_64) initially did not register correctly with ADB; the device was reported offline during startup. Restarting the ADB server and starting the AVD with a clean, headless boot allowed it to finish booting. The final `adb devices -l` state was:

```text
emulator-5554 device product:sdk_gphone64_x86_64 model:sdk_gphone64_x86_64 device:emu64xa
```

`sys.boot_completed` returned `1`. Hardware acceleration was available through WHPX. The emulator remains running at the end of this task.

## Release build, install, and launch

Build command, run from `quick-crypto-spike\android`:

```powershell
.\gradlew.bat clean assembleRelease --no-daemon
```

Result: **BUILD SUCCESSFUL**, exit code 0, 426 actionable tasks (382 executed, 44 up to date), completed in 24m 7s. The build compiled the configured Android ABIs (`armeabi-v7a`, `x86`, `x86_64`, and `arm64-v8a`) and completed release resource processing, minification, and APK packaging.

The resulting `app-release.apk` was installed with `adb install -r`; Android returned `Success`. The app was launched with `adb shell monkey -p com.haifa_kechcihe.taskmanagerrnquickcryptospike 1`. Verification returned process ID `5297`, and `dumpsys activity` identified `com.haifa_kechcihe.taskmanagerrnquickcryptospike/.MainActivity` as the top resumed activity. The package manager resolved the installed `base.apk` path.

This validates native build, installation, and launch only. It does not constitute a new PBKDF2 vector, performance, or end-to-end cryptography test.

## Remaining environment limitations

- The user-level Gradle setting selecting CMake 3.31.6 is local machine configuration, not versioned project configuration. Another Windows development machine may need the same setting and SDK package to avoid the Ninja path failure.
- The native build reports deprecated CMake and OpenSSL APIs and Gradle deprecation notices. They did not prevent this build, but should be revisited when upgrading the native toolchain or Quick Crypto.
- iOS was not built or tested; this task validated the Android environment only.
- No new app behavior or cryptographic correctness tests were performed as part of this environment repair.

## Git state

The branch remained `feature/m2b-persistence-auth`. No files were staged. The only file created for this task is this report. Existing dirty and untracked work from earlier tasks remains present and was preserved; `REACT_NATIVE_PROJECT_AUDIT.md`, compatibility harness files, prior reports, package manifests, and the spike project were not modified by this task.
