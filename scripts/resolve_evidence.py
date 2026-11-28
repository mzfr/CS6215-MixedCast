#!/usr/bin/env python3
"""Map the evidence paths cited in the accepted ledgers to public locations.

The ledgers in results/agent/accepted/ are kept exactly as the campaign wrote
them, so their evidence paths still point into the private campaign layout
(for example build/docker-analysis/replacement2/sources/ogre/... or a
candidate workspace). This script maps every distinct cited path to one of:

  subject     a file in a subject checkout at its pinned revision,
              given as <subject>:<path relative to the checkout root>
  published   a file that is part of this artifact
  unpublished a scratch file in a candidate workspace or a large result
              table that the compact bundle omits

Usage:
  python3 scripts/resolve_evidence.py                 write results/agent/evidence-map.json
  python3 scripts/resolve_evidence.py --check         verify the stored map
  SUBJECTS_ROOT=/path python3 scripts/resolve_evidence.py --check
      additionally verify that every subject file exists in the checkouts
      under $SUBJECTS_ROOT/<subject>
  python3 scripts/resolve_evidence.py --file-lists DIR
      mark subject files as verified against DIR/<subject>.txt, each a list of
      the files tracked at the pinned revision
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ACCEPTED = ROOT / "results" / "agent" / "accepted"
MAP = ROOT / "results" / "agent" / "evidence-map.json"
SUBJECTS = ("chakracore", "hermes", "ogre", "openscenegraph", "scummvm")

# Runtime artifacts of the confirmed bugs, rerun independently and published.
CONFIRMED = {
    "agent/runs/final-corrected-497-glm/workspaces/ogre-0008/artifacts/ubsan-run.txt": "results/confirmed/ogre-0008/ogre-0008.stderr.txt",
    "agent/runs/final-corrected-497-glm/workspaces/ogre-0009/run-ubsan.stderr": "results/confirmed/ogre-0009/ogre-0009.stderr.txt",
    "agent/runs/final-corrected-497-glm/workspaces/ogre-0010/artifacts/ubsan-run.txt": "results/confirmed/ogre-0010/ogre-0010.stderr.txt",
}

PREFIXES = [
    (re.compile(r"(?:^|/)opt/subjects/(?P<s>[a-z]+)/(?P<p>.+)$"), None),
    (re.compile(r"(?:replacement2|parallel)/sources/(?P<s>[a-z]+)/(?P<p>.+)$"), None),
    (re.compile(r"^sources/ChakraCore-codeql-2024/(?P<p>.+)$"), "chakracore"),
    (re.compile(r"^work/chakra-\d+/(?P<p>.+)$"), "chakracore"),
    (re.compile(r"^agent/runs/[^/]+/workspaces/[^/]+/scummvm-src/(?P<p>.+)$"), "scummvm"),
    (re.compile(r"^evaluation/confirmation/openscenegraph-\d+/src/(?P<p>.+)$"), "openscenegraph"),
]


def normalize(path: str) -> str:
    if path.startswith("$PROJECT_ROOT/"):
        path = path[len("$PROJECT_ROOT/"):]
    return path.strip().rstrip("/")


WORKSPACE = re.compile(r"^agent/runs/[^/]+/workspaces/[^/]+/(?P<rest>.+)$")


def in_checkout(known: dict, s: str, rel: str):
    files = known.get(s)
    if files is None:
        return None
    if rel in files:
        return "file"
    prefix = rel.rstrip("/") + "/"
    if any(f.startswith(prefix) for f in files):
        return "directory"
    return False


def resolve(path: str, subject: str, known: dict) -> dict:
    p = normalize(path)
    if " " in p or "*" in p:
        # A shell command or free text recorded in the path field.
        return {"status": "unpublished", "target": None}
    if p in CONFIRMED:
        return {"status": "published", "target": CONFIRMED[p]}
    for pattern, fixed in PREFIXES:
        m = pattern.search(p)
        if m:
            s = fixed or m.group("s")
            if s in SUBJECTS:
                return {"status": "subject", "target": f"{s}:{m.group('p')}"}
    if (ROOT / p).is_file():
        return {"status": "published", "target": p}
    m = WORKSPACE.match(p)
    if m and subject in known:
        # A copy of subject source inside a candidate workspace: drop leading
        # directories until the remainder is a file of the pinned checkout.
        parts = m.group("rest").split("/")
        for i in range(1, len(parts)):
            rel = "/".join(parts[i:])
            if rel in known[subject]:
                return {"status": "subject", "target": f"{subject}:{rel}", "via": "workspace copy"}
    if p.startswith(("agent/", "build/", "results/", "/tmp/", "tmp/", "work/")) or " " in p or "*" in p:
        return {"status": "unpublished", "target": None}
    # A relative path inside the candidate's own subject checkout.
    if m or in_checkout(known, subject, p) is False:
        return {"status": "unpublished", "target": None}
    return {"status": "subject", "target": f"{subject}:{p}"}


def build_map(file_lists: Path | None) -> dict:
    known = {}
    if file_lists:
        for s in SUBJECTS:
            f = file_lists / f"{s}.txt"
            if f.is_file():
                known[s] = set(f.read_text().splitlines())
    entries = {}
    citations = 0
    for ledger in sorted(ACCEPTED.glob("*.json")):
        data = json.loads(ledger.read_text())
        subject = data["candidate_id"].rsplit("-", 1)[0]
        for route in data["routes"]:
            for ev in route.get("evidence", []):
                for field in ("path", "artifact"):
                    raw = ev.get(field)
                    if not raw:
                        continue
                    citations += 1
                    key = f"{subject}\t{raw}"
                    if key in entries:
                        continue
                    entry = {"subject_of_candidate": subject, "cited": raw, **resolve(raw, subject, known)}
                    if entry["status"] == "subject" and entry["target"].split(":", 1)[0] in known:
                        s, rel = entry["target"].split(":", 1)
                        entry["in_pinned_checkout"] = in_checkout(known, s, rel)
                    entries[key] = entry
    ordered = [entries[k] for k in sorted(entries)]
    counts = {}
    for e in ordered:
        counts[e["status"]] = counts.get(e["status"], 0) + 1
    return {
        "description": "Distinct evidence paths cited by the accepted ledgers, mapped to public locations. "
                       "subject targets are <subject>:<path> in the checkout at the pinned revision.",
        "citations": citations,
        "distinct_paths": len(ordered),
        "by_status": counts,
        "entries": ordered,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--file-lists", type=Path)
    args = ap.parse_args()
    if not args.check:
        result = build_map(args.file_lists)
        MAP.write_text(json.dumps(result, indent=1) + "\n")
        print(f"evidence_map citations={result['citations']} distinct={result['distinct_paths']} {result['by_status']}")
        return 0
    stored = json.loads(MAP.read_text())
    fresh = build_map(args.file_lists)
    cited = {(e["subject_of_candidate"], e["cited"]) for e in fresh["entries"]}
    mapped = {(e["subject_of_candidate"], e["cited"]) for e in stored["entries"]}
    ok = cited == mapped and stored["citations"] == fresh["citations"]
    if not ok:
        print(f"map covers {len(mapped & cited)} of {len(cited)} cited paths")
    for e in stored["entries"]:
        if e["status"] == "published" and not (ROOT / e["target"]).is_file():
            print(f"missing published file {e['target']}")
            ok = False
    root = os.environ.get("SUBJECTS_ROOT")
    if root:
        missing = [e["target"] for e in stored["entries"] if e["status"] == "subject"
                   and e.get("in_pinned_checkout", "file") == "file"
                   and not (Path(root) / e["target"].replace(":", "/", 1)).is_file()]
        for t in missing:
            print(f"missing subject file {t}")
        ok = ok and not missing
    print("evidence_map_check=" + ("passed" if ok else "failed"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
