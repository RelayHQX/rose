# Android Setup & Native Build

## Prerequisites

- **Rust** (`rustup`) with Android targets:
  ```bash
  rustup target add aarch64-linux-android x86_64-linux-android
  ```
- **Android NDK** (tested with NDK r27 `27.0.12077973`) under `$ANDROID_HOME/ndk`
- **Android SDK** Platform 36 & Build Tools 36.0.0
- **CMake** (3.18.1+)

## Building TinyASR Static Libraries

```bash
# Builds arm64-v8a (devices) and x86_64 (emulators) by default
./scripts/build-android.sh

# Or build only arm64-v8a
ROSE_ANDROID_ABIS="arm64-v8a" ./scripts/build-android.sh
```

The script compiles `native/tinyasr` with `--release --features c-api` and copies:
- `libtinyasr.a` -> `native/build/android/<abi>/libtinyasr.a` and `packages/react-native/android/src/main/cpp/prebuilt/<abi>/libtinyasr.a`
- `tinyasr.h`, `tinylid.h` -> `native/include/` and `packages/react-native/android/src/main/cpp/include/`

## Permissions

`packages/react-native/android/src/main/AndroidManifest.xml` declares:
- `android.permission.RECORD_AUDIO`
- `android.permission.INTERNET` (for on-demand model downloads)

At runtime, call `await Rose.requestPermissions()` before `await Rose.start({ language: 'en' })`.
