#!/bin/bash
# Build command traced by CodeQL for OGRE (as in the original campaign).
set -euo pipefail
build="${WORK_DIR:-/work/final}/build/ogre"
cmake -S /opt/subjects/ogre -B "$build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_COMPILER=clang-14 -DCMAKE_CXX_COMPILER=clang++-14 \
  -DOGRE_BUILD_SAMPLES=OFF -DOGRE_BUILD_TESTS=OFF -DOGRE_BUILD_TOOLS=OFF \
  -DOGRE_BUILD_COMPONENT_BITES=OFF -DOGRE_BUILD_PLUGIN_ASSIMP=OFF \
  -DOGRE_BUILD_RENDERSYSTEM_GL=OFF -DOGRE_BUILD_RENDERSYSTEM_GL3PLUS=OFF \
  -DOGRE_BUILD_RENDERSYSTEM_GLES2=OFF
cmake --build "$build" -- -j"${JOBS:-32}"
