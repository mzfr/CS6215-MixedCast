#!/usr/bin/env python3
import csv
import json
import os
from collections import defaultdict
from pathlib import Path

BASE = Path(os.environ.get("WORK_DIR", "/work/final"))
SUBJECTS = {
    "chakracore": {"repository": "chakra-core/ChakraCore", "revision": "c3ead3f8a6e0bb8e32e043adc091c68cba5935e9", "stars": 9256, "source_root": Path("/opt/subjects/chakracore")},
    "hermes": {"repository": "facebook/hermes", "revision": "8eff1a6ac16c336ca7cf7ad4cc947e420bfc8ef2", "stars": 11328, "source_root": Path("/opt/subjects/hermes")},
    "scummvm": {"repository": "scummvm/scummvm", "revision": "dee22f64869d2bc0045a77be75072372403faf39", "stars": 2819, "source_root": Path("/opt/subjects/scummvm")},
    "openscenegraph": {"repository": "openscenegraph/OpenSceneGraph", "revision": "2e4ae2ea94595995c1fc56860051410b0c0be605", "stars": 3614, "source_root": Path("/opt/subjects/openscenegraph")},
    "ogre": {"repository": "OGRECave/ogre", "revision": "4e06404ff4d4dafba52ac8b923fa5231de111136", "stars": 4663, "source_root": Path("/opt/subjects/ogre")},
}


def snippet(root: Path, relative: str, line: int, radius: int) -> dict:
    path = root / relative
    result = {"path": relative, "line": line, "start_line": None, "end_line": None, "text": None}
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return result
    start = max(1, line - radius)
    end = min(len(lines), line + radius)
    result.update(start_line=start, end_line=end,
                  text="\n".join(f"{n:6d}  {lines[n - 1]}" for n in range(start, end + 1)))
    return result


def tuple_count(path: Path) -> int:
    data = json.loads(path.read_text())
    sets = data.get("result-sets", data.get("resultSets", []))
    for result_set in sets:
        if result_set.get("name") == "#select":
            return int(result_set.get("tuples", result_set.get("rows", 0)))
    return 0


def export_subject(name: str, metadata: dict) -> tuple[list[dict], dict]:
    result_dir = BASE / "results" / name
    grouped = defaultdict(lambda: {"sink_expressions": set(), "target_types": set(), "sources": set()})
    with (result_dir / "mixed-sources.csv").open(newline="", encoding="utf-8") as handle:
        rows = csv.reader(handle)
        next(rows, None)
        for row in rows:
            if len(row) < 9:
                continue
            sink_expression, sink_path, sink_line = row[0], row[1], int(row[2])
            source_expression, source_path, source_line = row[3], row[4], int(row[5])
            allocated_type, target_type, compatibility = row[6], row[7], row[8]
            record = grouped[(sink_path, sink_line)]
            record["sink_expressions"].add(sink_expression)
            record["target_types"].add(target_type)
            record["sources"].add((source_path, source_line, allocated_type, compatibility, source_expression))

    candidates = []
    for index, ((sink_path, sink_line), record) in enumerate(sorted(grouped.items()), 1):
        sources = []
        for source_path, source_line, allocated_type, compatibility, source_expression in sorted(record["sources"]):
            sources.append({
                "path": source_path,
                "line": source_line,
                "allocated_type": allocated_type,
                "compatibility": compatibility,
                "expression": source_expression,
                "context": snippet(metadata["source_root"], source_path, source_line, 6),
            })
        candidates.append({
            "id": f"{name}-{index:04d}",
            "subject": name,
            "sink": {
                "path": sink_path,
                "line": sink_line,
                "expressions": sorted(record["sink_expressions"]),
                "target_types": sorted(record["target_types"]),
                "context": snippet(metadata["source_root"], sink_path, sink_line, 12),
            },
            "sources": sources,
            "compatible_source_count": sum(s["compatibility"] == "compatible" for s in sources),
            "incompatible_source_count": sum(s["compatibility"] == "incompatible" for s in sources),
            "path_evidence": {
                "bqrs": f"results/{name}/mixed-paths.bqrs",
                "note": "The BQRS preserves the complete CodeQL path graph; snippets include nearby branch and guard code.",
            },
        })

    (BASE / "candidates" / f"{name}.json").write_text(json.dumps(candidates, indent=2) + "\n")
    summary = {
        "repository": metadata["repository"],
        "revision": metadata["revision"],
        "stars": metadata["stars"],
        "database": f"db/{name}",
        "official_result_tuples": tuple_count(result_dir / "official-info.json"),
        "mixed_path_tuples": tuple_count(result_dir / "mixed-paths-info.json"),
        "mixed_source_rows": tuple_count(result_dir / "mixed-sources-info.json"),
        "mixed_physical_locations": len(candidates),
        "candidate_file": f"candidates/{name}.json",
        "result_files": {
            "official_bqrs": f"results/{name}/official.bqrs",
            "official_csv": f"results/{name}/official.csv",
            "mixed_paths_bqrs": f"results/{name}/mixed-paths.bqrs",
            "mixed_paths_csv": f"results/{name}/mixed-paths.csv",
            "mixed_sources_bqrs": f"results/{name}/mixed-sources.bqrs",
            "mixed_sources_csv": f"results/{name}/mixed-sources.csv",
        },
    }
    return candidates, summary


def main() -> None:
    import sys
    selected = sys.argv[1:] or list(SUBJECTS)
    (BASE / "candidates").mkdir(parents=True, exist_ok=True)
    all_candidates, summaries = [], {}
    for name, metadata in SUBJECTS.items():
        if name not in selected:
            continue
        candidates, summary = export_subject(name, metadata)
        all_candidates.extend(candidates)
        summaries[name] = summary

    with (BASE / "candidates" / "all.jsonl").open("w", encoding="utf-8") as handle:
        for candidate in all_candidates:
            handle.write(json.dumps(candidate, separators=(",", ":")) + "\n")

    manifest = {
        "docker_image": "cs6215-type-confusion:codeql-2.27.1",
        "docker_image_id": "sha256:c6bb108ebbf7d3cad6ae47c5b097d1d6b9df4d9177bc9791ce49a3c0c567a063",
        "codeql_cli": "2.27.1",
        "cpp_queries": "1.9.0",
        "cpp_all": "12.1.1",
        "official_query": "codeql/cpp-queries/Security/CWE/CWE-843/TypeConfusion.ql",
        "expanded_query": "query-pack/MixedTypeConfusion.ql",
        "source_export_query": "query-pack/MixedTypeConfusionSources.ql",
        "total_mixed_physical_locations": len(all_candidates),
        "subjects": summaries,
    }
    (BASE / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

    with (BASE / "summary.tsv").open("w", encoding="utf-8") as handle:
        handle.write("subject\tstars\tofficial_tuples\tmixed_path_tuples\tmixed_source_rows\tmixed_locations\n")
        for name, summary in summaries.items():
            handle.write(f"{name}\t{summary['stars']}\t{summary['official_result_tuples']}\t{summary['mixed_path_tuples']}\t{summary['mixed_source_rows']}\t{summary['mixed_physical_locations']}\n")


if __name__ == "__main__":
    main()
