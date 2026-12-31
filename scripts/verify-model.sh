#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST="$ROOT_DIR/models/manifest.json"
MODELS_DIR="${ROSE_MODELS_DIR:-$ROOT_DIR/models}"
TARGET_ID="${1:-en}"

python3 - "$MANIFEST" "$MODELS_DIR" "$TARGET_ID" <<'PY'
import hashlib
import json
import os
import sys

manifest_path, models_dir, target_id = sys.argv[1:4]
with open(manifest_path, "r", encoding="utf-8") as f:
    manifest = json.load(f)

items = []
vad = manifest.get("supporting", {}).get("vad")
if vad:
    items.append(vad)

if target_id == "all":
    items.extend(manifest.get("models", []))
else:
    found = None
    for m in manifest.get("models", []):
        if m["id"].lower() == target_id.lower():
            found = m
            break
    if not found:
        for m in manifest.get("models", []):
            if any(l.lower() == target_id.lower() for l in m.get("languages", [])):
                found = m
                break
    if not found:
        sys.stderr.write(f"Unknown model id: {target_id}\n")
        sys.exit(1)
    items.append(found)

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1024 * 1024):
            h.update(chunk)
    return h.hexdigest()

failed = False
for item in items:
    path = os.path.join(models_dir, item["file"])
    if not os.path.exists(path):
        print(f"[missing] {path}")
        failed = True
        continue
    size = os.path.getsize(path)
    sha = sha256_file(path)
    expected_size = item.get("size") or 0
    expected_sha = item.get("sha256") or ""
    if (expected_size > 0 and size != expected_size) or (expected_sha and sha != expected_sha):
        print(f"[mismatch] {item['file']}: size {size} (expected {expected_size}), sha256 {sha} (expected {expected_sha})")
        failed = True
    else:
        print(f"[ok] {item['file']} ({size} bytes, sha256={sha[:12]}...)")

if failed:
    sys.exit(1)
PY
