# Repository guidance

This is an Android and iOS-targeted Expo-managed React Native application written in JavaScript. Keep shared behavior platform-neutral where practical, and preserve working behavior. Web is out of scope. Inspect existing code before modifying it; keep changes small, coherent, and maintainable. Do not expand the scope of a milestone without approval.

Android and iOS are required delivery targets; Web is out of scope. Use Windows/Android SDK tooling for Android verification and a macOS/Xcode environment when iOS build or runtime verification is needed. An unavailable iOS toolchain does not block shared-code development, but do not claim iOS compatibility or cross-platform acceptance without actual iOS verification. Preserve historical exploratory reports and follow D18 in `docs/DECISIONS.md` for current platform scope.

## Architecture conventions

- Keep React Navigation unless an explicit architecture decision changes it.
- Put navigation setup and route definitions in `src/navigation/`.
- Put screens in `src/screens/` and shared UI in `src/components/`.
- Put persistence-specific code in `src/database/`.
- Put application operations and integrations in `src/services/`.
- Put shared state providers in `src/context/`, reusable hooks in `src/hooks/`, and shared fixed values in `src/constants/`.
- Put infrastructure-independent helpers in `src/utils/`.
- Put static images in `assets/images/` and fonts in `assets/fonts/`.
- Keep presentation separate from persistence and business logic.
- Enforce user ownership in application operations. Validate inputs and handle asynchronous errors; never silently swallow persistence errors.

These folders express responsibilities. Their presence does not mean related features are implemented.

## Expo and dependencies

Before modifying code that uses Expo, EAS, or React Native APIs:

1. Read the Expo SDK major version from `package.json`.
2. Consult `https://docs.expo.dev/versions/v<major>.0.0/`.
3. Consult `https://docs.expo.dev/llms.txt` when necessary.
4. Use documentation matching the installed SDK.

Do not introduce dependencies without justification. For Expo-compatible packages, use `npx expo install <package>` so the version is compatible with the installed SDK. The repository currently uses npm (`package-lock.json`).

## Data and security

The agreed initial persistence direction is local JSON records in AsyncStorage, with dedicated persistence modules. Treat local role checks and local data as distinct from server-enforced authorization. Never store plaintext passwords or secrets, and never claim production-grade authentication security without an appropriate design and implementation.

## Verification and Git

Run relevant verification commands after changes. Check `package.json` for available scripts; do not claim unavailable lint, typecheck, or test commands exist. Never commit, push, merge, or create pull requests unless the user explicitly asks.
