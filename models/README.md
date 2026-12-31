# Rose Model Catalogue

Model packs are intentionally **not** committed to Git or bundled in the `@rhq/rose` npm tarball. Instead, [manifest.json](manifest.json) catalogs all 38 TinyASR language packs + Silero VAD + TinyPAR + TinyLID with dual HuggingFace & GitHub mirrors and SHA-256 verification.

## CLI Helpers

```bash
# Download English model + required Silero VAD (cached locally; skips if already verified)
./scripts/download-model.sh en

# Download another TinyASR pack (e.g. Bengali, Hindi, French/German, Arabic, Japanese)
./scripts/download-model.sh bn
./scripts/download-model.sh hi
./scripts/download-model.sh fr-de

# Verify downloaded files against models/manifest.json
./scripts/verify-model.sh en
```
