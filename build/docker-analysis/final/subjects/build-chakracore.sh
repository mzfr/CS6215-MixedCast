#!/bin/bash
# Build command traced by CodeQL for ChakraCore (as in the original campaign).
set -euo pipefail
ln -sf /usr/bin/clang-14 /usr/local/bin/clang
ln -sf /usr/bin/clang++-14 /usr/local/bin/clang++
cd /opt/subjects/chakracore
./build.sh --static --jobs="${JOBS:-4}" --cc=/usr/bin/clang-14 --cxx=/usr/bin/clang++-14
