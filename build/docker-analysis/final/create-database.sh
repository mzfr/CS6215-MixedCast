#!/bin/bash
# Create the CodeQL database of one subject by tracing its original build command.
set -euo pipefail
n="$1"
here="$(cd "$(dirname "$0")" && pwd)"
work_dir="${WORK_DIR:-/work/final}"
mkdir -p "$work_dir/db" "$work_dir/build" "$work_dir/logs"
codeql database create "$work_dir/db/$n" --language=cpp --overwrite \
  --source-root="/opt/subjects/$n" --command="$here/subjects/build-$n.sh" \
  2>&1 | tee "$work_dir/logs/$n-database-create.log"
