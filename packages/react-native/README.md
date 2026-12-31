# `@rhq/rose`

**Speech, locally.**

An offline-first, on-device speech-to-text SDK for **React Native** and **Expo**, powered by [**TinyASR**](https://github.com/dkaraush/tinyasr) (forked at [`RelayHQX/tinyasr`](https://github.com/RelayHQX/tinyasr)) and the [TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) quantized INT4 Zipformer models backed by Telegram, alongside Silero VAD and optional TinyPAR paragraph segmentation.

- **100% on-device inference** — zero cloud audio streaming, works offline after model download or import.
- **Download once, store permanently** — models are saved in persistent app storage (`context.filesDir/rose-models` or custom `modelsDir`), SHA-256 verified, and never re-downloaded unless `force: true` or deleted.
- **Import local models** — import `.tzf` / `.tzf.gz` files directly from device storage (`Rose.models.importFile`) or load from an arbitrary path (`Rose.models.loadFromPath`).
- **38 built-in TinyASR model packs + custom sources** — covers 75+ languages with automatic HuggingFace + GitHub mirror fallback, plus `extraModels`, `manifestUrl`, and `Rose.models.register()` for custom/private model feeds.
- **Live dictation & file transcription** — separates stable `committedText` from revisable `partialText`, supports end-of-turn (`eou`) events, context biasing, and bounded-memory WAV/M4A/MP3 file transcription.

## Installation

```bash
npm install @rhq/rose
```

Rebuild your Expo / React Native Android binary so `RoseModule` and `librose_jni.so` are linked:

```bash
npx expo prebuild --platform android
npx expo run:android
```

`packages/react-native/android/src/main/AndroidManifest.xml` automatically declares `android.permission.RECORD_AUDIO` and `android.permission.INTERNET`.

## Quick Start (Download Once, Load Offline Forever)

```typescript
import { Rose } from '@rhq/rose';

// 1. Initialize runtime & persistent model store
await Rose.initialize({ enableParagraphSegmentation: true });

// 2. Check if already saved on device; only download on first run
const saved = await Rose.models.isInstalled('en');
if (!saved) {
  await Rose.models.download('en'); // saves persistently & verifies SHA-256
}

// 3. Load from device storage into memory
await Rose.models.load('en');

// 4. Listen for live committed + partial transcription updates
const sub = Rose.addListener('onTranscription', (event) => {
  // Render event.committedText as normal text and event.partialText as italic/open text
  console.log({
    text: event.text,
    committedText: event.committedText,
    partialText: event.partialText,
    isFinal: event.isFinal,
  });
});

// 5. Request microphone permission and start dictation
const perms = await Rose.requestPermissions();
if (perms.granted) {
  await Rose.start({ language: 'en' });
}

// 6. Stop recording and get final full-context transcription
const result = await Rose.stop();
console.log(result.text);

// 7. Cleanup
sub.remove();
await Rose.release();
```

## Saving & Importing Local Models

If you distribute `.tzf` model files separately or let users pick a local model file from Downloads/SD card:

```typescript
// Copy/extract a user-picked .tzf or .tzf.gz into Rose's persistent storage
await Rose.models.importFile('en', pickedFileUri);
await Rose.models.load('en');

// Or load directly from an existing local path without copying
await Rose.models.loadFromPath({
  asrPath: '/sdcard/Download/en-es-it-pt.tzf',
  vadPath: '/sdcard/Download/silero_vad.onnx', // optional if VAD is already cached
});
```

## Adding Extra TinyASR Model Sources

Rose ships with all 38 official TinyASR packs (`en`, `bn`, `hi`, `fr-de`, `ar`, `zh`, `ja`, `ko`, `en-ru-uk`, etc.), each configured with primary HuggingFace URLs and GitHub fallback mirrors.

You can also add custom/private TinyASR-compatible model packs at initialization or runtime:

```typescript
await Rose.initialize({
  // Optional remote JSON catalogue (cached locally for offline use)
  manifestUrl: 'https://cdn.example.com/rose/manifest.json',
  // Extra models merged into the catalogue
  extraModels: [
    {
      id: 'en-medical',
      name: 'English (Custom)',
      defaultLanguage: 'en',
      languages: ['en'],
      file: 'en-medical.tzf',
      url: 'https://cdn.example.com/models/en-medical.tzf.gz',
      mirrors: ['https://backup.example.com/models/en-medical.tzf.gz'],
      compression: 'gzip',
      sha256: '...',
      size: 36923569,
    },
  ],
});

// Or register dynamically at runtime (persisted across app launches)
await Rose.models.register({
  id: 'custom-fr',
  name: 'French Custom',
  defaultLanguage: 'fr',
  languages: ['fr'],
  file: 'fr-custom.tzf',
  url: 'https://cdn.example.com/models/fr-custom.tzf.gz',
  compression: 'gzip',
  sha256: '',
  size: 0,
});
```

## API Overview

| Method | Description |
| --- | --- |
| `Rose.initialize(options?)` | Initialize native runtime, custom `modelsDir`, `manifestUrl`, `extraModels`, `threads`, and `enableParagraphSegmentation` |
| `Rose.models.list()` | List all models with `installed`, `loaded`, `localPath`, and `installedSize` |
| `Rose.models.isInstalled(id)` | Check whether a model + Silero VAD are already saved on device |
| `Rose.models.getPath(id)` | Get the persistent on-device file path (`string \| null`) |
| `Rose.models.verify(id)` | Re-verify stored model SHA-256 integrity on disk |
| `Rose.models.register(entries)` | Register additional TinyASR model sources at runtime |
| `Rose.models.download(id, opts?)` | Download, verify, and save model locally (skips if already installed unless `force: true`) |
| `Rose.models.importFile(id, uri, opts?)` | Import a `.tzf` / `.tzf.gz` file from local device storage into persistent store |
| `Rose.models.load(id)` | Load a saved model into memory; returns supported language codes |
| `Rose.models.loadFromPath(opts)` | Load an arbitrary local `.tzf` file path directly |
| `Rose.models.unload()` | Unload the active model from memory |
| `Rose.models.remove(id)` | Delete a saved model from device storage |
| `Rose.start(options)` | Start microphone capture & live dictation for a single `language` |
| `Rose.stop()` | Stop capture, run second-pass finalization, and return `RoseStopResult` |
| `Rose.cancel()` | Abort active dictation and discard buffered audio |
| `Rose.transcribeFile(path, opts)` | Transcribe WAV/MP3/M4A/AAC/OGG/FLAC audio files on-device |
| `Rose.getPermissions()` / `Rose.requestPermissions()` | Check or request `RECORD_AUDIO` permission |
| `Rose.addListener(event, cb)` | Listen to `onTranscription`, `onDownloadProgress`, `onFileProgress`, `onStateChange`, `onError` |
| `Rose.release()` | Release native models, sessions, and audio resources |

## Context Biasing

Improve recognition accuracy for names, contacts, or domain vocabulary:

```typescript
await Rose.start({
  language: 'en',
  context: {
    title: 'Dr. Ananya Sharma',
    description: 'Relay Mail quarterly sync',
    score: 1.5,
  },
});
```

## Credits & License

- **Upstream Engine & Models:** Powered by [**TinyASR**](https://github.com/dkaraush/tinyasr) (`dkaraush/tinyasr`) and the [TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) models backed by Telegram (Apache-2.0).
- **Voice Activity Detection:** [Silero VAD](https://github.com/snakers4/silero-vad) (MIT).

Apache-2.0. See [LICENSE](../../LICENSE).
