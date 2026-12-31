# Model Management

Model packs are intentionally **not** stored in Git or bundled in the `@rhq/rose` npm tarball.

## Catalogue (`models/manifest.json`)

- **English (`en`)**: `en-es-it-pt.tzf` (covers `en`, `es`, `it`, `pt`) — 30.7 MiB compressed / 35.2 MiB uncompressed
- **Bengali (`bn`)**: `bn.tzf` — 34.2 MiB compressed / 38.3 MiB uncompressed
- **Hindi (`hi`)**: `hi-mr-ur.tzf` (covers `hi`, `mr`, `ur`) — 30.4 MiB compressed / 40.9 MiB uncompressed
- **Silero VAD** (required supporting asset): `silero_vad.onnx` — 1.85 MiB compressed / 2.1 MiB uncompressed
- **TinyPAR** (optional paragraph segmentation): `tinypar.tpar` — 698 KiB compressed / 790 KiB uncompressed
- **TinyLID** (optional language ID): `tinylid.bin` — 3.7 MiB compressed / 4.2 MiB uncompressed

## Verification Flow

1. `RoseModelManager` (and `scripts/download-model.sh`) fetches the gzipped artifact from the manifest URL.
2. When `compressedSha256` is present, the downloaded `.gz` payload is verified before extraction.
3. The archive is streamed through `GZIPInputStream` into a temporary file.
4. Uncompressed SHA-256 and byte length are verified against `sha256` and `size` before atomically moving the file into place.
