# `@rhq/rose` API Reference

## Initialization

### `Rose.initialize(options?: RoseInitializeOptions): Promise<void>`

Initializes the native runtime, model store directory, and catalogue.

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `manifest` | `RoseManifest` | `DEFAULT_MANIFEST` | Custom model catalogue overriding the built-in 38-pack TinyASR catalogue |
| `manifestUrl` | `string` | `undefined` | Remote JSON catalogue URL fetched on init and cached as `manifest.cache.json` for offline fallback |
| `extraModels` | `RoseManifestModelEntry[]` | `undefined` | Extra TinyASR model packs merged into the active catalogue |
| `modelsDir` | `string` | `<filesDir>/rose-models` | Persistent directory on device for storing models |
| `threads` | `number` | `0` | Worker threads (`0` auto-pins big cores on Android) |
| `enableParagraphSegmentation` | `boolean` | `false` | Enables TinyPAR (`tinypar.tpar`) line/paragraph breaks when available |

---

## Model Management (`Rose.models`)

### Persistent Download & Caching

Models downloaded via `Rose.models.download(id)` or imported via `Rose.models.importFile(...)` are stored permanently in `modelsDir` alongside a `<file>.meta.json` verification receipt. Calling `download(id)` again returns immediately without network traffic unless `{ force: true }` is passed.

### Methods

- `Rose.models.list(): Promise<RoseModelInfo[]>`
- `Rose.models.isInstalled(modelId: string): Promise<boolean>`
- `Rose.models.getPath(modelId: string): Promise<string | null>`
- `Rose.models.verify(modelId: string): Promise<boolean>`
- `Rose.models.register(models: RoseManifestModelEntry | RoseManifestModelEntry[]): Promise<RoseModelInfo[]>`
- `Rose.models.download(modelId: string, options?: RoseDownloadOptions): Promise<RoseModelInfo>`
- `Rose.models.importFile(modelId: string, sourceUriOrPath: string, options?: RoseImportModelOptions): Promise<RoseModelInfo>`
- `Rose.models.load(modelId: string): Promise<string[]>`
- `Rose.models.loadFromPath(options: RoseLoadFromPathOptions): Promise<string[]>`
- `Rose.models.unload(): Promise<void>`
- `Rose.models.remove(modelId: string): Promise<void>`

---

## Live Dictation & File Transcription

- `Rose.start(options: RoseStartOptions): Promise<void>` — requires a single ISO language code (e.g. `'en'`, `'bn'`, `'hi'`, `'fr'`). Passing comma-separated codes throws `RoseError('INVALID_ARGUMENT')`.
- `Rose.stop(): Promise<RoseStopResult>` — stops `AudioRecord`, drains pending audio chunks, executes `tinyasr_session_finish`, and returns `{ text, committedText, words, language, durationMs }`.
- `Rose.cancel(): Promise<void>` — aborts recording and discards the session.
- `Rose.transcribeFile(filePath: string, options: RoseTranscribeFileOptions): Promise<RoseTranscribeFileResult>` — decodes WAV (PCM-8/16/Float32) directly or MP3/M4A/AAC/OGG/FLAC via Android `MediaExtractor` + `MediaCodec`, resamples to 16 kHz mono, and streams through TinyASR's bounded-memory file API.

---

## Events

Subscribe via `Rose.addListener(eventName, listener)`:

- `onTranscription`: `{ text, committedText, partialText, isFinal, phase, words?, openWords?, eouProbability?, timestamp?, language? }`
- `onDownloadProgress`: `{ modelId, bytesWritten, totalBytes, progress, stage }` (`'downloading' | 'verifying' | 'extracting' | 'complete'`)
- `onFileProgress`: `{ progress, positionSeconds }`
- `onStateChange`: `{ state, language? }` (`'uninitialized' | 'initializing' | 'ready' | 'recording' | 'stopping' | 'transcribing_file'`)
- `onError`: `{ code, message }`

---

## Error Codes (`RoseError.code`)

`NOT_INITIALIZED`, `ALREADY_INITIALIZED`, `MODEL_NOT_FOUND`, `MODEL_NOT_DOWNLOADED`, `MODEL_NOT_LOADED`, `MODEL_LOAD_FAILED`, `DOWNLOAD_FAILED`, `CHECKSUM_MISMATCH`, `PERMISSION_DENIED`, `RECORDING_IN_PROGRESS`, `NOT_RECORDING`, `INVALID_ARGUMENT`, `AUDIO_ERROR`, `NATIVE_ERROR`, `UNSUPPORTED_PLATFORM`.
