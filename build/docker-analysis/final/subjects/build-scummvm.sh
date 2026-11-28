#!/bin/bash
# Build command traced by CodeQL for ScummVM (as in the original campaign).
set -euo pipefail
cd /opt/subjects/scummvm
CC=clang-14 CXX=clang++-14 ./configure --enable-release --disable-debug
make -j"${JOBS:-32}"
