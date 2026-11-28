#!/usr/bin/env python3
"""Summarize the published MixedCast result packets using only the standard library."""

from __future__ import annotations

import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ACCEPTED = ROOT / "results" / "agent" / "accepted"
OUTCOMES = ROOT / "results" / "agent" / "candidate-outcomes.tsv"
METRICS = ROOT / "results" / "agent" / "campaign-metrics.json"
OFFICIAL = ROOT / "build" / "docker-analysis" / "final" / "official-locations.json"


def load_results() -> list[dict]:
    return [json.loads(path.read_text()) for path in sorted(ACCEPTED.glob("*.json"))]


def summarize() -> dict:
    results = load_results()
    labels = Counter(result["candidate_label"] for result in results)
    route_states = Counter(
        route["state"] for result in results for route in result["routes"]
    )
    subjects: dict[str, Counter] = defaultdict(Counter)
    for result in results:
        subject = result["candidate_id"].rsplit("-", 1)[0]
        subjects[subject][result["candidate_label"]] += 1

    with OUTCOMES.open(newline="") as handle:
        outcomes = list(csv.DictReader(handle, delimiter="\t"))
    exits = Counter(row["outcome"] for row in outcomes)
    metrics = json.loads(METRICS.read_text())
    official_data = json.loads(OFFICIAL.read_text())
    official_by_subject = {
        subj: len(info["locations"])
        for subj, info in sorted(official_data["subjects"].items())
    }

    return {
        "official_locations_total": sum(official_by_subject.values()),
        "official_locations_by_subject": official_by_subject,
        "attempted_candidates": len(outcomes),
        "accepted_candidates": len(results),
        "outcomes": dict(sorted(exits.items())),
        "candidate_labels": dict(sorted(labels.items())),
        "route_states": dict(sorted(route_states.items())),
        "subjects": {key: dict(sorted(value.items())) for key, value in sorted(subjects.items())},
        "campaign_metrics": metrics,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="fail unless frozen headline counts match")
    args = parser.parse_args()
    summary = summarize()
    print(json.dumps(summary, indent=2, sort_keys=True))
    if args.check:
        expected = {
            "official_locations_total": 106,
            "official_locations_by_subject": {
                "chakracore": 19,
                "hermes": 5,
                "ogre": 15,
                "openscenegraph": 27,
                "scummvm": 40,
            },
            "attempted_candidates": 497,
            "accepted_candidates": 446,
            "candidate_labels": {
                "blocked": 440,
                "confirmed_bug": 3,
                "feasible_unconfirmed": 2,
                "inconclusive": 1,
            },
            "route_states": {
                "blocked": 5826,
                "confirmed_feasible": 3,
                "feasible": 47,
                "unresolved": 74,
            },
        }
        for key, value in expected.items():
            if summary[key] != value:
                raise SystemExit(f"mismatch for {key}: {summary[key]!r} != {value!r}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
