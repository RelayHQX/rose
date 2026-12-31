# Rose Model Catalogue

Model packs are intentionally **not** committed to Git or bundled in the `@rhq/rose` npm tarball. Instead, Rose manages model assets separately via `models/manifest.json` and `Rose.models.*` APIs (or `scripts/download-model.sh` for local development/testing).

## Supported Models

| ID | Languages | File | Compressed | Uncompressed |
| --- | --- | --- | --- | --- |
| `en` | `en`, `es`, `it`, `pt` | `en-es-it-pt.tzf` | 30.7 MiB | 35.2 MiB |
| `bn` | `bn` | `bn.tzf` | 34.2 MiB | 38.3 MiB |
| `hi` | `hi`, `mr`, `ur` | `hi-mr-ur.tzf` | 30.4 MiB | 40.9 MiB |

Supporting assets:
- `silero_vad.onnx` (required for VAD, ~2.1 MiB uncompressed, MIT)
- `tinypar.tpar` (optional paragraph segmentation, ~790 KiB uncompressed, Apache-2.0)
- `tinylid.bin` (optional language identification, ~4.2 MiB uncompressed, Apache-2.0)

## Local CLI Helpers

```bash
# Download English model + required Silero VAD
./scripts/download-model.sh en

# Verify downloaded files against models/manifest.json
./scripts/verify-model.sh en
```
