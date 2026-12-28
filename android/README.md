# HumSafar for Android

This Android application renders the live HumSafar Next.js interface in a platform WebView. It shares web sessions within the app, the FastAPI booking rules and the configured sandbox. It has its own cookie store, launcher icon, back navigation and reconnect action. HTTP is restricted to the debug loopback host. The release origin must be an HTTPS host.

## Windows SDK build

From the repository root in PowerShell, use `./android/build-debug.ps1` for a local debug build without Gradle. This build path uses SDK 36, build tools 36.0.0 and JDK 21. Override the defaults with `-Sdk` and `-Jdk`. It creates `android/build/HumSafar-debug.apk` and keeps a development-only debug key under the ignored build directory. Never use this key for distribution.

With `npm run dev` running and one authorized device connected, run `./android/run-debug.ps1`. It checks the local services, reverses the USB port, installs the debug APK and starts the activity. Select a specific device with `-Serial` if needed. The app requires the development server and the reverse tunnel for online use.

## Debug on a device or emulator

Use JDK 21, Gradle 8.11.1, Android SDK Platform 35, build tools and platform tools. The minimum Android API level is 26. Open the android folder as a Gradle project or run the following from it. Keep `npm run dev` running at the repository root in another terminal.

```sh
gradle --no-daemon :app:lintDebug :app:assembleDebug
adb reverse tcp:3000 tcp:3000
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n in.humsafar.carpool.dev/in.humsafar.carpool.MainActivity
```

The reverse tunnel exposes the Next.js server to the attached test device. FastAPI stays on the computer. Use only synthetic @example.test credentials. Remove the tunnel with `adb reverse --remove tcp:3000` when finished.

## Verification

- The repository checks run navigation tests and include a job to lint, assemble and upload the debug APK. The Android build requires the SDK and access to Gradle dependencies.
- Test on API 26 and a current Android device. Exercise sign-in, keyboard resizing, Back, system bars, denied location, approximate city selection with a simulated position, host restart and retry.
- Use two test accounts for seat requests, sandbox checkout, messages and refund. Verify offline recovery and logout. Check external Maps links and the emergency dialler without placing a call.
- The app requests coarse and fine location on the app origin to suggest nearby public landmarks. Test both permission levels and denial. The system document picker grants access to a selected image for photo uploads or ticket scanning. General WebView file access stays disabled. There is no JavaScript-to-native bridge. Native background push is not included. Device notifications, QR image capture, Web Share and file downloads depend on browser capabilities. Use manual boarding codes when scanning is unavailable. These features need device validation.
- Build a release candidate with `gradle :app:bundleRelease -PhumsafarOrigin=https://YOUR_HOST` after substituting a lowercase staging host. Release signing and distribution require separate configuration. Never ship a debug APK or embed provider secrets.
