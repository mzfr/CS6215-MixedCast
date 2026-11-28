#!/bin/bash
# Build command traced by CodeQL for Hermes (as in the original campaign).
set -euo pipefail
build="${WORK_DIR:-/work/final}/build/hermes"
cmake -S /opt/subjects/hermes -B "$build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_COMPILER=clang-14 -DCMAKE_CXX_COMPILER=clang++-14 \
  -DBUILD_SHARED_LIBS=OFF -DLLVM_ENABLE_WERROR=OFF
cmake --build "$build" -- -j"${JOBS:-4}"
