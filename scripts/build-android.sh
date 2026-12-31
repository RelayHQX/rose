#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TINYASR_DIR="$ROOT_DIR/native/tinyasr"
OUT_BASE="$ROOT_DIR/native/build/android"
PKG_CPP_DIR="$ROOT_DIR/packages/react-native/android/src/main/cpp"

ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
API_LEVEL="${ANDROID_API_LEVEL:-24}"

if [[ -n "${ANDROID_NDK_HOME:-}" && -d "${ANDROID_NDK_HOME}" ]]; then
  NDK_DIR="$ANDROID_NDK_HOME"
elif [[ -d "$ANDROID_SDK/ndk" ]]; then
  NDK_DIR="$(ls -1d "$ANDROID_SDK/ndk"/* 2>/dev/null | sort -V | tail -n 1 || true)"
else
  NDK_DIR=""
fi

if [[ -z "$NDK_DIR" || ! -d "$NDK_DIR" ]]; then
  echo "Error: Android NDK not found. Set ANDROID_NDK_HOME or install NDK under \$ANDROID_HOME/ndk." >&2
  exit 1
fi

HOST_OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
HOST_ARCH="$(uname -m)"
if [[ "$HOST_OS" == "darwin" ]]; then
  PREBUILT_TAG="darwin-x86_64"
  [[ -d "$NDK_DIR/toolchains/llvm/prebuilt/darwin-arm64" ]] && PREBUILT_TAG="darwin-arm64"
else
  PREBUILT_TAG="linux-$HOST_ARCH"
fi

TOOLCHAIN_BIN="$NDK_DIR/toolchains/llvm/prebuilt/$PREBUILT_TAG/bin"
if [[ ! -d "$TOOLCHAIN_BIN" ]]; then
  echo "Error: NDK LLVM toolchain not found at $TOOLCHAIN_BIN" >&2
  exit 1
fi

ABIS="${ROSE_ANDROID_ABIS:-arm64-v8a x86_64}"

mkdir -p "$ROOT_DIR/native/include" "$PKG_CPP_DIR/include"
cp "$TINYASR_DIR/include/tinyasr.h" "$ROOT_DIR/native/include/tinyasr.h"
cp "$TINYASR_DIR/include/tinylid.h" "$ROOT_DIR/native/include/tinylid.h"
cp "$TINYASR_DIR/include/tinyasr.h" "$PKG_CPP_DIR/include/tinyasr.h"
cp "$TINYASR_DIR/include/tinylid.h" "$PKG_CPP_DIR/include/tinylid.h"

build_abi() {
  local abi="$1"
  local rust_target=""
  local clang_prefix=""
  local env_upper=""

  case "$abi" in
    arm64-v8a)
      rust_target="aarch64-linux-android"
      clang_prefix="aarch64-linux-android${API_LEVEL}"
      env_upper="AARCH64_LINUX_ANDROID"
      ;;
    armeabi-v7a)
      rust_target="armv7-linux-androideabi"
      clang_prefix="armv7a-linux-androideabi${API_LEVEL}"
      env_upper="ARMV7_LINUX_ANDROIDEABI"
      ;;
    x86_64)
      rust_target="x86_64-linux-android"
      clang_prefix="x86_64-linux-android${API_LEVEL}"
      env_upper="X86_64_LINUX_ANDROID"
      ;;
    x86)
      rust_target="i686-linux-android"
      clang_prefix="i686-linux-android${API_LEVEL}"
      env_upper="I686_LINUX_ANDROID"
      ;;
    *)
      echo "Unsupported Android ABI: $abi" >&2
      exit 1
      ;;
  esac

  echo "Building tinyasr for $abi ($rust_target)..."
  env \
    "CARGO_TARGET_${env_upper}_LINKER=$TOOLCHAIN_BIN/${clang_prefix}-clang" \
    "CARGO_TARGET_${env_upper}_AR=$TOOLCHAIN_BIN/llvm-ar" \
    "CC_${rust_target//-/_}=$TOOLCHAIN_BIN/${clang_prefix}-clang" \
    "AR_${rust_target//-/_}=$TOOLCHAIN_BIN/llvm-ar" \
    cargo build --manifest-path "$TINYASR_DIR/Cargo.toml" --release --features c-api --target "$rust_target"

  local built_lib="$TINYASR_DIR/target/$rust_target/release/libtinyasr.a"
  if [[ ! -f "$built_lib" ]]; then
    echo "Error: Expected output missing: $built_lib" >&2
    exit 1
  fi

  mkdir -p "$OUT_BASE/$abi" "$PKG_CPP_DIR/prebuilt/$abi"
  cp "$built_lib" "$OUT_BASE/$abi/libtinyasr.a"
  cp "$built_lib" "$PKG_CPP_DIR/prebuilt/$abi/libtinyasr.a"
  echo "Built $OUT_BASE/$abi/libtinyasr.a ($(du -h "$OUT_BASE/$abi/libtinyasr.a" | cut -f1))"
}

for abi in $ABIS; do
  build_abi "$abi"
done

echo "Android TinyASR build complete."
