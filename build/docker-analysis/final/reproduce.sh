#!/bin/bash
# End-to-end CodeQL pipeline for one or more subjects, run inside the root Docker image:
# create the database, run and decode all queries, export candidate packets,
# count official locations and validate the result.
#   reproduce.sh ogre            # one subject
#   reproduce.sh                 # all five subjects
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export WORK_DIR="${WORK_DIR:-/work/final}"
subjects=("$@")
if ((${#subjects[@]} == 0)); then
  subjects=(chakracore hermes scummvm openscenegraph ogre)
fi
for n in "${subjects[@]}"; do
  "$here/create-database.sh" "$n"
  "$here/run-subject-queries.sh" "$n"
done
python3 "$here/export_candidates.py" "${subjects[@]}"
python3 "$here/official_locations.py" "${subjects[@]}"
python3 "$here/validate_dataset.py"
