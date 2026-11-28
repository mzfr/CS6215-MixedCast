#!/bin/sh
set -eu

check() {
  id="$1"
  expected="$2"
  stdout="/tmp/${id}.stdout"
  stderr="/tmp/${id}.stderr"
  set +e
  UBSAN_OPTIONS=halt_on_error=1:print_stacktrace=1 "/opt/${id}" >"$stdout" 2>"$stderr"
  status=$?
  set -e
  if [ "$status" -eq 0 ]; then
    echo "$id: expected UBSan failure, got exit 0" >&2
    cat "$stderr" >&2
    exit 1
  fi
  if ! grep -F "$expected" "$stderr" >/dev/null; then
    echo "$id: expected sanitizer text not found: $expected" >&2
    cat "$stderr" >&2
    exit 1
  fi
  echo "$id: reproduced (exit=$status)"
  grep -m1 'runtime error:' "$stderr"
}

check ogre-0008 "object is of type 'Ogre::VertexPoseKeyFrame'"
check ogre-0009 "object is of type 'Ogre::VertexMorphKeyFrame'"
check ogre-0010 "object is of type 'Ogre::Bone'"
