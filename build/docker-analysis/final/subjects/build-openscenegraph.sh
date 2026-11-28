#!/bin/bash
# Build command traced by CodeQL for OpenSceneGraph (as in the original campaign).
set -euo pipefail
build="${WORK_DIR:-/work/final}/build/openscenegraph"
cmake -S /opt/subjects/openscenegraph -B "$build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_COMPILER=clang-14 -DCMAKE_CXX_COMPILER=clang++-14 \
  -DBUILD_OSG_APPLICATIONS=OFF -DBUILD_OSG_EXAMPLES=OFF \
  -DDYNAMIC_OPENSCENEGRAPH=OFF -DDYNAMIC_OPENTHREADS=OFF
cmake --build "$build" -- -j"${JOBS:-24}"
