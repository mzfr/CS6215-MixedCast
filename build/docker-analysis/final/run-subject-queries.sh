#!/bin/bash
# Run the official CodeQL query and both MixedCast queries on one subject database
# and decode every result file that the exporter and validator read.
set -euo pipefail
n="$1"
work_dir="${WORK_DIR:-/work/final}"
threads="${THREADS:-16}"
db="$work_dir/db/$n"
out="$work_dir/results/$n"
mkdir -p "$out"
run() {
  local name="$1" query="$2"
  codeql query run --database="$db" --output="$out/$name.bqrs" --threads="$threads" "$query"
  codeql bqrs info --format=json "$out/$name.bqrs" > "$out/$name-info.json"
  codeql bqrs decode "$out/$name.bqrs" --result-set=#select --format=csv --output="$out/$name.csv"
}
run official /opt/codeql-packs/codeql/cpp-queries/1.9.0/Security/CWE/CWE-843/TypeConfusion.ql
run mixed-paths /opt/type-confusion-query/MixedTypeConfusion.ql
run mixed-sources /opt/type-confusion-query/MixedTypeConfusionSources.ql
# Official results with source locations, used to count reported cast locations.
codeql bqrs decode "$out/official.bqrs" --result-set=#select --format=json --entities=url,string \
  --output="$out/official-entities.json"
