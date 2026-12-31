# Rose (`@rhq/rose`)

**Speech, locally.**

An offline-first, on-device speech recognition SDK for React Native and Expo, powered by [TinyASR](https://github.com/RelayHQX/tinyasr).

- **GitHub:** [`RelayHQX/rose`](https://github.com/RelayHQX/rose)
- **Package:** `@rhq/rose`
- **Engine:** [`RelayHQX/tinyasr`](https://github.com/RelayHQX/tinyasr) (Rust + INT4 Zipformer + Silero VAD)
- **First platform:** Android (`arm64-v8a`, `x86_64`)

## Quick Start

```typescript
import { Rose } from '@rhq/rose';

// 1. Initialize runtime & model manager
await Rose.initialize();

// 2. Request microphone permission
await Rose.requestPermissions();

// 3. Download and load English model (~31 MiB compressed)
await Rose.models.download('en');
await Rose.models.load('en');

// 4. Subscribe to live partial + committed transcription events
const subscription = Rose.addListener('onTranscription', (event) => {
  console.log('Committed:', event.committedText);
  console.log('Partial:', event.partialText);
  console.log('Final?:', event.isFinal);
});

// 5. Start live dictation
await Rose.start({ language: 'en' });

// 6. Stop and obtain final second-pass result
const result = await Rose.stop();
console.log(result.text);

// 7. Cleanup
subscription.remove();
await Rose.release();
```

## Public API

| API | Purpose |
| --- | --- |
| `Rose.initialize(options?)` | Initialize native runtime and model manager |
| `Rose.models.list()` | List available models and install/load status |
| `Rose.models.download(id, options?)` | Download, verify SHA-256, and unpack model + Silero VAD |
| `Rose.models.load(id)` | Load recognizer + VAD (+ optional TinyPAR) into memory |
| `Rose.models.unload()` | Unload active model from native memory |
| `Rose.models.remove(id)` | Remove downloaded model files from disk |
| `Rose.start(options)` | Start microphone recording & live streaming inference |
| `Rose.stop()` | Finish dictation and run final full-context pass |
| `Rose.cancel()` | Cancel active recording and discard session |
| `Rose.transcribeFile(path, options)` | Transcribe WAV or encoded audio files on-device |
| `Rose.getPermissions()` / `Rose.requestPermissions()` | Check or request `RECORD_AUDIO` permission |
| `Rose.addListener(event, cb)` | Listen to `onTranscription`, `onDownloadProgress`, `onFileProgress`, `onStateChange`, `onError` |
| `Rose.release()` | Release all native resources |

## Repository Structure

```text
rose/
├── packages/react-native/   # @rhq/rose TypeScript SDK, Kotlin Expo module, JNI C++ bridge
├── native/tinyasr/          # TinyASR fork submodule (code-only, single commit)
├── native/include/          # tinyasr.h and tinylid.h
├── models/                  # manifest.json (model binaries are gitignored & downloaded on demand)
├── example/expo-app/        # Expo example app demonstrating live dictation & file transcription
├── scripts/                 # Android build, model download & checksum verification scripts
├── tests/                   # Native C++/JNI end-to-end integration tests
└── docs/                    # Architecture, models, and Android setup documentation
```

## Building from Source

```bash
# Initialize submodule
git submodule update --init --recursive

# Build libtinyasr.a for Android arm64-v8a and x86_64
./scripts/build-android.sh

# Download and verify the English model for local/native tests
./scripts/download-model.sh en
./scripts/verify-model.sh en

# Run TypeScript tests
npm test
```

## Documentation

- [Architecture](docs/architecture.md)
- [Models & Checksums](docs/models.md)
- [Android Setup](docs/android-setup.md)

## Licensing

`@rhq/rose` and TinyASR source code are licensed under the [Apache License 2.0](LICENSE). Silero VAD (`silero_vad.onnx`) is licensed under MIT. Verify individual model dataset attributions before redistribution.
