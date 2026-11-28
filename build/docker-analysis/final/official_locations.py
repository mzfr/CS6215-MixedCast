#!/usr/bin/env python3
"""Count the cast locations that the official CodeQL query reports.

Reads results/<subject>/official-entities.json written by run-subject-queries.sh.
A location is the source file and line of the cast. Locations outside the
subject's source tree (system headers such as /usr/include) are excluded and
listed separately. Writes official-locations.json in WORK_DIR.
"""
import json
import os
import sys
from pathlib import Path

BASE = Path(os.environ.get("WORK_DIR", "/work/final"))
SUBJECTS = ["chakracore", "hermes", "scummvm", "openscenegraph", "ogre"]


def source_roots(name: str) -> list[str]:
    """Source-tree prefixes of a subject's database.

    The database records its own prefix in codeql-database.yml. The published
    results were built from checkouts under /work/replacement2/sources (OGRE,
    ScummVM) and /work/parallel/sources (OpenSceneGraph), and the Docker image
    places them under /opt/subjects.
    """
    roots = []
    yml = BASE / "db" / name / "codeql-database.yml"
    if yml.is_file():
        for line in yml.read_text().splitlines():
            if line.startswith("sourceLocationPrefix:"):
                roots.append(line.split(":", 1)[1].strip().strip('"').rstrip("/") + "/")
    roots += [f"/opt/subjects/{name}/", f"/work/replacement2/sources/{name}/", f"/work/parallel/sources/{name}/"]
    return roots


def main() -> None:
    subjects = sys.argv[1:] or [s for s in SUBJECTS if (BASE / "results" / s / "official-entities.json").is_file()]
    report = {"subjects": {}}
    for name in subjects:
        roots = source_roots(name)
        data = json.loads((BASE / "results" / name / "official-entities.json").read_text())
        project, excluded = set(), set()
        for row in data["tuples"]:
            url = row[2]["url"]
            path = url["uri"].removeprefix("file://")
            root = next((r for r in roots if path.startswith(r)), None)
            if root is None:
                excluded.add((path, url["startLine"]))
            else:
                project.add((path[len(root):], url["startLine"]))
        report["subjects"][name] = {
            "official_result_tuples": len(data["tuples"]),
            "official_physical_locations": len(project),
            "locations": [{"path": path, "line": line} for path, line in sorted(project)],
            "excluded_outside_source_tree": [{"path": path, "line": line} for path, line in sorted(excluded)],
        }
    report["total_official_locations"] = sum(s["official_physical_locations"] for s in report["subjects"].values())
    (BASE / "official-locations.json").write_text(json.dumps(report, indent=2) + "\n")
    for name, s in report["subjects"].items():
        print(f"{name}: {s['official_physical_locations']} project locations, {len(s['excluded_outside_source_tree'])} excluded")
    print(f"total_official_locations={report['total_official_locations']}")


if __name__ == "__main__":
    main()
