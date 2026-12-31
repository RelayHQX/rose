#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST="$ROOT_DIR/models/manifest.json"
MODELS_DIR="${ROSE_MODELS_DIR:-$ROOT_DIR/models}"
TARGET_ID="${1:-en}"

mkdir -p "$MODELS_DIR"

python3 - "$MANIFEST" "$MODELS_DIR" "$TARGET_ID" <<'PY'
import gzip
import hashlib
import json
import os
import sys
import urllib.request

manifest_path, models_dir, target_id = sys.argv[1:4]
with open(manifest_path, "r", encoding="utf-8") as f:
    manifest = json.load(f)

items = []
vad = manifest.get("supporting", {}).get("vad")
if vad:
    items.append(vad)

if target_id == "all":
    items.extend(manifest.get("models", []))
    for k in ("par", "lid"):
        if k in manifest.get("supporting", {}):
            items.append(manifest["supporting"][k])
elif target_id in manifest.get("supporting", {}):
    items.append(manifest["supporting"][target_id])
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
        sys.stderr.write(f"Unknown model id or language: {target_id}\n")
        sys.exit(1)
    items.append(found)

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1024 * 1024):
            h.update(chunk)
    return h.hexdigest()

def download_with_mirrors(urls, dst):
    last_err = None
    for u in urls:
        try:
            print(f"[download] {u}")
            urllib.request.urlretrieve(u, dst)
            return
        except Exception as e:
            last_err = e
            if os.path.exists(dst):
                os.remove(dst)
    raise last_err

for item in items:
    out_path = os.path.join(models_dir, item["file"])
    expected_sha = item.get("sha256") or ""
    expected_size = item.get("size") or 0

    if os.path.exists(out_path) and os.path.getsize(out_path) > 0:
        if expected_sha and expected_size > 0:
            if os.path.getsize(out_path) == expected_size and sha256_file(out_path) == expected_sha:
                print(f"[ok] {item['file']} already present and verified")
                continue
        elif not expected_sha:
            print(f"[ok] {item['file']} already saved locally ({os.path.getsize(out_path)} bytes)")
            continue

    tmp_gz = out_path + ".gz.tmp"
    tmp_out = out_path + ".tmp"
    urls = [item["url"]] + item.get("mirrors", [])
    download_with_mirrors(urls, tmp_gz)

    if item.get("compressedSha256"):
        got = sha256_file(tmp_gz)
        if got != item["compressedSha256"]:
            os.remove(tmp_gz)
            raise RuntimeError(f"Compressed checksum mismatch for {item['file']}: expected {item['compressedSha256']}, got {got}")

    if item.get("compression") == "gzip":
        with gzip.open(tmp_gz, "rb") as gz_in, open(tmp_out, "wb") as f_out:
            while chunk := gz_in.read(1024 * 1024):
                f_out.write(chunk)
        os.remove(tmp_gz)
    else:
        os.replace(tmp_gz, tmp_out)

    got_sha = sha256_file(tmp_out)
    got_size = os.path.getsize(tmp_out)
    if expected_sha and got_sha != expected_sha:
        os.remove(tmp_out)
        raise RuntimeError(f"Uncompressed checksum mismatch for {item['file']}: got {got_sha}")
    if expected_size > 0 and got_size != expected_size:
        os.remove(tmp_out)
        raise RuntimeError(f"Uncompressed size mismatch for {item['file']}: got {got_size}")

    os.replace(tmp_out, out_path)
    print(f"[verified] {item['file']} ({got_size} bytes, sha256={got_sha[:12]}...)")
PY
