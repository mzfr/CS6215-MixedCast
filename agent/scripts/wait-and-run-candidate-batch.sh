#!/usr/bin/env bash
set -euo pipefail

if (($# != 3)); then
  printf 'usage: %s WAIT_FOR_TMUX_SESSION RUN_ID CANDIDATE_FILE\n' "$0" >&2
  exit 2
fi

waiting_session=$1
run_id=$2
candidate_file=$3

while tmux has-session -t "$waiting_session" 2>/dev/null; do
  sleep 30
done

mapfile -t candidates < "$candidate_file"
if ((${#candidates[@]} == 0)); then
  printf 'candidate queue is empty: %s\n' "$candidate_file" >&2
  exit 2
fi

BATCH_RUN_ID="$run_id" "$(dirname "$0")/run-candidate-batch.sh" "${candidates[@]}"
