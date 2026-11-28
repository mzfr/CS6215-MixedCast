#!/usr/bin/env python3
import csv
import json
import os
from pathlib import Path

base = Path(os.environ.get("WORK_DIR", "/work/final"))
manifest = json.loads((base / "manifest.json").read_text())
seen = set()
total = 0
missing_sink_context = 0
missing_source_context = 0

for subject, summary in manifest["subjects"].items():
    candidates = json.loads((base / summary["candidate_file"]).read_text())
    assert len(candidates) == summary["mixed_physical_locations"], subject
    for candidate in candidates:
        assert candidate["id"] not in seen, candidate["id"]
        seen.add(candidate["id"])
        assert candidate["compatible_source_count"] > 0, candidate["id"]
        assert candidate["incompatible_source_count"] > 0, candidate["id"]
        assert (base / candidate["path_evidence"]["bqrs"]).is_file(), candidate["id"]
        if candidate["sink"]["context"]["text"] is None:
            missing_sink_context += 1
        missing_source_context += sum(s["context"]["text"] is None for s in candidate["sources"])
    result_dir = base / "results" / subject
    for filename, key in (
        ("official.csv", "official_result_tuples"),
        ("mixed-paths.csv", "mixed_path_tuples"),
        ("mixed-sources.csv", "mixed_source_rows"),
    ):
        with (result_dir / filename).open(newline="", encoding="utf-8") as handle:
            assert sum(1 for _ in csv.reader(handle)) - 1 == summary[key], (subject, filename)
    for filename in (
        "official.bqrs",
        "official-info.json",
        "official.csv",
        "mixed-paths.bqrs",
        "mixed-paths-info.json",
        "mixed-paths.csv",
        "mixed-sources.bqrs",
        "mixed-sources-info.json",
        "mixed-sources.csv",
    ):
        path = result_dir / filename
        assert path.is_file() and path.stat().st_size > 0, path
    total += len(candidates)

assert total == manifest["total_mixed_physical_locations"]
assert sum(1 for _ in (base / "candidates" / "all.jsonl").open()) == total
print(f"validated_candidates={total}")
print(f"missing_sink_context={missing_sink_context}")
print(f"missing_source_context={missing_source_context}")
