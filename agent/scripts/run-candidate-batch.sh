#!/usr/bin/env bash
set -uo pipefail

if (($# == 0)); then
  printf 'usage: %s CANDIDATE_ID...\n' "$0" >&2
  exit 2
fi

project_root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$project_root"

run_id=${BATCH_RUN_ID:-"batch-$(date -u +%Y%m%dT%H%M%SZ)"}
run_dir="agent/runs/$run_id"
summary="$run_dir/summary.tsv"
mkdir -p "$run_dir" "$project_root/agent/sessions"
printf 'candidate\tstarted_utc\tfinished_utc\texit_status\tlog\n' > "$summary"

npm --prefix agent run build || exit $?

failures=0
for candidate in "$@"; do
  started=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  log="$run_dir/$candidate.log"
  workspace="$project_root/$run_dir/workspaces/$candidate"
  mkdir -p "$workspace/tmp" "$workspace/home"
  printf '\n===== %s started %s =====\n' "$candidate" "$started" | tee "$log"
  bwrap \
    --ro-bind / / \
    --dev /dev \
    --proc /proc \
    --bind "$project_root/agent/sessions" "$project_root/agent/sessions" \
    --bind "$workspace" "$workspace" \
    --bind "$workspace/tmp" /tmp \
    --setenv HOME "$workspace/home" \
    --setenv TMPDIR /tmp \
    --setenv TYPE_CONFUSION_WORKSPACE "$workspace" \
    --chdir "$project_root" \
    node agent/dist/cli.js \
      --candidate "$candidate" \
      --provider "${AGENT_PROVIDER:-soclaas}" \
      --model "${AGENT_MODEL:-${SOCLAAS_MODEL:-glm-5.3-flash}}" \
      --thinking off 2>&1 | tee -a "$log"
  status=${PIPESTATUS[0]}
  if ((status == 0)) && [[ ! -s "$workspace/result.json" ]]; then
    printf 'completion validation failed: missing %s\n' "$workspace/result.json" | tee -a "$log"
    status=3
  fi
  finished=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  printf '===== %s finished %s status=%s =====\n' "$candidate" "$finished" "$status" | tee -a "$log"
  printf '%s\t%s\t%s\t%s\t%s\n' "$candidate" "$started" "$finished" "$status" "$log" >> "$summary"
  if ((status != 0)); then failures=$((failures + 1)); fi
done

printf '\nBatch complete: candidates=%s failures=%s summary=%s\n' "$#" "$failures" "$summary"
if ((failures > 0)); then exit 1; fi
