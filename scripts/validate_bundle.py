#!/usr/bin/env python3
"""Validate that the compact public bundle is complete and contains no obvious secrets or large files."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MAX_FILE_BYTES = 10 * 1024 * 1024
FORBIDDEN_PARTS = {"node_modules", ".pi", "sessions", "upstream", "sources", "db"}
SECRET_MARKERS = (b"cl" + b"sk_", b"ol" + b"p_", b"SOCLAAS_API_KEY" + b"=")


def main() -> int:
    errors: list[str] = []
    files = [path for path in ROOT.rglob("*") if path.is_file() and ".git" not in path.parts]
    for path in files:
        rel = path.relative_to(ROOT)
        if any(part in FORBIDDEN_PARTS for part in rel.parts):
            errors.append(f"forbidden path: {rel}")
        if path.stat().st_size > MAX_FILE_BYTES:
            errors.append(f"file exceeds 10 MiB: {rel} ({path.stat().st_size} bytes)")
        data = path.read_bytes()
        for marker in SECRET_MARKERS:
            if marker in data:
                errors.append(f"possible secret marker {marker!r}: {rel}")

    manifest = json.loads((ROOT / "build/docker-analysis/final/manifest.json").read_text())
    if manifest["total_mixed_physical_locations"] != 497:
        errors.append("dataset manifest does not contain 497 candidates")
    accepted = list((ROOT / "results/agent/accepted").glob("*.json"))
    if len(accepted) != 446:
        errors.append(f"expected 446 accepted result packets, found {len(accepted)}")

    if errors:
        print("bundle validation failed:")
        for error in errors:
            print(f"- {error}")
        return 1

    digest = hashlib.sha256()
    for path in sorted(files):
        digest.update(str(path.relative_to(ROOT)).encode())
        digest.update(b"\0")
        digest.update(path.read_bytes())
    print(f"bundle_validation=passed files={len(files)} content_digest={digest.hexdigest()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
