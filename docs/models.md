# Model Management & Extra TinyASR Sources

Model packs are intentionally **not** stored in Git or bundled in the `@rhq/rose` npm tarball.

## Built-in TinyASR Catalogue (`models/manifest.json`)

Rose ships with all **38 TinyASR model packs** (covering 75+ languages and script variants) plus **3 supporting assets**:
- `silero_vad.onnx` (required Silero VAD, MIT)
- `tinypar.tpar` (optional TinyPAR paragraph segmentation, Apache-2.0)
- `tinylid.bin` (optional TinyLID spoken language identification, Apache-2.0)

Every built-in entry includes:
1. Primary download URL on HuggingFace (`https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/...`)
2. Fallback mirror URL on GitHub (`https://github.com/dkaraush/tinyasr/raw/main/models/...`)
3. Verified `compressedSha256` & `compressedSize` (plus uncompressed `sha256` & `size` where verified).

## Persistent On-Device Storage (Download Once)

1. `Rose.models.download('en')` downloads `.tzf.gz`, verifies `compressedSha256`, extracts `.tzf` into persistent storage (`<filesDir>/rose-models` or custom `modelsDir`), verifies uncompressed SHA-256 (when present), and writes a `<file>.meta.json` receipt.
2. Subsequent calls to `Rose.models.isInstalled('en')`, `Rose.models.download('en')`, and `Rose.models.load('en')` read directly from device storage without hitting the network (unless `force: true` is passed to `download`).
3. Users can also import locally saved `.tzf` / `.tzf.gz` files via `Rose.models.importFile(id, uri)` or load directly via `Rose.models.loadFromPath({ asrPath, vadPath })`.

## Adding Custom / Extra Model Sources

- Pass `extraModels` or `manifestUrl` to `Rose.initialize(...)`
- Or call `Rose.models.register(modelEntry)` at runtime (persisted in `custom-models.json` on device)
