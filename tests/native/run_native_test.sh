#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BUILD_DIR="$ROOT_DIR/tests/.build"
mkdir -p "$BUILD_DIR"

if [[ ! -f "$ROOT_DIR/models/en-es-it-pt.tzf" || ! -f "$ROOT_DIR/models/silero_vad.onnx" ]]; then
  echo "Downloading English + VAD models for native test..."
  "$ROOT_DIR/scripts/download-model.sh" en
fi

echo "Building host libtinyasr.a..."
cargo build --manifest-path "$ROOT_DIR/native/tinyasr/Cargo.toml" --release --features c-api

echo "Compiling native C++ integration test..."
g++ -std=c++17 -O2 \
  -I"$ROOT_DIR/native/include" \
  "$ROOT_DIR/tests/native/test_rose_native.cpp" \
  "$ROOT_DIR/native/tinyasr/target/release/libtinyasr.a" \
  -lpthread -ldl -lm \
  -o "$BUILD_DIR/test_rose_native"

SAMPLE_WAV=""
if command -v espeak-ng >/dev/null 2>&1 && command -v ffmpeg >/dev/null 2>&1; then
  RAW_WAV="$BUILD_DIR/sample_raw.wav"
  SAMPLE_WAV="$BUILD_DIR/sample_16k.wav"
  espeak-ng -s 145 -w "$RAW_WAV" "Hello from Rose speech recognition on device."
  ffmpeg -y -loglevel error -i "$RAW_WAV" -ar 16000 -ac 1 -sample_fmt s16 "$SAMPLE_WAV"
fi

echo "Running native TinyASR integration test..."
"$BUILD_DIR/test_rose_native" "$ROOT_DIR" "$SAMPLE_WAV"
