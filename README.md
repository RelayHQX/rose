# Rose (`@rhq/rose`)

**Speech, locally.**

An offline-first, on-device speech recognition SDK for React Native and Expo, powered by [`RelayHQX/tinyasr`](https://github.com/RelayHQX/tinyasr) — forked from the upstream [**TinyASR**](https://github.com/dkaraush/tinyasr) engine and [TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) models backed by Telegram.

- **GitHub:** [`RelayHQX/rose`](https://github.com/RelayHQX/rose)
- **Package:** [`@rhq/rose`](packages/react-native/README.md)
- **Engine:** [`RelayHQX/tinyasr`](https://github.com/RelayHQX/tinyasr) (fork of [`dkaraush/tinyasr`](https://github.com/dkaraush/tinyasr), Rust + INT4 Zipformer + Silero VAD + TinyPAR)
- **First platform:** Android (`arm64-v8a`, `x86_64`)

## Highlights

- **Download once, store permanently:** Models are verified via SHA-256 and saved in persistent on-device storage (`<filesDir>/rose-models` or custom `modelsDir`). Once saved, `Rose.models.load()` runs 100% offline without re-downloading.
- **Import local models:** Load or import user-provided `.tzf` / `.tzf.gz` files via `Rose.models.importFile()` or `Rose.models.loadFromPath()`.
- **38 TinyASR language packs + extra sources:** Built-in catalog with primary HuggingFace + fallback GitHub mirrors, plus `extraModels`, `manifestUrl`, and `Rose.models.register()` for custom/private model sources.
- **Live streaming & file transcription:** Distinguishes stable `committedText` from revisable `partialText`, supports `eou` end-of-turn events, context biasing, and WAV/MP3/M4A/AAC/OGG/FLAC file transcription.

## Quick Start

```typescript
import { Rose } from '@rhq/rose';

await Rose.initialize({ enableParagraphSegmentation: true });
await Rose.requestPermissions();

// Download once (saved persistently on device; skips if already installed)
if (!(await Rose.models.isInstalled('en'))) {
  await Rose.models.download('en');
}

// Load from local device storage
await Rose.models.load('en');

const subscription = Rose.addListener('onTranscription', (event) => {
  console.log('Committed:', event.committedText);
  console.log('Partial:', event.partialText);
});

await Rose.start({ language: 'en' });
const result = await Rose.stop();
console.log(result.text);

subscription.remove();
await Rose.release();
```

## Repository Structure

```text
rose/
├── packages/react-native/   # @rhq/rose TypeScript SDK, package README, Kotlin Expo module, JNI C++ bridge
├── native/tinyasr/          # TinyASR fork submodule (code-only, single commit)
├── native/include/          # tinyasr.h and tinylid.h
├── models/                  # manifest.json (38 TinyASR packs + mirrors; binaries gitignored)
├── example/expo-app/        # Expo example app demonstrating persistent models, import, live dictation & files
├── scripts/                 # Android build, model download & checksum verification scripts
├── tests/                   # Native C++ TinyASR integration tests
└── docs/                    # API reference, architecture, models, and Android setup docs
```

## Building & Testing from Source

```bash
git submodule update --init --recursive
npm install
./scripts/build-android.sh
./scripts/download-model.sh en

npm run build
npm run typecheck
npm test
npm --workspace=rose-example-app test
bash tests/native/run_native_test.sh
```

## Documentation

- [Package README (`@rhq/rose`)](packages/react-native/README.md)
- [Full API Reference](docs/api.md)
- [Architecture](docs/architecture.md)
- [Models, Storage & Extra Sources](docs/models.md)
- [Android Setup](docs/android-setup.md)

## Credits & Licensing

- **Upstream Recognition Engine & Models:** Built on [**TinyASR**](https://github.com/dkaraush/tinyasr) by Daniil Karaush and the [TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) model collection backed by Telegram (Apache-2.0).
- **Voice Activity Detection:** [Silero VAD](https://github.com/snakers4/silero-vad) (`silero_vad.onnx`, MIT).
- **Training Data Attribution:** TinyASR models were trained primarily on [YODAS v3](https://huggingface.co/datasets/espnet/yodas3) (ESPnet, CC BY 3.0).

`@rhq/rose` and TinyASR source code are licensed under the [Apache License 2.0](LICENSE). Verify individual model dataset attributions before redistribution.
